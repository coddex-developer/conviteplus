import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import type { ClientSession } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { featureEnabled } from "@/lib/feature-flags";
import OAuthRevisionDB from "@/models/OAuthRevisionDB";
import AdminSettingsDB from "@/models/AdminSettingsDB";

const SETTINGS_KEY = "primary";

function getEncryptionKey(version: "v1" | "v2") {
  const secret = version === "v2" ? process.env.SETTINGS_ENCRYPTION_KEY : process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("A chave de criptografia das configurações deve conter pelo menos 32 bytes.");
  }
  return createHmac("sha256", secret)
    .update(`conviteplus:admin-settings-encryption:${version}`)
    .digest();
}

export function encryptAdminSecret(value: string) {
  if (process.env.SETTINGS_ENCRYPTION_KEY === process.env.JWT_SECRET) throw new Error("A chave de configurações deve ser independente da chave de sessão.");
  const version = "v2";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(version), iv);
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return [
    version,
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function decryptAdminSecret(value?: string | null) {
  if (!value) return null;
  const parts = value.split(".");
  const version = parts[0] === "v2" ? "v2" : "v1";
  const [ivPart, tagPart, encryptedPart] = version === "v2" ? parts.slice(1) : parts;
  if (!ivPart || !tagPart || !encryptedPart) {
    throw new Error("Credencial administrativa criptografada inválida");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(version),
    Buffer.from(ivPart, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedPart, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export async function getAdminSettingsRecord() {
  await dbConnect();
  return AdminSettingsDB.findOne({ key: SETTINGS_KEY }).select(
    "+googleClientSecretEncrypted +cloudinaryApiSecretEncrypted +smtpPasswordEncrypted",
  );
}

export async function getAdminSettingsForClient() {
  const settings = await getAdminSettingsRecord();
  const googleClientId =
    settings?.googleClientId || process.env.GOOGLE_OAUTH_CLIENT_ID || "";
  const googleClientSecret =
    decryptAdminSecret(settings?.googleClientSecretEncrypted) ??
    process.env.GOOGLE_OAUTH_CLIENT_SECRET ??
    "";
  const cloudinaryCloudName =
    settings?.cloudinaryCloudName || process.env.CLOUDINARY_CLOUD_NAME || "";
  const cloudinaryApiKey =
    settings?.cloudinaryApiKey || process.env.CLOUDINARY_API_KEY || "";
  const cloudinaryApiSecret =
    decryptAdminSecret(settings?.cloudinaryApiSecretEncrypted) ??
    process.env.CLOUDINARY_API_SECRET ??
    "";

  return {
    profile: {
      displayName: settings?.displayName ?? "",
      contactEmail: settings?.contactEmail ?? "",
      contactPhone: settings?.contactPhone ?? "",
    },
    integrations: {
      google: {
        enabled: settings?.googleOAuthEnabled ?? false,
        configured: Boolean(googleClientId && googleClientSecret),
        publicAppUrl: settings?.publicAppUrl || process.env.PUBLIC_APP_URL || "",
        managedInDashboard: Boolean(
          settings?.googleClientId &&
            decryptAdminSecret(settings?.googleClientSecretEncrypted),
        ),
        clientId: googleClientId,
      },
      cloudinary: {
        configured: Boolean(
          cloudinaryCloudName && cloudinaryApiKey && cloudinaryApiSecret,
        ),
        cloudName: cloudinaryCloudName,
        apiKey: cloudinaryApiKey,
      },
    },
    billing: {
      publicationCreditCost: normalizePublicationCreditCost(settings?.publicationCreditCost),
    },
  };
}

export function normalizePublicationCreditCost(value: number | null | undefined) {
  return value != null && Number.isInteger(value) && value >= 1 && value <= 100 ? value : 1;
}

export async function getPublicationCreditCost(session?: ClientSession) {
  await dbConnect();
  const settings = await AdminSettingsDB.findOne({ key: SETTINGS_KEY })
    .select("publicationCreditCost").session(session ?? null).lean();
  return normalizePublicationCreditCost(settings?.publicationCreditCost);
}

export function getLegacyGoogleOAuthCredentials(settings: Awaited<ReturnType<typeof getAdminSettingsRecord>>) {
  return {
    clientId: settings?.googleClientId || process.env.GOOGLE_OAUTH_CLIENT_ID || "",
    clientSecret: decryptAdminSecret(settings?.googleClientSecretEncrypted) ?? process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
    publicAppUrl: settings?.publicAppUrl || process.env.PUBLIC_APP_URL || "",
  };
}

export async function getGoogleOAuthSettings(ignoreFlag = false, revisionHint?: string, testing = false) {
  const settings = await getAdminSettingsRecord();
  const activeId = settings?.googleOAuthRevisionId ? String(settings.googleOAuthRevisionId) : "legacy";
  const revision = revisionHint || activeId;
  const allowed = testing || (settings?.googleOAuthEnabled === true && (ignoreFlag || await featureEnabled("googleGuest")));
  const empty = { enabled: false, revision, clientId: "", clientSecret: "", publicAppUrl: "" };
  if (!allowed) return empty;

  if (revision === "legacy") {
    if (testing || (activeId !== "legacy" && !(settings?.googleLegacyUntil && settings.googleLegacyUntil > new Date()))) return empty;
    const credentials = getLegacyGoogleOAuthCredentials(settings);
    return { enabled: Boolean(credentials.clientId && credentials.clientSecret), revision, ...credentials };
  }

  if (!/^[a-f0-9]{24}$/i.test(revision)) return empty;
  const entry = await OAuthRevisionDB.findOne({ _id: revision, revokedAt: null }).select("+encryptedSecret");
  if (!entry || (!testing && (!entry.testedAt || (activeId !== revision && !(entry.retiredUntil && entry.retiredUntil > new Date()))))) return empty;
  const clientSecret = decryptAdminSecret(entry.encryptedSecret) ?? "";
  return { enabled: Boolean(clientSecret && entry.clientId && entry.origin), revision, clientSecret, clientId: entry.clientId, publicAppUrl: entry.origin };
}

export async function isGoogleOAuthEnabled() {
  try {
    return (await getGoogleOAuthSettings()).enabled;
  } catch {
    return false;
  }
}

export async function getCloudinaryCredentials() {
  const settings = await getAdminSettingsRecord();
  return {
    cloudName:
      settings?.cloudinaryCloudName || process.env.CLOUDINARY_CLOUD_NAME || "",
    apiKey:
      settings?.cloudinaryApiKey || process.env.CLOUDINARY_API_KEY || "",
    apiSecret:
      decryptAdminSecret(settings?.cloudinaryApiSecretEncrypted) ??
      process.env.CLOUDINARY_API_SECRET ??
      "",
  };
}

export type SmtpEncryption = "ssl" | "starttls";

export type SmtpSettings = {
  fromEmail: string;
  fromName: string;
  host: string;
  port: number;
  encryption: SmtpEncryption;
  username: string;
  password: string;
  testedAt: Date | null;
  enabled: boolean;
};

export async function getSmtpSettings(): Promise<SmtpSettings> {
  const settings = await getAdminSettingsRecord();
  const port = settings?.smtpPort ?? Number(process.env.SMTP_PORT || 465);
  const encryption = settings?.smtpEncryption ?? (port === 587 ? "starttls" : "ssl");
  return {
    fromEmail:
      settings?.smtpFromEmail || process.env.SMTP_FROM_EMAIL || "coddexdeveloper@conviteplus.online",
    fromName:
      settings?.smtpFromName || process.env.SMTP_FROM_NAME || "ConvitePlus",
    host: settings?.smtpHost || process.env.SMTP_HOST || "",
    port: Number.isFinite(port) ? port : 465,
    encryption,
    username: settings?.smtpUsername || process.env.SMTP_USERNAME || "",
    password:
      decryptAdminSecret(settings?.smtpPasswordEncrypted) ??
      process.env.SMTP_PASSWORD ??
      "",
    testedAt: settings?.smtpTestedAt ?? null,
    enabled: settings?.emailNotificationsEnabled ?? false,
  };
}
