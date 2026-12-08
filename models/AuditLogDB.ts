import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "UserDB", required: true, immutable: true },
    role: { type: String, enum: ["admin", "organizer"], required: true, immutable: true },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "OrganizationDB", immutable: true },
    resourceId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
    action: { type: String, required: true, immutable: true },
    operationKey: { type: String, immutable: true },
    operationFingerprint: { type: String, match: /^[a-f0-9]{64}$/, immutable: true },
    reason: { type: String, maxlength: 300, immutable: true },
    createdAt: { type: Date, default: Date.now, required: true, immutable: true },
  }
);

schema.index({ createdAt: -1, _id: -1 });
schema.index({ organizationId: 1, createdAt: -1 });
schema.index({ resourceId: 1, createdAt: -1 });
schema.index({ operationKey: 1 }, { unique: true, sparse: true });

// Critical audit receipts are append-only through the application model.
schema.pre(/^(update|replace|delete|findOneAnd)/, function () { throw new Error("AUDIT_APPEND_ONLY"); });
schema.pre("save", function () { if (!this.isNew && this.isModified()) throw new Error("AUDIT_APPEND_ONLY"); });

const AuditLogDB = mongoose.models.AuditLogDB || mongoose.model("AuditLogDB", schema);
export default AuditLogDB;
