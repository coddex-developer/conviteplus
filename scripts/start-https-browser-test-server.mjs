import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";

// This process serves the existing production build only for an isolated browser
// fixture. TLS is necessary to exercise real Secure session-cookie rotation.
const database = new URL(process.env.MONGODB_URI ?? "");
if (process.env.NODE_ENV !== "production" || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true"
  || process.env.JWT_SECRET !== "ci-only-not-a-real-secret-0123456789"
  || process.env.SETTINGS_ENCRYPTION_KEY !== "ci-only-not-a-real-key-012345678901"
  || database.protocol !== "mongodb:" || database.hostname !== "127.0.0.1" || database.port !== "27017"
  || database.pathname !== "/conviteplus_ci_browser" || database.username || database.password) {
  throw Error("HTTPS browser server requires the disposable local fixture environment");
}

const directory = await mkdtemp(join(tmpdir(), "conviteplus-browser-tls-"));
let app, server, handler, stopping = false;
async function stop(code) {
  if (stopping) return;
  stopping = true;
  try {
    if (server) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    await app?.close();
  } finally {
    await rm(directory, { recursive: true, force: true });
    process.exit(code);
  }
}
process.once("SIGTERM", () => void stop(0));
process.once("SIGINT", () => void stop(0));

try {
  const keyPath = join(directory, "key.pem"), certPath = join(directory, "cert.pem");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
    "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1",
    "-keyout", keyPath, "-out", certPath], { stdio: "ignore" });
  server = createServer({ key: await readFile(keyPath), cert: await readFile(certPath) }, (request, response) => {
    if (!handler) { response.writeHead(503); response.end(); return; }
    void handler(request, response);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  // Next normalizes loopback IPs to localhost. Matching the browser's actual
  // HTTPS origin avoids forwarded-header exceptions in the real origin guard.
  const { default: next } = await import("next");
  app = next({ dev: false, hostname: "localhost", port, httpServer: server });
  await app.prepare();
  handler = app.getRequestHandler();
  const origin = `https://localhost:${port}`;
  if (process.send) process.send({ origin });
  else process.stdout.write(`${origin}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : "HTTPS fixture startup failed"}\n`);
  await stop(1);
}
