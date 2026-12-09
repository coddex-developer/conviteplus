import { test, expect } from "vitest";
import { ESLint } from "eslint";
import { designTokens } from "../scripts/eslint-design-tokens.mjs";

const linter = new ESLint({ overrideConfigFile: true, overrideConfig: [{ files: ["**/*.jsx"], languageOptions: { parserOptions: { ecmaVersion: "latest", sourceType: "module", ecmaFeatures: { jsx: true } } }, plugins: { "design-tokens": designTokens }, rules: { "design-tokens/colors": "error" } }] });
const lint = async (source, filePath = "components/example.jsx") => (await linter.lintText(source, { filePath }))[0].messages;

test("token gate rejects literal, conditional, template and SVG palette bypasses", async () => {
  for (const source of [
    '<div className="hover:bg-violet-500/10" />;',
    'const tone = active ? "text-slate-900" : "text-app-ink";',
    'const tone = `border-rose-200 ${active}`;',
    '<div className="bg-[#123456]" />;',
    'const colors = [{ color: "#abc" }];',
    '<svg><path fill="#eeffee" /></svg>;',
    '<main className="premium-page space-y-4"/>;',
    'const panel = `premium-surface ${active}`;',
  ]) expect((await lint(source)).some(message => message.ruleId === "design-tokens/colors")).toBe(true);
});

test("semantic tokens, CSS variable colors and ordinary text pass", async () => {
  expect(await lint('<div className="bg-app-surface text-app-ink hover:border-app-brand/30" style={{ color: "var(--app-success)" }}>3 convidados</div>;')).toEqual([]);
});

test("real repository config enforces the gate and keeps only exact media exceptions", async () => {
  const repository = new ESLint();
  const messages = async (source, filePath) => (await repository.lintText(source, { filePath }))[0].messages.filter(message => message.ruleId === "design-tokens/colors");
  expect(await messages('export const demo = <div className="bg-red-500"/>;', "components/token-canary.tsx")).toHaveLength(1);
  expect(await messages('export const demo = <div className="bg-red-500"/>;', "components/ui/token-canary.tsx")).toEqual([]);
  expect(await messages('export const demo = <div style={{ color: "#ffffff" }}/>;', "components/invitation-view.tsx")).toEqual([]);
  expect(await messages('export const demo = <path fill="#EA4335"/>;', "components/auth/email-login-form.tsx")).toEqual([]);
  expect(await messages('export const demo = <div className="bg-[#EA4335]"/>;', "components/auth/email-login-form.tsx")).toHaveLength(1);
  expect(await messages('export const demo = <path fill="#123456"/>;', "components/auth/email-login-form.tsx")).toHaveLength(1);
  expect(await messages('ctx.fillStyle = "#ffffff";', "components/organizer/profile-photo-crop.tsx")).toEqual([]);
  expect(await messages('export const demo = <div style={{ color: "#ffffff" }}/>;', "components/organizer/profile-photo-crop.tsx")).toHaveLength(1);
});
