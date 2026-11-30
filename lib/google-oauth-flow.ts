import { createHash } from "node:crypto";
import { decryptAdminSecret, encryptAdminSecret } from "@/lib/admin-settings";
import dbConnect from "@/lib/mongodb";
import GoogleOAuthFlowDB from "@/models/GoogleOAuthFlowDB";

export type GoogleOAuthFlowMode = "test" | "link" | "organizer" | "login";

function stateHash(state: string) {
  return createHash("sha256").update(state).digest("hex");
}

export async function createGoogleOAuthFlow(input: {
  state: string;
  mode: GoogleOAuthFlowMode;
  nextPath: string;
  verifier: string;
  linkSessionId?: string;
  revision: string;
  expiresInSeconds: number;
}) {
  await dbConnect();
  return GoogleOAuthFlowDB.create({
    stateHash: stateHash(input.state),
    mode: input.mode,
    nextPath: input.nextPath,
    verifierEncrypted: encryptAdminSecret(input.verifier),
    linkSessionId: input.linkSessionId ?? "",
    revision: input.revision,
    expiresAt: new Date(Date.now() + input.expiresInSeconds * 1000),
  });
}

export async function consumeGoogleOAuthFlow(state: string) {
  if (!/^[A-Za-z0-9_-]{40,128}$/.test(state)) return null;
  await dbConnect();
  const flow = await GoogleOAuthFlowDB.findOneAndDelete({
    stateHash: stateHash(state),
    expiresAt: { $gt: new Date() },
  }).select("+verifierEncrypted mode nextPath linkSessionId revision").lean();
  if (!flow) return null;
  return {
    mode: flow.mode,
    nextPath: flow.nextPath,
    verifier: decryptAdminSecret(flow.verifierEncrypted),
    linkSessionId: flow.linkSessionId,
    revision: flow.revision,
  };
}
