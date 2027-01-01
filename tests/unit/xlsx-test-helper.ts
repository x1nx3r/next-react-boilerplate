import { inflateRawSync } from "node:zlib";

export type ParsedXlsxCell = {
  ref: string;
  column: number;
  row: number;
  type: "string" | "number" | "boolean";
  value: string | number | boolean;
  style?: string;
};

export type ParsedXlsxRow = {
  rowNumber: number;
  cells: ParsedXlsxCell[];
};

function findEndOfCentralDirectory(bytes: Uint8Array): number {
  for (let index = bytes.length - 22; index >= 0; index -= 1) {
    if (
      bytes[index] === 0x50 &&
      bytes[index + 1] === 0x4b &&
      bytes[index + 2] === 0x05 &&
      bytes[index + 3] === 0x06
    ) {
      return index;
    }
  }
  throw new Error("ZIP end of central directory was not found.");
}

export function crc32ForTest(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function readZipEntries(input: Uint8Array): Map<string, Uint8Array> {
  const bytes = Buffer.from(input);
  const eocd = findEndOfCentralDirectory(bytes);
  const entryCount = bytes.readUInt16LE(eocd + 10);
  const centralDirectoryOffset = bytes.readUInt32LE(eocd + 16);
  const entries = new Map<string, Uint8Array>();
  let cursor = centralDirectoryOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (bytes.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error("Invalid central directory header.");
    }
    const method = bytes.readUInt16LE(cursor + 10);
    const expectedCrc = bytes.readUInt32LE(cursor + 16);
    const compressedSize = bytes.readUInt32LE(cursor + 20);
    const uncompressedSize = bytes.readUInt32LE(cursor + 24);
    const nameLength = bytes.readUInt16LE(cursor + 28);
    const extraLength = bytes.readUInt16LE(cursor + 30);
    const commentLength = bytes.readUInt16LE(cursor + 32);
    const localHeaderOffset = bytes.readUInt32LE(cursor + 42);
    const name = bytes
      .subarray(cursor + 46, cursor + 46 + nameLength)
      .toString("utf8");
    if (bytes.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error(`Invalid local header for ${name}.`);
    }
    const localNameLength = bytes.readUInt16LE(localHeaderOffset + 26);
    const localExtraLength = bytes.readUInt16LE(localHeaderOffset + 28);
    const dataStart =
      localHeaderOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
    const data =
      method === 0
        ? Buffer.from(compressed)
        : method === 8
          ? inflateRawSync(compressed)
          : (() => {
              throw new Error(`Unsupported ZIP method ${method}.`);
            })();
    if (data.length !== uncompressedSize) {
      throw new Error(`Uncompressed size mismatch for ${name}.`);
    }
    if (crc32ForTest(data) !== expectedCrc) {
      throw new Error(`CRC mismatch for ${name}.`);
    }
    entries.set(name, new Uint8Array(data));
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function decodeXml(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, decimal: string) =>
      String.fromCodePoint(Number.parseInt(decimal, 10)),
    )
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function readAttribute(attributes: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\s)${escaped}="([^"]*)"`).exec(attributes);
  return match ? decodeXml(match[1] ?? "") : "";
}

function columnIndexFromReference(ref: string): number {
  const letters = /^([A-Z]+)/.exec(ref)?.[1] ?? "A";
  let index = 0;
  for (const letter of letters) {
    index = index * 26 + (letter.charCodeAt(0) - 64);
  }
  return index - 1;
}

export function xlsxSheetNames(bytes: Uint8Array): string[] {
  const entries = readZipEntries(bytes);
  const workbook = Buffer.from(entries.get("xl/workbook.xml") ?? []).toString(
    "utf8",
  );
  return [...workbook.matchAll(/<sheet\b([^>]*)\/>/g)].map((match) =>
    readAttribute(match[1] ?? "", "name"),
  );
}

function sheetPath(bytes: Uint8Array, sheetName: string): string {
  const entries = readZipEntries(bytes);
  const workbook = Buffer.from(entries.get("xl/workbook.xml") ?? []).toString(
    "utf8",
  );
  const sheetTag = [...workbook.matchAll(/<sheet\b([^>]*)\/>/g)]
    .map((match) => match[1] ?? "")
    .find((attributes) => readAttribute(attributes, "name") === sheetName);
  if (!sheetTag) throw new Error(`Sheet ${sheetName} was not found.`);
  const relationshipId = /r:id="([^"]*)"/.exec(sheetTag)?.[1] ?? "";
  const rels = Buffer.from(
    entries.get("xl/_rels/workbook.xml.rels") ?? [],
  ).toString("utf8");
  const relationship = [...rels.matchAll(/<Relationship\b([^>]*)\/>/g)]
    .map((match) => match[1] ?? "")
    .find((attributes) => readAttribute(attributes, "Id") === relationshipId);
  if (!relationship) {
    throw new Error(`Relationship ${relationshipId} was not found.`);
  }
  const target = readAttribute(relationship, "Target");
  return target.startsWith("/") ? target.slice(1) : `xl/${target}`;
}

function readSharedStrings(entries: Map<string, Uint8Array>): string[] {
  const raw = entries.get("xl/sharedStrings.xml");
  if (!raw) return [];
  const xml = Buffer.from(raw).toString("utf8");
  return [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((match) =>
    [...(match[1] ?? "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)]
      .map((part) => decodeXml(part[1] ?? ""))
      .join(""),
  );
}

export function readXlsxSheetCells(
  bytes: Uint8Array,
  sheetName: string,
): ParsedXlsxRow[] {
  const entries = readZipEntries(bytes);
  const sharedStrings = readSharedStrings(entries);
  const xml = Buffer.from(
    entries.get(sheetPath(bytes, sheetName)) ?? [],
  ).toString("utf8");
  const rows: ParsedXlsxRow[] = [];
  for (const rowMatch of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const rowAttributes = rowMatch[1] ?? "";
    const rowNumber = Number(readAttribute(rowAttributes, "r")) || 1;
    const cells: ParsedXlsxCell[] = [];
    for (const cellMatch of (rowMatch[2] ?? "").matchAll(
      /<c\b([^>]*)>([\s\S]*?)<\/c>/g,
    )) {
      const attributes = cellMatch[1] ?? "";
      const body = cellMatch[2] ?? "";
      const ref = readAttribute(attributes, "r");
      const typeAttribute = readAttribute(attributes, "t");
      const style = readAttribute(attributes, "s") || undefined;
      if (typeAttribute === "inlineStr") {
        const text = /<t\b[^>]*>([\s\S]*?)<\/t>/.exec(body)?.[1] ?? "";
        cells.push({
          ref,
          column: columnIndexFromReference(ref),
          row: rowNumber,
          type: "string",
          value: decodeXml(text),
          ...(style ? { style } : {}),
        });
      } else if (typeAttribute === "s" || typeAttribute === "str") {
        const indexText = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "";
        const value =
          typeAttribute === "s"
            ? (sharedStrings[Number(indexText)] ?? "")
            : decodeXml(indexText);
        cells.push({
          ref,
          column: columnIndexFromReference(ref),
          row: rowNumber,
          type: "string",
          value,
          ...(style ? { style } : {}),
        });
      } else if (typeAttribute === "b") {
        const value = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "0";
        cells.push({
          ref,
          column: columnIndexFromReference(ref),
          row: rowNumber,
          type: "boolean",
          value: value === "1",
          ...(style ? { style } : {}),
        });
      } else {
        const value = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "";
        cells.push({
          ref,
          column: columnIndexFromReference(ref),
          row: rowNumber,
          type: "number",
          value: Number(value),
          ...(style ? { style } : {}),
        });
      }
    }
    rows.push({ rowNumber, cells });
  }
  return rows;
}

export function readXlsxSheetStrings(
  bytes: Uint8Array,
  sheetName: string,
): string[][] {
  const parsedRows = readXlsxSheetCells(bytes, sheetName);
  const maxColumns = parsedRows.reduce(
    (maximum, row) =>
      Math.max(maximum, ...row.cells.map((cell) => cell.column + 1)),
    0,
  );
  return parsedRows.map((row) => {
    const values = new Array<string>(maxColumns).fill("");
    for (const cell of row.cells) {
      values[cell.column] = String(cell.value);
    }
    return values;
  });
}

export function readXlsxSheetRecords(
  bytes: Uint8Array,
  sheetName: string,
): { header: string[]; records: Array<Record<string, string>> } {
  const rows = readXlsxSheetStrings(bytes, sheetName);
  const header = rows[0] ?? [];
  const records = rows.slice(1).map((row) => {
    const record: Record<string, string> = {};
    header.forEach((key, index) => {
      record[key] = row[index] ?? "";
    });
    return record;
  });
  return { header, records };
}

export function xlsxDocumentText(bytes: Uint8Array): string {
  return [...readZipEntries(bytes).entries()]
    .filter(([name]) => name.endsWith(".xml") || name.endsWith(".rels"))
    .map(([, data]) => Buffer.from(data).toString("utf8"))
    .join("\n");
}

export function readXlsxMetadata(
  bytes: Uint8Array,
  sheetName = "Metadata",
): Record<string, string> {
  const rows = readXlsxSheetStrings(bytes, sheetName);
  const metadata: Record<string, string> = {};
  for (const row of rows.slice(1)) {
    if (row[0]) metadata[row[0]] = row[1] ?? "";
  }
  return metadata;
}
