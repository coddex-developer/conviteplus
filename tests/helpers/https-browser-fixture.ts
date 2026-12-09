import { fork } from "node:child_process";
import { resolve } from "node:path";
import { test as base } from "@playwright/test";

/** Only the MFA spec needs TLS; the rest of the production browser suite is unchanged. */
export const test = base.extend<{ baseURL: string }, { httpsOrigin: string }>({
  httpsOrigin: [async ({ browserName }, provide) => {
    const child = fork(resolve("scripts/start-https-browser-test-server.mjs"), [], {
      env: { ...process.env, NODE_ENV: "production" }, stdio: ["ignore", "pipe", "pipe", "ipc"],
    });
    let diagnostics = "";
    child.stdout?.on("data", chunk => { diagnostics = (diagnostics + chunk).slice(-8000); });
    child.stderr?.on("data", chunk => { diagnostics = (diagnostics + chunk).slice(-8000); });
    const exited = new Promise<void>(done => child.once("close", () => done()));
    try {
      const origin = await new Promise<string>((done, fail) => {
        const timer = setTimeout(() => fail(Error(`HTTPS ${browserName} fixture did not start: ${diagnostics}`)), 90000);
        child.once("error", error => { clearTimeout(timer); fail(error); });
        child.once("exit", code => { clearTimeout(timer); fail(Error(`HTTPS ${browserName} fixture exited ${code}: ${diagnostics}`)); });
        child.once("message", message => {
          clearTimeout(timer);
          const value = (message as { origin?: unknown })?.origin;
          if (typeof value !== "string" || !/^https:\/\/localhost:\d+$/.test(value)) { fail(Error("Invalid local HTTPS fixture origin")); return; }
          done(value);
        });
      });
      await provide(origin);
    } finally {
      if (child.exitCode === null) child.kill("SIGTERM");
      const force = setTimeout(() => { if (child.exitCode === null) child.kill("SIGKILL"); }, 10000);
      await exited;
      clearTimeout(force);
    }
  }, { scope: "worker", timeout: 120000 }],
  baseURL: async ({ httpsOrigin }, provide) => { await provide(httpsOrigin); },
  ignoreHTTPSErrors: true, // Ephemeral self-signed TLS, scoped to this fixture's test context.
});
