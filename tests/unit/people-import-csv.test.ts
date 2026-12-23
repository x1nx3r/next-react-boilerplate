import { describe, expect, it } from "vitest";
import { parseCsv, serializeCsvRow } from "@/lib/people/import-csv";
import { DomainError } from "@/lib/platform/errors";

function captureError(fn: () => unknown): DomainError {
  try {
    fn();
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected a DomainError.");
}

describe("parseCsv", () => {
  it("parses a header and LF rows with 1-based data row numbers", () => {
    const parsed = parseCsv(
      "legalName,personalEmail\nAyu,ayu@example.com\nBudi,budi@example.com\n",
    );
    expect(parsed.header).toEqual(["legalName", "personalEmail"]);
    expect(parsed.totalRows).toBe(2);
    expect(parsed.records[0]).toMatchObject({
      row: 1,
      values: { legalName: "Ayu", personalEmail: "ayu@example.com" },
    });
    expect(parsed.records[1]?.row).toBe(2);
    expect(parsed.records[1]?.values.legalName).toBe("Budi");
  });

  it("strips a UTF-8 BOM and handles CRLF line endings", () => {
    const bytes = new Uint8Array(
      Buffer.from('\uFEFFlegalName,phone\r\n"Ayu, Lestari",0812\r\n', "utf8"),
    );
    const parsed = parseCsv(bytes);
    expect(parsed.header).toEqual(["legalName", "phone"]);
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0]?.values.legalName).toBe("Ayu, Lestari");
    expect(parsed.records[0]?.values.phone).toBe("0812");
  });

  it("handles doubled quotes and commas/newlines inside quoted fields", () => {
    const csv = [
      "legalName,notes,phone",
      '"Ayu ""A"" Lestari","Line one',
      'Line two, with comma",0812',
      "Budi,plain,0813",
    ].join("\n");
    const parsed = parseCsv(csv);
    expect(parsed.records).toHaveLength(2);
    expect(parsed.records[0]?.values.legalName).toBe('Ayu "A" Lestari');
    expect(parsed.records[0]?.values.notes).toBe(
      "Line one\nLine two, with comma",
    );
    expect(parsed.records[0]?.values.phone).toBe("0812");
    expect(parsed.records[1]?.values.notes).toBe("plain");
  });

  it("trims header names and skips blank lines without dropping # records", () => {
    const csv = [
      " legalName , personalEmail ",
      "",
      "# metadata comment, with comma",
      "Ayu,ayu@example.com",
      "",
      "Budi,budi@example.com",
    ].join("\r\n");
    const parsed = parseCsv(csv);
    expect(parsed.header).toEqual(["legalName", "personalEmail"]);
    expect(parsed.totalRows).toBe(3);
    expect(parsed.records[0]).toMatchObject({
      row: 1,
      values: {
        legalName: "# metadata comment",
        personalEmail: " with comma",
      },
    });
    expect(parsed.records[1]?.row).toBe(2);
    expect(parsed.records[1]?.values.legalName).toBe("Ayu");
    expect(parsed.records[2]?.row).toBe(3);
    expect(parsed.records[2]?.values.legalName).toBe("Budi");
  });

  it("preserves valid RFC 4180 records whose first field starts with #", () => {
    const parsed = parseCsv(
      "legalName,personalEmail\n#Ann,ann@example.com\n#Bob\n",
    );
    expect(parsed.totalRows).toBe(2);
    expect(parsed.records[0]?.values.legalName).toBe("#Ann");
    expect(parsed.records[0]?.values.personalEmail).toBe("ann@example.com");
    expect(parsed.records[1]?.values.legalName).toBe("#Bob");
  });

  it("keeps extra and missing cells for row-level validation", () => {
    const parsed = parseCsv("a,b,c\n1,2\n1,2,3,4\n");
    expect(parsed.records[0]?.cells).toEqual(["1", "2"]);
    expect(parsed.records[0]?.values.c).toBe("");
    expect(parsed.records[1]?.cells).toEqual(["1", "2", "3", "4"]);
    expect(parsed.records[1]?.values.c).toBe("3");
  });

  it("rejects malformed CSV input", () => {
    for (const bad of [
      "",
      "   \n\n",
      'a,b\n"unterminated,1\n',
      'a,b\n"x"y,1\n',
      'a,b\nx"y,1\n',
      "a,a\n1,2\n",
      "a,,c\n1,2,3\n",
    ]) {
      const error = captureError(() => parseCsv(bad));
      expect(error.code).toBe("VALIDATION_FAILED");
      expect(error.fields?.file).toBe("invalid_csv");
    }
    const invalidUtf8 = new Uint8Array([0xff, 0xfe, 0xfd]);
    expect(captureError(() => parseCsv(invalidUtf8)).code).toBe(
      "VALIDATION_FAILED",
    );
    const nul = new Uint8Array(Buffer.from("a,b\n1,2\0\n", "utf8"));
    expect(captureError(() => parseCsv(nul)).fields?.file).toBe("invalid_csv");
  });
});

describe("serializeCsvRow", () => {
  it("quotes commas, quotes, newlines and surrounding spaces", () => {
    expect(serializeCsvRow(["Ayu", null, 42, true])).toBe("Ayu,,42,true");
    expect(serializeCsvRow(["Ayu, Lestari"])).toBe('"Ayu, Lestari"');
    expect(serializeCsvRow(['Ayu "A"'])).toBe('"Ayu ""A"""');
    expect(serializeCsvRow(["line1\nline2"])).toBe('"line1\nline2"');
    expect(serializeCsvRow([" padded "])).toBe('" padded "');
  });

  it("round-trips through parseCsv", () => {
    const row = ['Ayu "A", Lestari', "line1\nline2", ""];
    const parsed = parseCsv(
      `${serializeCsvRow(["name", "notes", "x"])}\n${serializeCsvRow(row)}\n`,
    );
    expect(parsed.records[0]?.cells).toEqual(row);
  });
});
