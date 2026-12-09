import { importSecurityModule } from "./security-module-vitest.mjs";

export async function memoryWebhookReplay() {
  const rows = new Map();
  const query = value => ({ select() { return this; }, lean: async () => value });
  const model = {
    init: async () => {},
    findOneAndUpdate(filter, { $set }) {
      const old = rows.get(filter._id);
      if (old && old.state !== "failed" && !(old.state === "processing" && old.leaseUntil <= filter.$or[1].leaseUntil.$lte)) {
        return { select() { return this; }, lean: async () => { throw Object.assign(new Error("duplicate"), { code: 11000 }); } };
      }
      const row = { _id: filter._id, ...$set }; rows.set(filter._id, row); return query(row);
    },
    findById: id => query(rows.get(id)),
    updateOne: async (filter, { $set }) => {
      const row = rows.get(filter._id); if (row?.owner === filter.owner && row.state === filter.state) Object.assign(row, $set);
    },
  };
  return importSecurityModule("lib/webhook-replay.ts", { "@/models/WebhookReceiptDB": model });
}

// Domain unit fixtures keep their existing scoped repository fakes. Full resource
// guards are exercised independently and through the real server authorization matrix.
export function domainEventBoundary(deps) {
  const owner = async request => {
    const scope = await deps["@/lib/organizer-auth"]?.getOrganizerScope?.(request);
    return scope ? { subject: String(scope.organizationId) + ":" + String(scope.userId) } : null;
  };
  return {
    authorizeOrganizerEventRoute: owner,
    authorizeGateEventRoute: async (request, context) => {
      const { id } = await context.params;
      const scope = await deps["@/lib/ticketing/gate-scope"]?.getTicketGateScope?.(request, id);
      return scope ? { subject: String(scope.organizationId) + ":" + String(scope.userId) } : await owner(request);
    },
  };
}
