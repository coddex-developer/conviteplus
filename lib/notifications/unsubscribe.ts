import { createHmac, timingSafeEqual } from "node:crypto";

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 32) throw new Error("JWT_SECRET ausente para os links de descadastro.");
  return value;
}

function sign(userId: string) {
  return createHmac("sha256", secret()).update(`conviteplus:unsubscribe:${userId}`).digest("hex");
}

/** Token limitado ao propósito de descadastro; não dá acesso à conta. */
export function createUnsubscribeToken(userId: string) {
  return `${userId}.${sign(userId)}`;
}

export function readUnsubscribeToken(token: string) {
  const [userId, hash] = token.split(".");
  if (!/^[a-f0-9]{24}$/i.test(userId ?? "") || !/^[a-f0-9]{64}$/i.test(hash ?? "")) return null;
  const expected = Buffer.from(sign(userId), "hex");
  const actual = Buffer.from(hash, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual) ? userId : null;
}
