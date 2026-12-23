import { domainError } from "@/lib/platform/errors";

export type CsvRecord = {
  /** 1-based data record index (header row is not counted). */
  row: number;
  values: Record<string, string>;
  cells: string[];
};

export type ParsedCsv = {
  header: string[];
  records: CsvRecord[];
  totalRows: number;
};

function invalidCsv(message: string): never {
  throw domainError("VALIDATION_FAILED", { file: "invalid_csv" }, message);
}

function decodeText(input: string | Uint8Array): string {
  let text: string;
  if (typeof input === "string") {
    text = input;
  } else {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(input);
    } catch {
      invalidCsv("CSV file must be valid UTF-8 text.");
    }
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (text.includes("\0")) invalidCsv("CSV file contains NUL bytes.");
  return text;
}

/**
 * RFC 4180 CSV parser: quoted fields, doubled quotes, commas and newlines
 * inside quotes, CRLF/LF/CR line endings, UTF-8 BOM stripping, a header row
 * and `#` comment rows. Pure and side-effect free so it can be unit tested.
 */
export function parseCsv(input: string | Uint8Array): ParsedCsv {
  const text = decodeText(input);
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let inQuotes = false;
  let justClosedQuote = false;

  const pushRecord = () => {
    record.push(field);
    field = "";
    if (record.length === 1 && record[0] === "") {
      record = [];
      return;
    }
    records.push(record);
    record = [];
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        justClosedQuote = true;
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }

    if (justClosedQuote) {
      if (ch === ",") {
        record.push(field);
        field = "";
        justClosedQuote = false;
        i += 1;
        continue;
      }
      if (ch === "\r" || ch === "\n") {
        justClosedQuote = false;
        pushRecord();
        i += ch === "\r" && text[i + 1] === "\n" ? 2 : 1;
        continue;
      }
      if (ch === " " || ch === "\t") {
        i += 1;
        continue;
      }
      invalidCsv("Unexpected character after a closing quote.");
    }

    if (ch === "#" && record.length === 0 && field.length === 0) {
      while (i < text.length && text[i] !== "\r" && text[i] !== "\n") i += 1;
      if (i < text.length) {
        i += text[i] === "\r" && text[i + 1] === "\n" ? 2 : 1;
      }
      continue;
    }

    if (ch === '"') {
      if (field.length === 0) {
        inQuotes = true;
        i += 1;
        continue;
      }
      invalidCsv("Unexpected quote inside an unquoted field.");
    }

    if (ch === ",") {
      record.push(field);
      field = "";
      i += 1;
      continue;
    }

    if (ch === "\r" || ch === "\n") {
      pushRecord();
      i += ch === "\r" && text[i + 1] === "\n" ? 2 : 1;
      continue;
    }

    field += ch;
    i += 1;
  }

  if (inQuotes) invalidCsv("Unterminated quoted field.");
  if (field.length > 0 || record.length > 0 || justClosedQuote) {
    pushRecord();
  }

  if (records.length === 0) invalidCsv("CSV file is empty.");
  const headerRecord = records.shift() as string[];
  const header = headerRecord.map((cell) => cell.trim());
  if (header.length === 0 || header.some((name) => name.length === 0)) {
    invalidCsv("CSV header contains an empty column name.");
  }
  const seen = new Set<string>();
  for (const name of header) {
    const normalized = name.toLowerCase();
    if (seen.has(normalized)) {
      invalidCsv(`CSV header contains duplicate column "${name}".`);
    }
    seen.add(normalized);
  }

  const parsedRecords: CsvRecord[] = records.map((cells, index) => {
    const values: Record<string, string> = {};
    for (let column = 0; column < header.length; column += 1) {
      values[header[column]] = cells[column] ?? "";
    }
    return { row: index + 1, values, cells };
  });

  return { header, records: parsedRecords, totalRows: parsedRecords.length };
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value) || /^\s|\s$/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Serializes one CSV record with RFC 4180 quoting. */
export function serializeCsvRow(
  values: ReadonlyArray<string | number | boolean | null | undefined>,
): string {
  return values
    .map((value) =>
      escapeCsvCell(value === null || value === undefined ? "" : String(value)),
    )
    .join(",");
}
