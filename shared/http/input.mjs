// Keep text (including passwords and punctuation) intact. Schemas still decide
// field types and allowed destinations. HTML escaping belongs to the renderer.
const reserved = new Set(["__proto__", "constructor", "prototype"]);
const blockedProtocols = new Set(["javascript:", "vbscript:", "data:", "file:", "blob:"]);
const destination = /(?:url|href|src|link)$/i;

function validate(value, depth, isDestination = false) {
  if (depth > 48) throw new SyntaxError("Invalid input");
  if (typeof value === "string" && isDestination) {
    // Parse like the browser. Relative links and template variables remain valid.
    const url = URL.parse(value.trimStart(), "https://example.invalid/");
    if (url && blockedProtocols.has(url.protocol)) throw new SyntaxError("Invalid input");
  }
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) validate(item, depth + 1, isDestination);
    return;
  }
  for (const key of Object.keys(value)) {
    if (key.startsWith("$") || key.includes(".") || key.includes("\0") || reserved.has(key)) {
      throw new SyntaxError("Invalid input");
    }
    validate(value[key], depth + 1, destination.test(key));
  }
}

export function parseInputJson(text) {
  const value = JSON.parse(text);
  validate(value, 0);
  return value;
}
