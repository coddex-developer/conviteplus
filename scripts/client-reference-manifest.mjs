import ts from "typescript";

// These are data-compression templates emitted by Turbopack 16.5. Their ASTs
// must match before we expand the corresponding data; none is executed.
const templates = {
  r: "(...a) => { const parts = []; for (let i = 0; i < a.length; i += 2) parts.push(s.slice(a[i], a[i] + a[i + 1])); return parts.length === 1 ? parts[0] : [].concat(...parts); }",
  e: '(id, chunks, async = false) => ({ id, name: "*", chunks, async })',
  n: '(id, chunks, async) => ({ "*": e(id, chunks, async) })',
};
const printer = ts.createPrinter({ removeComments: true });
const print = (node, file) => printer.printNode(ts.EmitHint.Unspecified, node, file);
const knownHelpers = new Map(Object.entries(templates).map(([name, source]) => {
  const file = ts.createSourceFile("helper.js", `const ${name} = ${source};`, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  return [name, print(file.statements[0].declarationList.declarations[0].initializer, file)];
}));
const unsupported = () => { throw Error("Unsupported Next.js client-reference manifest"); };
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isIndex = value => Number.isSafeInteger(value) && value >= 0;

/** Decode only the data grammar of known manifests, never arbitrary JavaScript. */
export function parseClientManifest(source) {
  const legacy = /^(?:globalThis\.__RSC_MANIFEST\s*=\s*\(globalThis\.__RSC_MANIFEST\s*\|\|\s*\{\}\)\s*;\s*)?globalThis\.__RSC_MANIFEST\[\s*("(?:\\.|[^"\\])*")\s*\]\s*=\s*([\s\S]+?)\s*;?\s*$/.exec(source.trim());
  if (legacy) {
    const data = JSON.parse(legacy[2]);
    if (!isObject(data)) throw Error("Invalid client-reference data");
    return { entry: JSON.parse(legacy[1]), data };
  }

  const file = ts.createSourceFile("manifest.js", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  if (file.parseDiagnostics.length || file.statements.length !== 1) return unsupported();
  const statement = file.statements[0];
  if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) return unsupported();
  const call = statement.expression;
  if (call.arguments.length || call.typeArguments?.length || call.questionDotToken || !ts.isParenthesizedExpression(call.expression)) return unsupported();
  const wrapper = call.expression.expression;
  if (!ts.isArrowFunction(wrapper) || wrapper.parameters.length || wrapper.modifiers?.length
    || wrapper.type || wrapper.typeParameters?.length || !ts.isBlock(wrapper.body)) return unsupported();
  const statements = [...wrapper.body.statements], assignment = statements.pop();
  if (!assignment || !ts.isExpressionStatement(assignment) || !ts.isBinaryExpression(assignment.expression)) return unsupported();
  const { left, right, operatorToken } = assignment.expression;
  if (operatorToken.kind !== ts.SyntaxKind.EqualsToken || !ts.isIdentifier(right) || right.text !== "m"
    || !ts.isElementAccessExpression(left) || left.questionDotToken || !ts.isStringLiteral(left.argumentExpression)
    || !ts.isParenthesizedExpression(left.expression)) return unsupported();
  const target = left.expression.expression;
  if (!ts.isBinaryExpression(target) || target.operatorToken.kind !== ts.SyntaxKind.QuestionQuestionEqualsToken
    || !ts.isPropertyAccessExpression(target.left) || !ts.isIdentifier(target.left.expression)
    || target.left.expression.text !== "globalThis" || target.left.name.text !== "__RSC_MANIFEST"
    || !ts.isObjectLiteralExpression(target.right) || target.right.properties.length) return unsupported();

  const constants = new Map(), helpers = new Set();
  function expandHelper(name, args) {
    if (!helpers.has(name)) return unsupported();
    if (name === "r") {
      const strings = constants.get("s");
      if (!Array.isArray(strings) || args.length % 2 || !args.every(isIndex)) return unsupported();
      const out = [];
      for (let index = 0; index < args.length; index += 2) {
        const start = args[index], count = args[index + 1];
        if (start + count > strings.length) return unsupported();
        out.push(...strings.slice(start, start + count));
      }
      return out;
    }
    const [id, chunks, async = false] = args;
    if (args.length < 2 || args.length > 3 || !(typeof id === "string" || isIndex(id))
      || !Array.isArray(chunks) || !chunks.every(chunk => typeof chunk === "string") || typeof async !== "boolean") return unsupported();
    const entry = { id, name: "*", chunks, async };
    if (name === "n" && !helpers.has("e")) return unsupported();
    return name === "n" ? { "*": entry } : entry;
  }
  function data(node) {
    if (ts.isStringLiteral(node)) return node.text;
    if (ts.isNumericLiteral(node)) {
      const number = Number(node.text);
      if (!Number.isFinite(number)) return unsupported();
      return number;
    }
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (node.kind === ts.SyntaxKind.NullKeyword) return null;
    if (ts.isArrayLiteralExpression(node)) return node.elements.map(data);
    if (ts.isObjectLiteralExpression(node)) {
      const entries = [], keys = new Set();
      for (const property of node.properties) {
        if (!ts.isPropertyAssignment(property) || !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))) return unsupported();
        const key = property.name.text;
        if (keys.has(key) || ["__proto__", "constructor", "prototype"].includes(key)) return unsupported();
        keys.add(key); entries.push([key, data(property.initializer)]);
      }
      return Object.fromEntries(entries);
    }
    if (ts.isIdentifier(node) && constants.has(node.text)) return constants.get(node.text);
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const left = data(node.left), right = data(node.right);
      if (typeof left !== "string" || typeof right !== "string") return unsupported();
      return left + right;
    }
    if (ts.isElementAccessExpression(node) && !node.questionDotToken && ts.isIdentifier(node.expression) && ts.isNumericLiteral(node.argumentExpression)) {
      const array = constants.get(node.expression.text), index = Number(node.argumentExpression.text);
      if (!Array.isArray(array) || !isIndex(index) || index >= array.length) return unsupported();
      return array[index];
    }
    if (ts.isCallExpression(node) && !node.questionDotToken && !node.typeArguments?.length && ts.isIdentifier(node.expression)) return expandHelper(node.expression.text, node.arguments.map(data));
    return unsupported();
  }
  for (const statement of statements) {
    if (!ts.isVariableStatement(statement) || statement.modifiers?.length
      || !(statement.declarationList.flags & ts.NodeFlags.Const)) return unsupported();
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name) || declaration.type || declaration.exclamationToken || !declaration.initializer) return unsupported();
      const name = declaration.name.text;
      if (constants.has(name) || helpers.has(name)) return unsupported();
      if (knownHelpers.has(name)) {
        if (print(declaration.initializer, file) !== knownHelpers.get(name)) return unsupported();
        helpers.add(name);
      } else {
        if (!/^(?:p\d+|s|l|m)$/.test(name)) return unsupported();
        const value = data(declaration.initializer);
        if (/^p\d+$/.test(name) && typeof value !== "string"
          || name === "s" && (!Array.isArray(value) || !value.every(item => typeof item === "string"))
          || name === "l" && (!Array.isArray(value) || !value.every(Array.isArray))
          || name === "m" && !isObject(value)) return unsupported();
        constants.set(name, value);
      }
    }
  }
  if (!constants.has("m")) return unsupported();
  return { entry: left.argumentExpression.text, data: constants.get("m") };
}
