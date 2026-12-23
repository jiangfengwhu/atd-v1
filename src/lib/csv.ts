export const UTF8_BOM = '\uFEFF';

const FORMULA_LEADING_PATTERN = /^[=+\-@\t\r]/;
const FORMULA_WHITESPACE_PREFIX_PATTERN = /^[ \t\r]+[=+\-@]/;

/**
 * Neutralizes spreadsheet formula injection (CSV/DDE injection) and applies
 * strict RFC 4180 cell quoting.
 */
export function escapeCsvCell(
  raw: string | number | boolean | null | undefined,
): string {
  if (raw === null || raw === undefined) {
    return '';
  }

  let value = String(raw);

  if (
    FORMULA_LEADING_PATTERN.test(value) ||
    FORMULA_WHITESPACE_PREFIX_PATTERN.test(value)
  ) {
    value = `'${value}`;
  }

  if (
    value.includes(',') ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }

  return value;
}

export function serializeCsv(
  headers: readonly string[],
  rows: ReadonlyArray<
    ReadonlyArray<string | number | boolean | null | undefined>
  >,
): string {
  const lines: string[] = [headers.map((h) => escapeCsvCell(h)).join(',')];
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','));
  }
  return `${UTF8_BOM}${lines.join('\r\n')}\r\n`;
}
