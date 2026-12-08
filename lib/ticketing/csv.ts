// Quote all cells; neutralize spreadsheet formulas, including leading whitespace.
export function csvCell(value: unknown) {
  let s = value == null ? "" : value instanceof Date ? value.toISOString() : String(value);
  if (/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g,'""') + '"';
}
export function csvLine(cells: unknown[]) { return cells.map(csvCell).join(";")+"\r\n"; }
