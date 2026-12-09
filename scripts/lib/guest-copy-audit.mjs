import ts from "typescript";

const visibleAttributes = new Set(["aria-label", "aria-description", "alt", "placeholder", "title", "description", "label", "eyebrow"]);
const copyCalls = /^(?:setMessage|setError|setLoadError|setCodeError|setResendError|setRequestError|setResponseError)$/;
const prohibited = /\b(?:dashboard|checkout|oauth|jwt|payload|webhook|cron|worker|ttl|idempot[eê]n(?:cia|te)|endpoint|soft[- ]delete|dead[- ]letter)\b/i;

/** Scan presentation text; never import names, URLs, identifiers, technical docs, or API contracts. */
export function guestVisibleCopy(source, filename = "view.tsx") {
  const unit = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found = [];
  const add = node => {
    const value = ts.isJsxText(node) ? node.getText(unit).replace(/\s+/g, " ").trim() : node.text;
    if (typeof value === "string" && value.trim()) found.push({ value, line: unit.getLineAndCharacterOfPosition(node.getStart(unit)).line + 1 });
  };
  function content(node) {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) { presentation(node); return; }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) add(node);
    else if (!ts.isArrowFunction(node) && !ts.isFunctionExpression(node)) ts.forEachChild(node, content);
  }
  function attributes(node) {
    for (const attribute of node.properties) if (ts.isJsxAttribute(attribute) && visibleAttributes.has(attribute.name.getText(unit)) && attribute.initializer) content(attribute.initializer);
  }
  function presentation(node) {
    if (ts.isJsxElement(node)) { attributes(node.openingElement.attributes); for (const child of node.children) presentation(child); }
    else if (ts.isJsxSelfClosingElement(node)) attributes(node.attributes);
    else if (ts.isJsxFragment(node)) for (const child of node.children) presentation(child);
    else if (ts.isJsxText(node)) add(node);
    else if (ts.isJsxExpression(node) && node.expression) content(node.expression);
  }
  function visit(node) {
    if (ts.isVariableDeclaration(node) && /labels$/i.test(node.name.getText(unit)) && node.initializer) content(node.initializer);
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) presentation(node);
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText(unit);
      if (copyCalls.test(name) || /^toast\.(?:success|error|info|warning)$/.test(name) || name === "responseFeedback.setError") for (const argument of node.arguments) content(argument);
    }
    ts.forEachChild(node, visit);
  }
  visit(unit);
  return [...new Map(found.map(row => [row.line + ":" + row.value, row])).values()];
}
export function guestCopyViolations(source, filename) { return guestVisibleCopy(source, filename).filter(row => prohibited.test(row.value)); }
