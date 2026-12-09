import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { MongoClient } from "mongodb";

export const paginationIndexes = Object.freeze([
  { collection: "rsvpdbs", name: "account_createdAt_cursor", key: { accountId: 1, createdAt: -1, _id: -1 } },
  { collection: "participationrequestdbs", name: "account_updatedAt_cursor", key: { accountId: 1, updatedAt: -1, _id: -1 } },
]);
const sameKey = (left, right) => JSON.stringify(left) === JSON.stringify(right);
function sameOptions(index) {
  return !index.unique && !index.sparse && !index.hidden && !index.partialFilterExpression && !index.collation && index.expireAfterSeconds === undefined;
}
export async function inspectPaginationIndexes(db) {
  const result = [];
  for (const expected of paginationIndexes) {
    const existing = await db.collection(expected.collection).indexes().catch(error => {
      if (error?.code === 26) return [];
      throw error;
    });
    const named = existing.find(index => index.name === expected.name);
    if (named && (!sameKey(named.key, expected.key) || !sameOptions(named))) {
      throw Error("Conflicting pagination index: " + expected.collection + "." + expected.name);
    }
    const equivalent = existing.find(index => sameKey(index.key, expected.key) && sameOptions(index));
    result.push({ ...expected, present: Boolean(equivalent), existingName: equivalent?.name ?? null });
  }
  return result;
}
export async function applyPaginationIndexes(db) {
  // Review the whole plan before the first write; never replace or drop indexes.
  const plan = await inspectPaginationIndexes(db);
  for (const index of plan.filter(item => !item.present)) {
    await db.collection(index.collection).createIndex(index.key, { name: index.name });
  }
  return inspectPaginationIndexes(db);
}
async function main() {
  const { values } = parseArgs({ options: { database: { type: "string" }, apply: { type: "boolean", default: false }, help: { type: "boolean", default: false } }, strict: true });
  if (values.help) {
    console.log("node scripts/migrate-api-pagination-indexes.mjs --database <banco> [--apply]\nPrévia por padrão. --apply cria somente os índices ausentes, sem apagar índices ou alterar registros.");
    return;
  }
  if (!values.database || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/.test(values.database)) throw Error("Informe um nome de banco válido em --database.");
  const uri = process.env.MONGODB_URI;
  if (!uri) throw Error("MONGODB_URI é obrigatória.");
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db(values.database);
    const plan = values.apply ? await applyPaginationIndexes(db) : await inspectPaginationIndexes(db);
    console.log(JSON.stringify({ applied: values.apply, indexes: plan.map(({ collection, name, present, existingName }) => ({ collection, name, present, existingName })) }, null, 2));
  } finally { await client.close(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => { console.error("Não foi possível revisar ou criar os índices de paginação. Confira o banco e os índices existentes."); process.exitCode = 1; });
}
