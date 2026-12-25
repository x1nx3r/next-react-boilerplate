import { readFileSync } from "node:fs";
import { resolve } from "node:path";
type Messages = Record<string, unknown>;
const locales = ["en", "id"] as const;

type ParserState = { text: string; i: number; duplicates: string[] };
function skipWhitespace(state: ParserState): void {
  while (state.i < state.text.length && /\s/.test(state.text[state.i])) {
    state.i += 1;
  }
}
function parseJsonString(state: ParserState): string {
  state.i += 1;
  let value = "";
  while (state.i < state.text.length) {
    const char = state.text[state.i++];
    if (char === '"') return value;
    if (char === "\\") {
      const escape = state.text[state.i++];
      if (escape === "u") {
        value += String.fromCharCode(
          Number.parseInt(state.text.slice(state.i, state.i + 4), 16),
        );
        state.i += 4;
      } else {
        const escapes: Record<string, string> = {
          '"': '"',
          "\\": "\\",
          "/": "/",
          b: "\b",
          f: "\f",
          n: "\n",
          r: "\r",
          t: "\t",
        };
        value += escapes[escape] ?? escape;
      }
    } else {
      value += char;
    }
  }
  return value;
}
function skipPrimitive(state: ParserState): void {
  while (state.i < state.text.length && !/[\s,\]}]/.test(state.text[state.i])) {
    state.i += 1;
  }
}
function parseJsonValue(state: ParserState, path: string): void {
  skipWhitespace(state);
  const char = state.text[state.i];
  if (char === "{") {
    state.i += 1;
    const seen = new Set<string>();
    skipWhitespace(state);
    if (state.text[state.i] === "}") {
      state.i += 1;
      return;
    }
    while (state.i < state.text.length) {
      skipWhitespace(state);
      if (state.text[state.i] !== '"') return;
      const key = parseJsonString(state);
      const keyPath = path ? `${path}.${key}` : key;
      if (seen.has(key)) state.duplicates.push(keyPath);
      seen.add(key);
      skipWhitespace(state);
      if (state.text[state.i] !== ":") return;
      state.i += 1;
      parseJsonValue(state, keyPath);
      skipWhitespace(state);
      if (state.text[state.i] === ",") {
        state.i += 1;
        continue;
      }
      if (state.text[state.i] === "}") state.i += 1;
      return;
    }
    return;
  }
  if (char === "[") {
    state.i += 1;
    skipWhitespace(state);
    if (state.text[state.i] === "]") {
      state.i += 1;
      return;
    }
    let index = 0;
    while (state.i < state.text.length) {
      parseJsonValue(state, `${path}[${index}]`);
      index += 1;
      skipWhitespace(state);
      if (state.text[state.i] === ",") {
        state.i += 1;
        continue;
      }
      if (state.text[state.i] === "]") state.i += 1;
      return;
    }
    return;
  }
  if (char === '"') {
    parseJsonString(state);
    return;
  }
  skipPrimitive(state);
}
function findDuplicateKeys(raw: string): string[] {
  const state: ParserState = { text: raw, i: 0, duplicates: [] };
  parseJsonValue(state, "");
  return state.duplicates;
}
function readMessages(locale: string): Messages {
  const path = resolve(process.cwd(), "src/messages", `${locale}.json`);
  return JSON.parse(readFileSync(path, "utf8")) as Messages;
}
function flattenKeys(value: Messages, prefix = ""): string[] {
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === "object" && !Array.isArray(child)) {
      return flattenKeys(child as Messages, path);
    }
    return [path];
  });
}
function getValue(messages: Messages, key: string): unknown {
  return key.split(".").reduce<unknown>((current, segment) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[segment];
  }, messages);
}
const catalogues = Object.fromEntries(
  locales.map((locale) => [locale, readMessages(locale)]),
) as Record<(typeof locales)[number], Messages>;
const allKeys = new Set(
  locales.flatMap((locale) => flattenKeys(catalogues[locale])),
);
let failed = false;
for (const locale of locales) {
  const raw = readFileSync(
    resolve(process.cwd(), "src/messages", `${locale}.json`),
    "utf8",
  );
  const duplicates = findDuplicateKeys(raw);
  if (duplicates.length > 0) {
    failed = true;
    console.error(`[${locale}] duplicate keys:`);
    for (const key of duplicates.sort()) console.error(`  - ${key}`);
  }
}
for (const locale of locales) {
  const keys = new Set(flattenKeys(catalogues[locale]));
  const missing = [...allKeys].filter((key) => !keys.has(key));
  if (missing.length > 0) {
    failed = true;
    console.error(`[${locale}] missing keys:`);
    for (const key of missing.sort()) {
      console.error(`  - ${key}`);
    }
  }
  for (const key of keys) {
    const value = getValue(catalogues[locale], key);
    if (typeof value !== "string" || value.trim().length === 0) {
      failed = true;
      console.error(`[${locale}] empty or non-string message: ${key}`);
    }
  }
}
if (failed) {
  process.exitCode = 1;
} else {
  console.log(`i18n OK: ${allKeys.size} keys across ${locales.join(", ")}.`);
}
