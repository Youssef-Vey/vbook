/**
 * Minimal CSV builder (RFC 4180).
 *
 * - A field is quoted when it contains a comma, a double quote, or a line
 *   break; embedded double quotes are doubled.
 * - Rows are joined with CRLF and the file starts with a UTF-8 BOM so
 *   Excel opens non-ASCII names (accents, Arabic) correctly.
 * - `null` / `undefined` become an empty field.
 */

export function csvEscape(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** One CSV row (without the trailing line break). */
export function csvRow(values: Array<string | null | undefined>): string {
  return values.map(csvEscape).join(",");
}

/**
 * A complete CSV document: BOM + header row + data rows, CRLF-separated,
 * with a trailing line break. Pure — safe to unit test without I/O.
 */
export function toCsv(
  headers: string[],
  rows: Array<Array<string | null | undefined>>
): string {
  const lines = [csvRow(headers), ...rows.map(csvRow)];
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
