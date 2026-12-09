import { test, expect } from "@playwright/test";
const observing = process.env.SECURITY_CSP_REPORT_ONLY === "true";

type CspViolation = {
  directive: string;
  disposition: string;
  blockedURI: string;
  documentURI: string;
  sourceFile: string;
  line: number;
  column: number;
  originalPolicy: string;
  trusted: boolean;
};

test("compatible CSP permits public hydration and navigation without policy violations", async ({ page }, info) => {
  const violations: CspViolation[] = [];
  const observations: CspViolation[] = [];
  await page.exposeFunction("recordCspDirective", (violation: CspViolation) => {
    observations.push(violation);
    if (/^[a-z-]{1,60}$/.test(violation.directive) && (observing || violation.disposition === "enforce")) violations.push(violation);
  });
  await page.addInitScript(() => document.addEventListener("securitypolicyviolation", event => {
    const resource = (value: string) => {
      try {
        const url = new URL(value);
        return `${url.origin}${url.pathname}`;
      } catch { return value.slice(0,300); }
    };
    void (window as unknown as { recordCspDirective: (violation: CspViolation) => Promise<void> }).recordCspDirective({
      directive: event.effectiveDirective,
      disposition: event.disposition,
      blockedURI: resource(event.blockedURI),
      documentURI: resource(event.documentURI),
      sourceFile: resource(event.sourceFile),
      line: event.lineNumber,
      column: event.columnNumber,
      originalPolicy: event.originalPolicy,
      trusted: event.isTrusted,
    });
  }));
  for (const path of ["/", "/ingressos", "/admin/entrar", "/entrar", "/ajuda"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    const headers = response?.headers() ?? {};
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["permissions-policy"]).toContain("camera=()");
    const policy = headers[observing ? "content-security-policy-report-only" : "content-security-policy"];
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("script-src-attr 'none'");
    expect(policy).not.toContain("'unsafe-eval'");
  }
  await page.goto("/ingressos");
  await page.getByRole("link", { name: /Evento CI ConvitePlus/ }).click();
  await expect(page.getByRole("heading", { name: "Evento CI ConvitePlus" })).toBeVisible();
  await info.attach("csp-policy-observations.json", { body: JSON.stringify(observations), contentType: "application/json" });
  await info.attach("csp-compatible-policy-violations.json", { body: JSON.stringify(violations), contentType: "application/json" });
  const origin = new URL(page.url()).origin;
  const sources = [...new Set(violations.map(violation => violation.sourceFile))].filter(source => {
    try {
      const url = new URL(source);
      return url.origin === origin && /^\/_next\/static\/chunks\/[a-zA-Z0-9_.-]+\.js$/.test(url.pathname);
    } catch { return false; }
  });
  for (const [index, source] of sources.slice(0, 3).entries()) {
    try {
      const response = await page.request.get(source, { maxRedirects: 0, timeout: 10_000 });
      const body = await response.body();
      if (response.ok() && body.length <= 2_000_000) {
        await info.attach(`csp-source-${index}.js`, { body, contentType: "application/javascript" });
        await info.attach(`csp-source-${index}.json`, { body: JSON.stringify({ source, bytes: body.length }), contentType: "application/json" });
      }
    } catch (error) {
      await info.attach(`csp-source-${index}-unavailable.txt`, { body: String(error), contentType: "text/plain" });
    }
  }
  expect(violations, "The compatible policy must not break legitimate flows").toEqual([]);
});

test("enforced CSP blocks injected handlers and foreign scripts", async ({ page }) => {
  test.skip(observing, "Report-only observation precedes the enforced build");
  await page.goto("/ingressos");
  const denied = await page.evaluate(async () => {
    const foreignScriptDenied = new Promise<boolean>(resolve => {
      const timer = window.setTimeout(() => { document.removeEventListener("securitypolicyviolation", listener); resolve(false); }, 5000);
      const listener = (event: SecurityPolicyViolationEvent) => {
        if (event.disposition === "enforce" && event.effectiveDirective.startsWith("script-src") && event.blockedURI.includes("unapproved-script.example.invalid")) {
          window.clearTimeout(timer); document.removeEventListener("securitypolicyviolation", listener); resolve(true);
        }
      };
      document.addEventListener("securitypolicyviolation", listener);
    });
    const marker = document.createElement("button");
    marker.textContent = "Security fixture";
    marker.setAttribute("onclick", "window.__unsafeHandlerExecuted = true");
    document.body.appendChild(marker);
    marker.click();
    const script = document.createElement("script");
    script.src = "https://unapproved-script.example.invalid/injected.js";
    document.head.appendChild(script);
    return foreignScriptDenied;
  });
  expect(denied, "The browser must identify the enforced CSP as the reason for refusing the script").toBe(true);
  expect(await page.evaluate(() => Boolean((window as unknown as { __unsafeHandlerExecuted?: boolean }).__unsafeHandlerExecuted))).toBe(false);
  await expect(page.getByRole("link", { name: /Evento CI ConvitePlus/ })).toBeVisible();
});

test("gate camera, cross-origin isolation and invitation referrer policies are preserved", async ({ request }) => {
  const id = "650000000000000000000001";
  for (const path of ["/portaria/" + id, "/organizador/eventos/" + id + "/portaria"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.headers()["permissions-policy"]).toContain("camera=(self)");
    expect(response.headers()["referrer-policy"]).toBe("no-referrer");
    expect(response.headers()[observing ? "content-security-policy-report-only" : "content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(response.headers()["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
  }
  const invite = await request.get("/convite/" + id, { maxRedirects: 0 });
  expect(invite.headers()["referrer-policy"]).toBe("no-referrer");
  expect(invite.headers()[observing ? "content-security-policy-report-only" : "content-security-policy"]).toContain("frame-ancestors 'self'");
});
