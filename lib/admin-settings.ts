import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import dbConnect from "@/lib/mongodb";
import AdminSettingsDB from "@/models/AdminSettingsDB";

const SETTINGS_KEY = "primary";

function getEncryptionKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("JWT_SECRET deve conter pelo menos 32 bytes");
  }
  return createHmac("sha256", secret)
    .update("conviteplus:admin-settings-encryption:v1")
    .digest();
}

export function encryptAdminSecret(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return [
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function decryptAdminSecret(value?: string | null) {
  if (!value) return null;
  const [ivPart, tagPart, encryptedPart] = value.split(".");
  if (!ivPart || !tagPart || !encryptedPart) {
    throw new Error("Credencial administrativa criptografada inválida");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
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
  };
}

export async function getGoogleOAuthSettings() {
  const settings = await getAdminSettingsRecord();
  const clientId =
    settings?.googleClientId || process.env.GOOGLE_OAUTH_CLIENT_ID || "";
  const clientSecret =
    decryptAdminSecret(settings?.googleClientSecretEncrypted) ??
    process.env.GOOGLE_OAUTH_CLIENT_SECRET ??
    "";
  const configured = Boolean(clientId && clientSecret);
  const required = settings?.googleOAuthEnabled ?? false;
  return {
    enabled: required && configured,
    required,
    configured,
    clientId,
    clientSecret,
    publicAppUrl: settings?.publicAppUrl || process.env.PUBLIC_APP_URL || "",
  };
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
  const port = settings?.smtpPort ?? 465;
  const encryption = settings?.smtpEncryption === "starttls" ? "starttls" : "ssl";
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
