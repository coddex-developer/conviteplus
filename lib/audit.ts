import type { ClientSession, Types } from "mongoose";
import AuditLogDB from "@/models/AuditLogDB";

export async function recordAudit(
  entry: {
    operationKey?: string;
    operationFingerprint?: string;
    actorId: string | Types.ObjectId;
    role: "admin" | "organizer";
    organizationId?: string | Types.ObjectId | null;
    resourceId: string | Types.ObjectId;
    action: string;
    reason?: string;
  },
  session?: ClientSession,
) {
  await new AuditLogDB(entry).save({ session });
}
