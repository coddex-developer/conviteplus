import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { MongoClient, ObjectId } from "mongodb";
import { z } from "zod";

const id = z.string().regex(/^[0-9a-f]{24}$/i).transform((value) => value.toLowerCase());
const planSchema = z.object({
  actorId: id,
  reason: z.string().trim().min(5).max(300),
  eventOwners: z.array(z.object({ eventId: id, organizationId: id }).strict()).max(100).default([]),
  guestLinks: z.array(z.object({
    collection: z.enum(["rsvp", "participation"]),
    rowId: id,
    accountId: id,
  }).strict()).max(100).default([]),
}).strict().superRefine((plan, context) => {
  for (const [field, keys] of [
    ["eventOwners", plan.eventOwners.map((row) => row.eventId)],
    ["guestLinks", plan.guestLinks.map((row) => `${row.collection}:${row.rowId}`)],
  ]) {
    if (keys.length !== new Set(keys).size) {
      context.addIssue({ code: "custom", path: [field], message: "O mapeamento contém referências repetidas." });
    }
  }
});

const collections = {
  events: "eventdbs",
  accounts: "guestaccountdbs",
  organization: "organizationdbs",
  users: "userdbs",
  rsvp: "rsvpdbs",
  participation: "participationrequestdbs",
  audit: "auditlogdbs",
};

const indexes = [
  ...["rsvp", "participation"].flatMap((group) =>
    [
      { key: { eventId: 1, phone: 1 }, field: "phone", type: "string", name: "event_phone_present", legacy: "eventId_1_phone_1" },
      { key: { eventId: 1, accountId: 1 }, field: "accountId", type: "objectId", name: "event_account_present", legacy: "eventId_1_accountId_1" },
    ].map((index) => ({ ...index, collection: collections[group] })),
  ),
  ...["phone", "email", "googleSub"].map((field) => ({
    collection: collections.accounts, field, key: { [field]: 1 }, type: "string",
    name: `guest_${field}_present`, legacy: `${field}_1`,
  })),
];

const help = `Prévia de migração e índices
  node scripts/migrate-identities.mjs --database <banco> [--file <mapeamento.json>]

Aplicação no banco informado em MONGODB_URI
  node scripts/migrate-identities.mjs --database <banco> [--file <mapeamento.json>] --apply [--replace-legacy-indexes]

A prévia só consulta. --apply cria índices parciais e grava os vínculos revisados.
--replace-legacy-indexes também retira os índices legados conhecidos após validar seus substitutos.`;

export function matchesLegacyIndex(legacy, index) {
  const supportsNonSparse = index.legacy === "eventId_1_phone_1";
  return legacy.unique === true &&
    JSON.stringify(legacy.key) === JSON.stringify(index.key) &&
    (legacy.sparse === true || supportsNonSparse) &&
    !legacy.partialFilterExpression &&
    !legacy.collation &&
    legacy.expireAfterSeconds === undefined &&
    legacy.hidden !== true;
}

async function inspectIndexes(db, replaceLegacy) {
  for (const index of indexes) {
    const collection = db.collection(index.collection);
    const filter = { [index.field]: { $type: index.type } };
    const duplicate = await collection.aggregate([
      { $match: filter },
      { $group: { _id: Object.fromEntries(Object.keys(index.key).map((key) => [key, `$${key}`])), count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $limit: 1 },
    ]).hasNext();
    if (duplicate) throw new Error(`Resolva as duplicidades em ${index.collection} antes de criar ${index.name}.`);

    const existing = await collection.indexes().catch((error) => {
      if (error.code === 26) return [];
      throw error;
    });
    const replacement = existing.find((item) => item.name === index.name);
    const legacy = existing.find((item) => item.name === index.legacy);
    const sameKey = (item) => JSON.stringify(item.key) === JSON.stringify(index.key);
    if (replacement && (!replacement.unique || !sameKey(replacement) ||
        JSON.stringify(replacement.partialFilterExpression) !== JSON.stringify(filter))) {
      throw new Error(`O índice ${index.name} não tem a configuração esperada.`);
    }
    if (replaceLegacy && legacy && !matchesLegacyIndex(legacy, index)) {
      throw new Error(`O índice ${index.legacy} exige revisão manual.`);
    }
    console.log(`${index.collection}.${index.name}: ${replacement ? "pronto" : "a criar"}${legacy ? " (índice legado presente)" : ""}`);
  }
}

async function ensureIndexes(db, replaceLegacy) {
  for (const index of indexes) {
    const collection = db.collection(index.collection);
    await collection.createIndex(index.key, {
      name: index.name,
      unique: true,
      partialFilterExpression: { [index.field]: { $type: index.type } },
    });
  }
  if (!replaceLegacy) return;
  // Os substitutos existem antes da retirada dos índices legados reconhecidos.
  for (const index of indexes) {
    const collection = db.collection(index.collection);
    const legacy = (await collection.indexes()).find((item) => item.name === index.legacy);
    if (!legacy) continue;
    if (!matchesLegacyIndex(legacy, index)) {
      throw new Error(`A configuração do índice legado ${index.legacy} mudou. Confira antes de prosseguir.`);
    }
    await collection.dropIndex(legacy.name);
  }
}

export async function processPlan(db, plan, session) {
  const actorId = new ObjectId(plan.actorId);
  const admin = await db.collection(collections.users).findOne({ _id: actorId, role: "admin", active: true }, { session });
  if (!admin) throw new Error("actorId deve identificar um administrador ativo.");

  const totals = { events: 0, guestLinks: 0, alreadyLinked: 0 };
  const audit = db.collection(collections.audit);
  const events = db.collection(collections.events);

  for (const link of plan.eventOwners) {
    const eventId = new ObjectId(link.eventId);
    const organizationId = new ObjectId(link.organizationId);
    const event = await events.findOne({ _id: eventId }, { session, projection: { organizationId: 1 } });
    const organization = await db.collection(collections.organization).findOne(
      { _id: organizationId, active: true },
      { session, projection: { _id: 1 } },
    );
    if (!event || !organization) throw new Error(`Evento ou organização ausente para ${link.eventId}.`);
    if (event.organizationId instanceof ObjectId && event.organizationId.equals(organizationId)) {
      totals.alreadyLinked++;
      continue;
    }
    if (event.organizationId) throw new Error(`O evento ${link.eventId} já tem outra organização.`);

    if (session) {
      const result = await events.updateOne({ _id: eventId, organizationId: null }, { $set: { organizationId } }, { session });
      if (!result.modifiedCount) throw new Error(`A propriedade mudou para o evento ${link.eventId}.`);
      await audit.insertOne({
        actorId, role: "admin", resourceId: eventId, organizationId,
        action: "event.owner_migrate", reason: plan.reason, createdAt: new Date(),
      }, { session });
    }
    totals.events++;
  }

  const destinations = new Set();
  for (const link of plan.guestLinks) {
    const rowId = new ObjectId(link.rowId);
    const accountId = new ObjectId(link.accountId);
    const rows = db.collection(collections[link.collection]);
    const row = await rows.findOne({ _id: rowId }, { session, projection: { accountId: 1, eventId: 1 } });
    const account = await db.collection(collections.accounts).findOne(
      { _id: accountId, emailVerified: true, email: { $type: "string" } },
      { session, projection: { _id: 1 } },
    );
    if (!row?.eventId || !account) throw new Error(`Registro ou conta verificada ausente para ${link.rowId}.`);
    if (row.accountId instanceof ObjectId && row.accountId.equals(accountId)) {
      totals.alreadyLinked++;
      continue;
    }
    if (row.accountId) throw new Error(`O registro ${link.rowId} já tem outra conta.`);
    const event = await events.findOne({ _id: row.eventId }, { session, projection: { organizationId: 1 } });
    if (!event) throw new Error(`O evento do registro ${link.rowId} não existe.`);

    const destination = `${link.collection}:${row.eventId}:${accountId}`;
    const conflicts = await rows.findOne({ eventId: row.eventId, accountId, _id: { $ne: rowId } }, { session, projection: { _id: 1 } });
    if (destinations.has(destination) || conflicts) throw new Error(`Vínculo duplicado para o registro ${link.rowId}.`);
    destinations.add(destination);

    if (session) {
      const result = await rows.updateOne({ _id: rowId, accountId: null }, { $set: { accountId } }, { session });
      if (!result.modifiedCount) throw new Error(`O vínculo mudou para o registro ${link.rowId}.`);
      await audit.insertOne({
        actorId, role: "admin", resourceId: rowId, organizationId: event.organizationId,
        action: link.collection === "rsvp" ? "rsvp.account_migrate" : "participation.account_migrate",
        reason: plan.reason, createdAt: new Date(),
      }, { session });
    }
    totals.guestLinks++;
  }
  return totals;
}

async function main() {
  const { values } = parseArgs({
    options: {
      database: { type: "string" },
      file: { type: "string" },
      apply: { type: "boolean" },
      "replace-legacy-indexes": { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(help);
    return;
  }
  if (!values.database || !process.env.MONGODB_URI) throw new Error("Informe --database e a variável MONGODB_URI.");
  const plan = values.file
    ? planSchema.parse(JSON.parse(await readFile(values.file, "utf8")))
    : null;

  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const db = client.db(values.database);
    console.log(JSON.stringify({
      mode: values.apply ? "apply" : "preview",
      database: db.databaseName,
      unassignedEvents: await db.collection(collections.events).countDocuments({ organizationId: null }),
      unlinkedRsvps: await db.collection(collections.rsvp).countDocuments({ accountId: null }),
      unlinkedRequests: await db.collection(collections.participation).countDocuments({ accountId: null }),
    }));

    await inspectIndexes(db, values["replace-legacy-indexes"]);
    if (plan) console.log("Mapeamento conferido", await processPlan(db, plan));
    if (!values.apply) return;

    await ensureIndexes(db, values["replace-legacy-indexes"]);
    if (plan) {
      const result = await client.withSession(
        (session) => session.withTransaction(() => processPlan(db, plan, session)),
      );
      console.log("Mapeamento gravado", result);
    }
  } finally {
    await client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    const message = error?.code === 11000
      ? "Uma duplicidade foi detectada ao gravar. Confira o mapeamento e os índices."
      : error instanceof Error ? error.message : String(error);
    console.error("Migração interrompida.", message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, "[URI protegida]"));
    process.exitCode = 1;
  });
}
