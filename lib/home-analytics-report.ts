import { createSign } from "node:crypto";
import { z } from "zod";

const reportSchema = z.object({ rows: z.array(z.object({
  dimensionValues: z.array(z.object({ value: z.string() })).optional(),
  metricValues: z.array(z.object({ value: z.string() })),
})).optional() });
const metric = (row: { metricValues: { value: string }[] } | undefined, index: number) => {
  const value = Number(row?.metricValues[index]?.value ?? 0);
  return Number.isFinite(value) ? value : 0;
};

async function accessToken(email: string, privateKey: string) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const assertion = encode({ alg: "RS256", typ: "JWT" }) + "." + encode({
    iss: email, scope: "https://www.googleapis.com/auth/analytics.readonly", aud: "https://oauth2.googleapis.com/token",
    iat: now, exp: now + 3600,
  });
  const signature = createSign("RSA-SHA256").update(assertion).sign(privateKey.replace(/\\n/g, "\n"), "base64url");
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", cache: "no-store",
    signal: AbortSignal.timeout(7000), body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: assertion + "." + signature }) });
  if (!response.ok) throw new Error("Analytics authentication");
  return z.object({ access_token: z.string() }).parse(await response.json()).access_token;
}

export async function getHomeAnalytics(days: 7 | 30 | 90) {
  const property = process.env.GA_PROPERTY_ID?.trim();
  const email = process.env.GA_SERVICE_ACCOUNT_EMAIL?.trim();
  const key = process.env.GA_SERVICE_ACCOUNT_PRIVATE_KEY;
  if (!property || !/^\d+$/.test(property) || !email || !key) return { state: "unconfigured" } as const;
  try {
    const token = await accessToken(email, key);
    const dateRanges = [{ startDate: days + "daysAgo", endDate: "yesterday" }];
    const filter = (fieldName: string, value: string) => ({ filter: { fieldName, stringFilter: { matchType: "EXACT", value } } });
    async function report(metrics: string[], dimensions: string[], dimensionFilter: object) {
      const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`, {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000),
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ dateRanges, metrics: metrics.map(name => ({ name })), dimensions: dimensions.map(name => ({ name })), dimensionFilter, limit: 1000 }),
      });
      if (!response.ok) throw new Error("Analytics report unavailable");
      return reportSchema.parse(await response.json()).rows ?? [];
    }
    const landing = filter("landingPage", "/");
    const home = filter("pagePath", "/");
    const [views, sessions, daily, channels, clicks] = await Promise.all([
      report(["totalUsers", "screenPageViews"], [], home),
      report(["sessions", "engagedSessions", "userEngagementDuration"], [], landing),
      report(["totalUsers", "screenPageViews"], ["date"], home),
      report(["sessions"], ["sessionDefaultChannelGroup"], landing),
      report(["eventCount"], [], { andGroup: { expressions: [home, filter("eventName", "home_create_invite_click")] } }),
    ]);
    const count = metric(sessions[0], 0);
    return { state: "ready", visitors: metric(views[0], 0), views: metric(views[0], 1), sessions: count,
      engagement: count ? metric(sessions[0], 1) / count : 0, avgSeconds: count ? metric(sessions[0], 2) / count : 0,
      clicks: metric(clicks[0], 0), daily: daily.map(row => ({ date: row.dimensionValues?.[0]?.value ?? "", visitors: metric(row, 0), views: metric(row, 1) })).sort((a, b) => a.date.localeCompare(b.date)),
      channels: channels.map(row => ({ name: row.dimensionValues?.[0]?.value ?? "Outros", sessions: metric(row, 0) })).sort((a, b) => b.sessions - a.sessions),
    } as const;
  } catch {
    return { state: "unavailable" } as const;
  }
}
