import assert from "node:assert/strict";
import { test } from "vitest";
import { decodePlanDocument, encodePlanDocument, planDocumentFromLegacy, validatePlanDocument } from "@/lib/billing/plan-description";
const doc = (...content) => ({type:"doc",content});
const paragraph = (text, marks=[]) => ({type:"paragraph",content:[{type:"text",text,marks}]});

test("visual plan descriptions retain inline formatting and plain text", () => {
  const value = doc(paragraph("Até 80 pessoas", [{type:"bold"},{type:"underline"}]));
  const encoded = encodePlanDocument(value);
  assert.equal(encoded.description,"Até 80 pessoas");
  assert.deepEqual(decodePlanDocument(encoded.descriptionRich), validatePlanDocument(value));
});
test("old Markdown is opened with previous formatting", () => {
  const value = planDocumentFromLegacy("**Oferta**\n- ++80 pessoas++\n- ~~Preço antigo~~");
  assert.equal(value.content[0].content[0].marks[0].type,"bold");
  assert.equal(value.content[1].content[0].content[0].content[0].marks[0].type,"underline");
  assert.equal(value.content[1].content[1].content[0].content[0].marks[0].type,"strike");
});
test("plan descriptions disallow links and images and enforce length", () => {
  assert.equal(validatePlanDocument(doc(paragraph("x".repeat(401)))),null);
  assert.equal(validatePlanDocument(doc(paragraph("click",[{type:"link",attrs:{href:"https://example.com"}}]))),null);
  assert.equal(validatePlanDocument(doc({type:"image",attrs:{src:"https://res.cloudinary.com/demo/image/upload/image.png"}})),null);
  assert.equal(decodePlanDocument("not json"),null);
});
