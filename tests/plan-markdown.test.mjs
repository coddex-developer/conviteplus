import assert from "node:assert/strict";
import { test } from "vitest";
import { planInlineFormatting } from "@/lib/billing/plan-markdown";

const text = value => ({type:"text",value});
const element = (tagName, ...children) => ({type:"element",tagName,properties:{},children});
const root = (...children) => ({type:"root",children});

test("plan descriptions support underline and strike without changing ordinary text", () => {
  const tree = root(element("p", text("Até ++80 pessoas++ e ~~R$ 9,99~~. "), element("strong",text("Sem mensalidade"))));
  planInlineFormatting()(tree);
  assert.deepEqual(tree,root(element("p",text("Até "),element("u",text("80 pessoas")),text(" e "),element("s",text("R$ 9,99")),text(". "),element("strong",text("Sem mensalidade")))));
});

test("plan formatting preserves plain descriptions and code, and never makes text into HTML", () => {
  const tree = root(element("p",text("Texto simples"),element("code",text("++literal++")),text("++<script>alert(1)</script>++")));
  planInlineFormatting()(tree);
  assert.deepEqual(tree,root(element("p",text("Texto simples"),element("code",text("++literal++")),element("u",text("<script>alert(1)</script>")))));
});

test("incomplete formatting stays literal", () => {
  const tree = root(element("p",text("++incompleto")));
  planInlineFormatting()(tree);
  assert.deepEqual(tree,root(element("p",text("++incompleto"))));
});
