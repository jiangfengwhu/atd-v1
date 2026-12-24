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

export interface ParsedCsvRow {
  /** 1-based physical starting line number in the CSV file (header is line 1). */
  lineNumber: number;
  /** Raw unescaped cell values aligned with headers. */
  values: string[];
}

export interface ParsedCsvResult {
  headers: string[];
  normalizedHeaders: string[];
  rows: ParsedCsvRow[];
}

export class CsvParseError extends Error {
  lineNumber: number;

  constructor(message: string, lineNumber: number) {
    super(message);
    this.name = 'CsvParseError';
    this.lineNumber = lineNumber;
  }
}

/**
 * Reverses the leading single-quote neutralization added by `escapeCsvCell`
 * for spreadsheet formula injection protection.
 */
export function unescapeCsvFormulaCell(value: string): string {
  if (!value.startsWith("'")) {
    return value;
  }
  const rest = value.slice(1);
  if (
    FORMULA_LEADING_PATTERN.test(rest) ||
    FORMULA_WHITESPACE_PREFIX_PATTERN.test(rest)
  ) {
    return rest;
  }
  return value;
}

/**
 * Normalizes a CSV header name into a lowercase snake_case lookup key.
 */
export function normalizeCsvHeader(header: string): string {
  return unescapeCsvFormulaCell(header)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

/**
 * Strict RFC 4180 CSV parser:
 * - Strips optional UTF-8 BOM
 * - Supports quoted cells with `""` escaping and embedded newlines
 * - Supports both `\r\n` and `\n` line endings
 * - Reverses formula-injection leading single quotes from `escapeCsvCell`
 * - Skips completely empty trailing/blank lines
 */
export function parseCsv(
  rawInput: string,
  options?: { maxDataRows?: number },
): ParsedCsvResult {
  const maxDataRows = options?.maxDataRows;
  const input = rawInput.startsWith(UTF8_BOM)
    ? rawInput.slice(UTF8_BOM.length)
    : rawInput;

  if (input.trim().length === 0) {
    return { headers: [], normalizedHeaders: [], rows: [] };
  }

  const records: ParsedCsvRow[] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;
  let fieldStarted = false;
  let lineNumber = 1;
  let rowStartLine = 1;

  const pushCurrentRow = () => {
    currentRow.push(unescapeCsvFormulaCell(currentField));
    const isCompletelyEmpty =
      currentRow.length === 1 && currentRow[0].trim() === '';
    if (!isCompletelyEmpty) {
      if (maxDataRows !== undefined && records.length >= maxDataRows + 1) {
        throw new CsvParseError(
          `CSV 数据行数超过上限（最多支持 ${maxDataRows} 行有效数据）`,
          rowStartLine,
        );
      }
      records.push({
        lineNumber: rowStartLine,
        values: currentRow,
      });
    }
    currentRow = [];
    currentField = '';
    fieldStarted = false;
  };

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\r') {
          if (input[i + 1] === '\n') {
            currentField += '\r\n';
            i += 1;
          } else {
            currentField += '\r';
          }
          lineNumber += 1;
        } else if (ch === '\n') {
          currentField += '\n';
          lineNumber += 1;
        } else {
          currentField += ch;
        }
      }
      continue;
    }

    if (!fieldStarted && currentRow.length === 0 && currentField.length === 0) {
      rowStartLine = lineNumber;
    }

    if (ch === '"' && !fieldStarted && currentField.length === 0) {
      inQuotes = true;
      fieldStarted = true;
      continue;
    }

    if (ch === ',') {
      currentRow.push(unescapeCsvFormulaCell(currentField));
      currentField = '';
      fieldStarted = false;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && input[i + 1] === '\n') {
        i += 1;
      }
      pushCurrentRow();
      lineNumber += 1;
      rowStartLine = lineNumber;
      continue;
    }

    currentField += ch;
    fieldStarted = true;
  }

  if (inQuotes) {
    throw new CsvParseError('CSV 存在未闭合的双引号', rowStartLine);
  }

  if (fieldStarted || currentRow.length > 0 || currentField.length > 0) {
    pushCurrentRow();
  }

  if (records.length === 0) {
    return { headers: [], normalizedHeaders: [], rows: [] };
  }

  const headerRecord = records[0];
  const headers = headerRecord.values.map((h) => h.trim());
  const normalizedHeaders = headers.map((h) => normalizeCsvHeader(h));
  const dataRows = records.slice(1);

  return {
    headers,
    normalizedHeaders,
    rows: dataRows,
  };
}
