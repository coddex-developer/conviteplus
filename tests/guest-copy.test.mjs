import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { guestCopyViolations } from "../scripts/lib/guest-copy-audit.mjs";

function views(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? views(join(directory, entry.name)) : entry.name.endsWith(".tsx") ? [join(directory, entry.name)] : []);
}
test("copy audit checks visible text without banning identifiers, paths, comments or API vocabulary", () => {
  const source = `import Checkout from './checkout'; // worker, OAuth and tokens remain legitimate in source\nconst path='/api/checkout'; const payload={token:'jwt'};\nexport const view=<a href={path} className="checkout"><span>Continuar para o pagamento</span></a>;`;
  assert.deepEqual(guestCopyViolations(source), []);
  for (const source of ['<p>Abrir checkout</p>', '<button aria-label="Ir ao dashboard"/>', 'setMessage("OAuth indisponível")', '<p>{ready ? "Payload inválido" : "Aguarde"}</p>']) assert.equal(guestCopyViolations(source).length, 1);
});
test("guest, purchase and entry copy describes tasks in familiar language", () => {
  const files = [...views("components/guest"), ...views("app/convidado"), ...views("app/entrar"), ...views("app/ingressos"), ...views("app/ajuda"), "components/auth/email-login-form.tsx", "components/auth/email-code-form.tsx", "components/ticket-order-history.tsx"];
  const violations = files.flatMap(file => guestCopyViolations(readFileSync(file, "utf8"), file).map(row => ({ file, ...row })));
  assert.deepEqual(violations, []);
});
