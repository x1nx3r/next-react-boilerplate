import crypto from "node:crypto";
import zlib from "node:zlib";

const FIXED_DATE = "D:20260101000000+00'00'";

export function isPdf(buffer) {
  return buffer.subarray(0, 5).toString("latin1") === "%PDF-";
}

/**
 * Minimal classic-xref PDF reader for Skia/Chromium output. It scans objects
 * sequentially (taking the last definition, so incremental updates win) and
 * never relies on the xref table. Enough for inspection, text extraction and
 * outline page mapping; not a general-purpose PDF library.
 */
export function parsePdf(input) {
  const buffer = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (!isPdf(buffer)) throw new Error("Not a PDF (missing %PDF- header).");
  const s = buffer.toString("latin1");
  const objects = new Map();
  const objRe = /(?:^|[\r\n])(\d+)\s+0\s+obj\b/g;
  let match;
  let maxObject = 0;
  while ((match = objRe.exec(s))) {
    const num = Number(match[1]);
    maxObject = Math.max(maxObject, num);
    const bodyStart = match.index + match[0].length;
    const rawEnd = s.indexOf("endobj", bodyStart);
    if (rawEnd === -1) break;
    const raw = s.slice(bodyStart, rawEnd);
    const streamMatch = /stream\r?\n/.exec(raw);
    let dict = raw.trim();
    let data = null;
    let endIdx = rawEnd;
    if (streamMatch) {
      dict = raw.slice(0, streamMatch.index).trim();
      const dataStart = bodyStart + streamMatch.index + streamMatch[0].length;
      const lengthMatch = /\/Length\s+(\d+)/.exec(dict);
      let dataEnd;
      if (lengthMatch) {
        dataEnd = dataStart + Number(lengthMatch[1]);
      } else {
        dataEnd = s.lastIndexOf("endstream", rawEnd);
      }
      data = buffer.subarray(dataStart, dataEnd);
      endIdx = rawEnd;
    }
    objects.set(num, { num, dict, data, offset: match.index });
    objRe.lastIndex = endIdx;
  }

  let trailer = null;
  const trailerRe = /trailer\s*<<([\s\S]*?)>>\s*startxref\s+(\d+)/g;
  let tMatch;
  while ((tMatch = trailerRe.exec(s))) {
    trailer = { dict: tMatch[1], xrefOffset: Number(tMatch[2]) };
  }
  if (!trailer) {
    const fallback = /trailer\s*<<([\s\S]*?)>>/.exec(s);
    if (fallback) {
      const sx = /startxref\s+(\d+)/.exec(s.slice(fallback.index));
      trailer = {
        dict: fallback[1],
        xrefOffset: sx ? Number(sx[1]) : 0,
      };
    }
  }
  const pdf = { buffer, text: s, objects, maxObject, trailer };
  pdf.root = refNumber(trailer?.dict ?? "", "Root");
  pdf.info = refNumber(trailer?.dict ?? "", "Info");
  return pdf;
}

export function refNumber(dict, key) {
  const m = new RegExp(`/${key}\\s+(\\d+)\\s+0\\s+R`).exec(dict ?? "");
  return m ? Number(m[1]) : null;
}

export function getObject(pdf, num) {
  return num == null ? null : (pdf.objects.get(num) ?? null);
}

export function decodeStream(object) {
  if (!object || !object.data) return null;
  const dict = object.dict;
  if (/\/Filter\s*\/FlateDecode|\/Filter\s*\[\s*\/FlateDecode/.test(dict)) {
    return zlib.inflateSync(object.data).toString("latin1");
  }
  if (/\/Filter/.test(dict)) {
    throw new Error(`Unsupported stream filter in object ${object.num}`);
  }
  return object.data.toString("latin1");
}

export function decodePdfString(token) {
  if (!token) return "";
  const trimmed = token.trim();
  if (trimmed.startsWith("<") && !trimmed.startsWith("<<")) {
    let hex = trimmed
      .slice(1, trimmed.endsWith(">") ? -1 : undefined)
      .replace(/\s+/g, "");
    if (hex.length % 2 === 1) hex += "0";
    const bytes = Buffer.from(hex, "hex");
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      return utf16be(bytes.subarray(2));
    }
    return bytes.toString("latin1");
  }
  if (trimmed.startsWith("(")) {
    const inner = trimmed.slice(1, trimmed.endsWith(")") ? -1 : undefined);
    return unescapeLiteral(inner);
  }
  return trimmed;
}

function utf16be(bytes) {
  let out = "";
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
  }
  return out;
}

function unescapeLiteral(input) {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const next = input[i + 1];
    i += 1;
    if (next === "n") out += "\n";
    else if (next === "r") out += "\r";
    else if (next === "t") out += "\t";
    else if (next === "b") out += "\b";
    else if (next === "f") out += "\f";
    else if (next === "(" || next === ")" || next === "\\") out += next;
    else if (next === "\n") continue;
    else if (next === "\r") {
      if (input[i + 1] === "\n") i += 1;
      continue;
    } else if (/[0-7]/.test(next)) {
      let oct = next;
      while (oct.length < 3 && /[0-7]/.test(input[i + 1] ?? "")) {
        oct += input[i + 1];
        i += 1;
      }
      out += String.fromCharCode(parseInt(oct, 8));
    } else if (next !== undefined) {
      out += next;
    }
  }
  return out;
}

function scanStringValue(dict, key) {
  if (!dict) return null;
  const keyIdx = dict.search(new RegExp(`/${key}(?![A-Za-z0-9])`));
  if (keyIdx === -1) return null;
  let i = keyIdx + key.length + 1;
  while (i < dict.length && /\s/.test(dict[i])) i += 1;
  if (i >= dict.length) return null;
  if (dict[i] === "<" && dict[i + 1] === "<") return null;
  if (dict[i] === "<") {
    const end = dict.indexOf(">", i + 1);
    if (end === -1) return null;
    return decodePdfString(dict.slice(i, end + 1));
  }
  if (dict[i] === "(") {
    let depth = 0;
    let j = i;
    for (; j < dict.length; j += 1) {
      if (dict[j] === "\\") {
        j += 1;
        continue;
      }
      if (dict[j] === "(") depth += 1;
      else if (dict[j] === ")") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    return decodePdfString(dict.slice(i, j + 1));
  }
  const nameMatch = /^\/[^\s/[\]()<>]+/.exec(dict.slice(i));
  if (nameMatch) return nameMatch[0].slice(1);
  return null;
}

function arrayNumbers(dict, key) {
  const m = new RegExp(`/${key}\\s*\\[([^\\]]*)\\]`).exec(dict ?? "");
  if (!m) return null;
  const nums = m[1]
    .trim()
    .split(/\s+/)
    .map((value) => Number(value));
  return nums.every((value) => Number.isFinite(value)) ? nums : null;
}

function dictRefArray(dict, key) {
  const m = new RegExp(`/${key}\\s*\\[([^\\]]*)\\]`).exec(dict ?? "");
  if (!m) return [];
  const refs = [];
  for (const item of m[1].matchAll(/(\d+)\s+0\s+R/g)) {
    refs.push(Number(item[1]));
  }
  return refs;
}

function inlineDict(dict, key) {
  const idx = (dict ?? "").search(new RegExp(`/${key}\\s*<<`));
  if (idx === -1) return null;
  const start = dict.indexOf("<<", idx);
  let depth = 0;
  for (let i = start; i < dict.length - 1; i += 1) {
    if (dict[i] === "<" && dict[i + 1] === "<") {
      depth += 1;
      i += 1;
    } else if (dict[i] === ">" && dict[i + 1] === ">") {
      depth -= 1;
      i += 1;
      if (depth === 0) return dict.slice(start + 2, i - 1);
    }
  }
  return null;
}

export function getPageRefs(pdf) {
  const catalog = getObject(pdf, pdf.root);
  if (!catalog) return [];
  const pagesRef = refNumber(catalog.dict, "Pages");
  const pages = [];
  const visit = (num, depth = 0) => {
    if (depth > 32) return;
    const obj = getObject(pdf, num);
    if (!obj) return;
    if (/\/Type\s*\/Pages\b/.test(obj.dict)) {
      for (const kid of dictRefArray(obj.dict, "Kids")) visit(kid, depth + 1);
      return;
    }
    if (/\/Type\s*\/Page\b/.test(obj.dict)) pages.push(num);
  };
  if (pagesRef != null) visit(pagesRef);
  if (pages.length === 0) {
    for (const [num, obj] of pdf.objects) {
      if (/\/Type\s*\/Page\b/.test(obj.dict)) pages.push(num);
    }
    pages.sort((a, b) => a - b);
  }
  return pages;
}

export function pageBox(pdf, pageRef) {
  const page = getObject(pdf, pageRef);
  let box = arrayNumbers(page?.dict, "MediaBox");
  if (!box) {
    const parentRef = refNumber(page?.dict ?? "", "Parent");
    const parent = getObject(pdf, parentRef);
    box = arrayNumbers(parent?.dict, "MediaBox");
  }
  if (!box || box.length !== 4) return null;
  return {
    width: Math.abs(box[2] - box[0]),
    height: Math.abs(box[3] - box[1]),
  };
}

function parseCMap(cmapText) {
  const map = new Map();
  let byteLength = 1;
  const codespace = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(
    cmapText,
  );
  if (codespace) {
    const first = /<([0-9A-Fa-f]+)>/.exec(codespace[1]);
    if (first) byteLength = Math.max(1, Math.floor(first[1].length / 2));
  }
  const toUnicode = (hex) => {
    if (hex.length <= 4) return String.fromCharCode(parseInt(hex, 16));
    const bytes = Buffer.from(hex, "hex");
    return utf16be(bytes);
  };
  for (const block of cmapText.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const pair of block[1].matchAll(
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g,
    )) {
      map.set(parseInt(pair[1], 16), toUnicode(pair[2]));
    }
  }
  for (const block of cmapText.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    const entries = block[1].matchAll(
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([^\]]*)\])/g,
    );
    for (const entry of entries) {
      const lo = parseInt(entry[1], 16);
      const hi = parseInt(entry[2], 16);
      if (entry[3]) {
        const base = entry[3];
        const last = parseInt(base.slice(-4), 16);
        for (let code = lo; code <= hi; code += 1) {
          const next = (last + (code - lo)) & 0xffff;
          map.set(
            code,
            toUnicode(base.slice(0, -4) + next.toString(16).padStart(4, "0")),
          );
        }
      } else {
        const items = [...entry[4].matchAll(/<([0-9A-Fa-f]+)>/g)].map(
          (m) => m[1],
        );
        for (let code = lo; code <= hi && code - lo < items.length; code += 1) {
          map.set(code, toUnicode(items[code - lo]));
        }
      }
    }
  }
  return { map, byteLength };
}

function resolveToUnicodeRef(pdf, fontNum) {
  const font = getObject(pdf, fontNum);
  if (!font) return null;
  let ref = refNumber(font.dict, "ToUnicode");
  if (ref == null) {
    const descendants = dictRefArray(font.dict, "DescendantFonts");
    for (const descendant of descendants) {
      const obj = getObject(pdf, descendant);
      if (obj) {
        ref = refNumber(obj.dict, "ToUnicode");
        if (ref != null) break;
      }
    }
  }
  return ref;
}

function pageFonts(pdf, pageRef) {
  const page = getObject(pdf, pageRef);
  if (!page) return new Map();
  let resourcesDict = inlineDict(page.dict, "Resources");
  if (!resourcesDict) {
    const resRef = refNumber(page.dict, "Resources");
    resourcesDict = getObject(pdf, resRef)?.dict ?? "";
  }
  const fontDict = inlineDict(resourcesDict, "Font") ?? "";
  const fonts = new Map();
  for (const m of fontDict.matchAll(/\/([^\s/]+)\s+(\d+)\s+0\s+R/g)) {
    const fontNum = Number(m[2]);
    const cmapRef = resolveToUnicodeRef(pdf, fontNum);
    const cmapObj = getObject(pdf, cmapRef);
    if (!cmapObj) continue;
    const cmapText = decodeStream(cmapObj);
    if (cmapText) fonts.set(m[1], parseCMap(cmapText));
  }
  return fonts;
}

function pageContent(pdf, pageRef) {
  const page = getObject(pdf, pageRef);
  if (!page) return "";
  let contents = "";
  const single = refNumber(page.dict, "Contents");
  if (single != null) {
    const stream = decodeStream(getObject(pdf, single));
    if (stream) contents += stream;
  }
  const refs = dictRefArray(page.dict, "Contents");
  for (const ref of refs) {
    const stream = decodeStream(getObject(pdf, ref));
    if (stream) contents += `\n${stream}`;
  }
  return contents;
}

function decodeTextToken(token, cmap) {
  if (!cmap) return "";
  if (token.startsWith("<")) {
    const hex = token.slice(1, -1).replace(/\s+/g, "");
    let out = "";
    const step = cmap.byteLength * 2;
    for (let i = 0; i + step <= hex.length; i += step) {
      const code = parseInt(hex.slice(i, i + step), 16);
      out += cmap.map.get(code) ?? "";
    }
    return out;
  }
  if (token.startsWith("(")) {
    const inner = unescapeLiteral(token.slice(1, -1));
    let out = "";
    for (const ch of inner) {
      out += cmap.map.get(ch.charCodeAt(0)) ?? ch;
    }
    return out;
  }
  return "";
}

const TOKEN_RE =
  /\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]*>|\/(?:[^\s/\[\]()<>{}]+)|-?\d*\.?\d+|[A-Za-z'"*]+|\[|\]/g;

export function extractPageText(pdf, pageRef) {
  const fonts = pageFonts(pdf, pageRef);
  const content = pageContent(pdf, pageRef);
  let currentFont = null;
  const stack = [];
  const parts = [];
  let inArray = false;
  let arrayStrings = [];
  TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = TOKEN_RE.exec(content))) {
    const token = m[0];
    if (token === "[") {
      inArray = true;
      arrayStrings = [];
      continue;
    }
    if (token === "]") {
      inArray = false;
      stack.push(["array", arrayStrings]);
      continue;
    }
    if (token.startsWith("/")) {
      stack.push(["name", token.slice(1)]);
      continue;
    }
    if (token.startsWith("<") && !token.startsWith("<<")) {
      const decoded = decodeTextToken(token, fonts.get(currentFont));
      if (inArray) arrayStrings.push(decoded);
      else stack.push(["string", decoded]);
      continue;
    }
    if (token.startsWith("(")) {
      const decoded = decodeTextToken(token, fonts.get(currentFont));
      if (inArray) arrayStrings.push(decoded);
      else stack.push(["string", decoded]);
      continue;
    }
    if (/^-?\d*\.?\d+$/.test(token)) {
      stack.push(["number", Number(token)]);
      continue;
    }
    if (token === "Tf") {
      const name = stack[stack.length - 2];
      if (name && name[0] === "name") currentFont = name[1];
      stack.length = 0;
      continue;
    }
    if (token === "Tj" || token === "'" || token === '"') {
      const last = stack[stack.length - 1];
      if (last && last[0] === "string") {
        if (token !== "Tj") parts.push("\n");
        parts.push(last[1]);
      }
      stack.length = 0;
      continue;
    }
    if (token === "TJ") {
      const last = stack[stack.length - 1];
      if (last && last[0] === "array") parts.push(last[1].join(""));
      stack.length = 0;
      continue;
    }
    if (token === "ET") {
      parts.push("\n");
      stack.length = 0;
      continue;
    }
    if (["BT", "Td", "TD", "Tm", "T*", "Tk", "TJ"].includes(token)) {
      stack.length = 0;
    }
  }
  return parts.join("");
}

function collectImages(pdf) {
  const images = [];
  for (const [num, obj] of pdf.objects) {
    if (/\/Subtype\s*\/Image\b/.test(obj.dict)) {
      const width = Number(/\/Width\s+(\d+)/.exec(obj.dict)?.[1] ?? 0);
      const height = Number(/\/Height\s+(\d+)/.exec(obj.dict)?.[1] ?? 0);
      images.push({ num, width, height });
    }
  }
  return images;
}

export function collectOutline(pdf) {
  const catalog = getObject(pdf, pdf.root);
  if (!catalog) return [];
  const outlinesRef = refNumber(catalog.dict, "Outlines");
  if (outlinesRef == null) return [];
  const pages = getPageRefs(pdf);
  const pageIndex = new Map(pages.map((ref, index) => [ref, index]));
  const entries = [];
  const walk = (ref, depth, guard = 0) => {
    let current = ref;
    let steps = 0;
    while (current != null && steps < 2000) {
      steps += 1;
      const obj = getObject(pdf, current);
      if (!obj) break;
      const title = scanStringValue(obj.dict, "Title") ?? "";
      let page = null;
      const destIdx = obj.dict.search(/\/Dest\s*\[/);
      if (destIdx !== -1) {
        const slice = obj.dict.slice(destIdx);
        const destRef = /\/Dest\s*\[\s*(\d+)\s+0\s+R/.exec(slice);
        if (destRef) page = pageIndex.get(Number(destRef[1])) ?? null;
      }
      if (page == null) {
        const goTo = /\/D\s*\[\s*(\d+)\s+0\s+R/.exec(obj.dict);
        if (goTo) page = pageIndex.get(Number(goTo[1])) ?? null;
      }
      entries.push({ title, page, depth });
      const first = refNumber(obj.dict, "First");
      if (first != null && depth < 8) walk(first, depth + 1, guard + 1);
      current = refNumber(obj.dict, "Next");
    }
  };
  walk(refNumber(getObject(pdf, outlinesRef)?.dict ?? "", "First"), 0);
  return entries;
}

function decodeFonts(pdf) {
  const fonts = [];
  for (const [num, obj] of pdf.objects) {
    if (!/\/Type\s*\/Font\b/.test(obj.dict)) continue;
    let baseFont = /\/BaseFont\s*\/([^\s/]+)/.exec(obj.dict)?.[1] ?? null;
    let descriptorRef = refNumber(obj.dict, "FontDescriptor");
    if (!baseFont) {
      const descendants = dictRefArray(obj.dict, "DescendantFonts");
      for (const descendant of descendants) {
        const desc = getObject(pdf, descendant);
        if (desc) {
          baseFont ??= /\/BaseFont\s*\/([^\s/]+)/.exec(desc.dict)?.[1] ?? null;
          descriptorRef ??= refNumber(desc.dict, "FontDescriptor");
        }
      }
    }
    const descriptor =
      descriptorRef != null ? getObject(pdf, descriptorRef) : null;
    if (!baseFont && descriptor) {
      baseFont = /\/FontName\s*\/([^\s/]+)/.exec(descriptor.dict)?.[1] ?? null;
    }
    const subtype = /\/Subtype\s*\/([^\s/]+)/.exec(obj.dict)?.[1] ?? null;
    const embedded =
      subtype === "Type3" ||
      Boolean(descriptor && /\/FontFile[23]?\b/.test(descriptor.dict));
    fonts.push({ num, baseFont: baseFont ?? "(unnamed)", subtype, embedded });
  }
  return fonts;
}

function parseInfoDict(pdf) {
  const infoObj = getObject(pdf, pdf.info);
  if (!infoObj) return {};
  const fields = [
    "Title",
    "Author",
    "Subject",
    "Keywords",
    "Creator",
    "Producer",
    "CreationDate",
    "ModDate",
  ];
  const info = {};
  for (const field of fields) {
    const value = scanStringValue(infoObj.dict, field);
    if (value != null) info[field] = value;
  }
  return info;
}

export function inspectPdf(input) {
  const pdf = parsePdf(input);
  const pages = getPageRefs(pdf);
  const boxes = pages.map((ref) => pageBox(pdf, ref));
  const pageTexts = pages.map((ref) => extractPageText(pdf, ref));
  const catalog = getObject(pdf, pdf.root);
  const lang = scanStringValue(catalog?.dict ?? "", "Lang");
  const outline = collectOutline(pdf);
  const rawFonts = decodeFonts(pdf);
  const fontMap = new Map();
  for (const font of rawFonts) {
    const existing = fontMap.get(font.baseFont);
    if (existing) {
      existing.embedded = existing.embedded || font.embedded;
      if (!existing.subtypes.includes(font.subtype))
        existing.subtypes.push(font.subtype);
    } else {
      fontMap.set(font.baseFont, {
        baseFont: font.baseFont,
        subtype: font.subtype,
        subtypes: [font.subtype],
        embedded: font.embedded,
      });
    }
  }
  const fonts = [...fontMap.values()];
  const images = collectImages(pdf);
  const linkAnnots = [];
  for (const [num, obj] of pdf.objects) {
    if (/\/Subtype\s*\/Link\b/.test(obj.dict)) {
      linkAnnots.push({
        num,
        internal:
          /\/Dest\s*(?:\[|\/[A-Za-z])/.test(obj.dict) ||
          /\/S\s*\/GoTo\b/.test(obj.dict),
        external: /\/S\s*\/URI\b/.test(obj.dict),
      });
    }
  }
  const alt = [
    ...pdf.text.matchAll(/\/Alt\s*(<[^>]*>|\((?:\\.|[^\\()])*\))/g),
  ].map((m) => decodePdfString(m[1]));
  const tagged = /\/StructTreeRoot\b/.test(pdf.text);
  const metadata = parseInfoDict(pdf);
  const idMatch = /\/ID\s*\[\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/.exec(
    pdf.trailer?.dict ?? "",
  );
  return {
    pdf,
    pageCount: pages.length,
    pages: boxes.map((box, index) => ({
      index: index + 1,
      width: box?.width ?? 0,
      height: box?.height ?? 0,
      text: pageTexts[index],
    })),
    outline,
    metadata,
    fonts,
    images,
    linkAnnots,
    alt,
    tagged,
    lang,
    id: idMatch ? [idMatch[1], idMatch[2]] : null,
  };
}

/** Text with all whitespace removed, or null-separated helpers for matching. */
export function squash(text) {
  return (text ?? "").replace(/\s+/g, "");
}

export function hasNormalized(haystack, needle) {
  return squash(haystack).includes(squash(needle));
}

function pdfHexString(text) {
  const bytes = Buffer.from(`\ufeff${text}`, "utf16le");
  // swap to UTF-16BE
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const tmp = bytes[i];
    bytes[i] = bytes[i + 1];
    bytes[i + 1] = tmp;
  }
  return `<${bytes.toString("hex").toUpperCase()}>`;
}

function normalizePdfLiteralBytes(text, regex) {
  return text.replace(regex, (whole, value) => {
    if (value.length !== FIXED_DATE.length) return whole;
    return whole.replace(value, FIXED_DATE);
  });
}

/**
 * Normalizes timestamps, adds document metadata through a standards-compliant
 * incremental update, and stamps a deterministic /ID derived from the
 * normalized content. Output bytes are stable across rebuilds.
 */
export function finalizePdf(input, metadata = {}) {
  const pdf = parsePdf(input);
  let base = pdf.text;
  base = normalizePdfLiteralBytes(base, /\/CreationDate\s*\((D:[^)]*)\)/g);
  base = normalizePdfLiteralBytes(base, /\/ModDate\s*\((D:[^)]*)\)/g);
  base = base.replace(
    /\/ID\s*\[\s*<[0-9A-Fa-f]+>\s*<[0-9A-Fa-f]+>\s*\]/g,
    "/ID [<00000000000000000000000000000000><00000000000000000000000000000000>]",
  );
  const digest = crypto
    .createHash("sha256")
    .update(base, "latin1")
    .digest("hex");
  const id = digest.slice(0, 32);
  const newObjNum = pdf.maxObject + 1;
  const infoFields = {
    Title: metadata.title ?? "",
    Author: metadata.author ?? "STC HRIS",
    Subject: metadata.subject ?? "",
    Keywords: metadata.keywords ?? "",
    Creator: metadata.creator ?? "STC HRIS Role Manual pipeline",
    Producer: metadata.producer ?? "Playwright Chromium page.pdf",
    CreationDate: FIXED_DATE,
    ModDate: FIXED_DATE,
  };
  const infoDict = Object.entries(infoFields)
    .filter(([, value]) => Boolean(value))
    .map(([key, value]) =>
      ["CreationDate", "ModDate"].includes(key)
        ? `/${key} (${value})`
        : `/${key} ${pdfHexString(value)}`,
    )
    .join("\n");
  const previousXref = /startxref\s+(\d+)/g;
  let lastStartxref = 0;
  let m;
  while ((m = previousXref.exec(base))) lastStartxref = Number(m[1]);
  const prefix = base.endsWith("\n") ? base : `${base}\n`;
  const offset = Buffer.byteLength(prefix, "latin1");
  const objText = `${newObjNum} 0 obj\n<<${infoDict}>>\nendobj\n`;
  const xrefOffset = offset + Buffer.byteLength(objText, "latin1");
  const size = Math.max(
    newObjNum + 1,
    Number(/\/Size\s+(\d+)/.exec(pdf.trailer?.dict ?? "")?.[1] ?? 0),
  );
  const rootRef = pdf.root ?? refNumber(pdf.trailer?.dict ?? "", "Root");
  const update = [
    objText,
    "xref",
    `${newObjNum} 1`,
    `${String(offset).padStart(10, "0")} 00000 n `,
    "trailer",
    `<< /Size ${size} /Root ${rootRef} 0 R /Info ${newObjNum} 0 R /Prev ${lastStartxref} /ID [<${id}><${id}>] >>`,
    "startxref",
    String(xrefOffset),
    "%%EOF",
    "",
  ].join("\n");
  return Buffer.from(prefix + update, "latin1");
}
