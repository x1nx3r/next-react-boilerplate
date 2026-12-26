/**
 * Focused Markdown renderer for the role manuals. Supports the CommonMark
 * subset the manual sources use plus `:::` directives for callouts, figures,
 * captioned tables and glossaries. Deterministic, dependency-free.
 */

const DEFAULT_LABELS = {
  figure: "Figure",
  table: "Table",
  note: "Note",
  tip: "Tip",
  warning: "Warning",
  danger: "Danger",
};

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("'", "&#39;");
}

export function slugify(text) {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "section"
  );
}

export function parseAttrs(source) {
  const attrs = {};
  const idShorthand = /(?:^|\s)#([A-Za-z0-9_-]+)/.exec(source ?? "");
  if (idShorthand) attrs.id = idShorthand[1];
  const re = /([A-Za-z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s}]+))/g;
  let m;
  while ((m = re.exec(source ?? ""))) {
    attrs[m[1]] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return attrs;
}

function matchRegex(input, index, regex) {
  return regex.exec(input.slice(index));
}

function renderInline(input, ctx) {
  if (!input) return "";
  let out = "";
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === "`") {
      const end = input.indexOf("`", i + 1);
      if (end !== -1) {
        out += `<code>${escapeHtml(input.slice(i + 1, end))}</code>`;
        i = end + 1;
        continue;
      }
    }
    if (input.startsWith("![", i)) {
      const m = matchRegex(
        input,
        i,
        /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/,
      );
      if (m) {
        if (!m[1].trim()) ctx.errors.push(`Image is missing alt text: ${m[2]}`);
        const src = ctx.resolveAsset
          ? ctx.resolveAsset(m[2], ctx.chapter)
          : m[2];
        out += `<img src="${escapeAttr(src)}" alt="${escapeAttr(m[1])}">`;
        i += m[0].length;
        continue;
      }
    }
    if (ch === "[") {
      const m = matchRegex(
        input,
        i,
        /^\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/,
      );
      if (m) {
        const href = m[2];
        ctx.links.push({ href, chapter: ctx.chapter });
        out += `<a href="${escapeAttr(href)}"${m[3] ? ` title="${escapeAttr(m[3])}"` : ""}>${renderInline(m[1], ctx)}</a>`;
        i += m[0].length;
        continue;
      }
    }
    if (input.startsWith("**", i)) {
      const end = input.indexOf("**", i + 2);
      if (end !== -1 && end > i + 2) {
        out += `<strong>${renderInline(input.slice(i + 2, end), ctx)}</strong>`;
        i = end + 2;
        continue;
      }
    }
    if (input.startsWith("~~", i)) {
      const end = input.indexOf("~~", i + 2);
      if (end !== -1 && end > i + 2) {
        out += `<del>${renderInline(input.slice(i + 2, end), ctx)}</del>`;
        i = end + 2;
        continue;
      }
    }
    if (ch === "*" && input[i + 1] !== "*") {
      const end = input.indexOf("*", i + 1);
      if (end !== -1 && end > i + 1 && !/\s/.test(input[i + 1])) {
        out += `<em>${renderInline(input.slice(i + 1, end), ctx)}</em>`;
        i = end + 1;
        continue;
      }
    }
    if (ch === "&") {
      const m = matchRegex(input, i, /^&(?:[a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);/);
      if (m) {
        out += m[0];
        i += m[0].length;
        continue;
      }
    }
    out += escapeHtml(ch);
    i += 1;
  }
  return out;
}

function isTableSeparator(line) {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function splitTableRow(line) {
  let row = line.trim();
  if (row.startsWith("|")) row = row.slice(1);
  if (row.endsWith("|")) row = row.slice(0, -1);
  return row
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replaceAll("\\|", "|"));
}

function parseTable(lines, start) {
  const header = splitTableRow(lines[start]);
  let i = start + 1;
  if (i < lines.length && isTableSeparator(lines[i])) i += 1;
  const rows = [];
  while (i < lines.length && lines[i].includes("|") && lines[i].trim() !== "") {
    rows.push(splitTableRow(lines[i]));
    i += 1;
  }
  return { header, rows, next: i };
}

function renderTable(header, rows, ctx, { caption, id } = {}) {
  ctx.state.table += 1;
  const number = ctx.state.table;
  const tableId = id || `table-${number}`;
  ctx.ids.add(tableId);
  ctx.anchors.add(tableId);
  ctx.tables.push({ id: tableId, number, caption: caption ?? "" });
  const label = caption
    ? `<span class="table__label">${escapeHtml(ctx.labels.table)} ${number}</span> — ${renderInline(caption, ctx)}`
    : `<span class="table__label">${escapeHtml(ctx.labels.table)} ${number}</span>`;
  const head = header
    .map((cell) => `<th scope="col">${renderInline(cell, ctx)}</th>`)
    .join("");
  const body = rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell) => `<td>${renderInline(cell, ctx)}</td>`)
          .join("")}</tr>`,
    )
    .join("");
  return `<figure class="table-figure" id="${escapeAttr(tableId)}"><figcaption class="table__caption">${label}</figcaption><div class="table__scroll"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div></figure>`;
}

function renderFigure(attrs, ctx) {
  if (!attrs.src)
    throw new Error(`figure directive requires src (${ctx.chapter})`);
  if (!attrs.alt || !attrs.alt.trim()) {
    throw new Error(
      `Figure "${attrs.src}" is missing required alt text (${ctx.chapter})`,
    );
  }
  ctx.state.figure += 1;
  const number = ctx.state.figure;
  const id = attrs.id || `figure-${number}`;
  ctx.ids.add(id);
  ctx.anchors.add(id);
  const src = ctx.resolveAsset
    ? ctx.resolveAsset(attrs.src, ctx.chapter)
    : attrs.src;
  ctx.figures.push({
    id,
    number,
    alt: attrs.alt,
    src: attrs.src,
    caption: attrs.caption ?? "",
  });
  const width = attrs.width ? ` style="width:${escapeAttr(attrs.width)}"` : "";
  const caption = attrs.caption
    ? `<span class="figure__label">${escapeHtml(ctx.labels.figure)} ${number}</span> — ${renderInline(attrs.caption, ctx)}`
    : `<span class="figure__label">${escapeHtml(ctx.labels.figure)} ${number}</span>`;
  return `<figure class="figure" id="${escapeAttr(id)}"><img src="${escapeAttr(src)}" alt="${escapeAttr(attrs.alt)}"${width}><figcaption>${caption}</figcaption></figure>`;
}

function renderGlossary(lines, ctx) {
  const items = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const idx = trimmed.indexOf("::");
    if (idx === -1) {
      throw new Error(
        `Glossary entry must use "Term :: Definition": ${trimmed}`,
      );
    }
    items.push({
      term: trimmed.slice(0, idx).trim(),
      definition: trimmed.slice(idx + 2).trim(),
    });
  }
  ctx.glossary.push(...items);
  const body = items
    .map(
      (item) =>
        `<div class="glossary__entry"><dt>${renderInline(item.term, ctx)}</dt><dd>${renderInline(item.definition, ctx)}</dd></div>`,
    )
    .join("");
  return `<dl class="glossary">${body}</dl>`;
}

function parseDirective(lines, start) {
  const header = lines[start];
  const m = /^:::\s*([a-zA-Z0-9_-]+)\s*(?:\{(.*)\})?\s*$/.exec(header);
  if (!m) return null;
  const name = m[1];
  const attrs = parseAttrs(m[2] ?? "");
  const body = [];
  let i = start + 1;
  while (i < lines.length) {
    if (/^:::\s*$/.test(lines[i])) break;
    body.push(lines[i]);
    i += 1;
  }
  return { name, attrs, body, next: i + 1 };
}

function isBlockStart(line, nextLine) {
  return (
    /^#{1,4}\s/.test(line) ||
    /^:::\s/.test(line) ||
    /^```/.test(line) ||
    /^>\s?/.test(line) ||
    /^\s*[-*+]\s+/.test(line) ||
    /^\s*\d+[.)]\s+/.test(line) ||
    /^(?:---|\*\*\*|___)\s*$/.test(line) ||
    (line.includes("|") && nextLine && isTableSeparator(nextLine))
  );
}

export function renderMarkdown(source, options = {}) {
  const ctx = {
    labels: { ...DEFAULT_LABELS, ...(options.labels ?? {}) },
    state: options.state ?? { figure: 0, table: 0 },
    resolveAsset: options.resolveAsset,
    chapter: options.chapter ?? "(inline)",
    errors: options.errors ?? [],
    links: options.links ?? [],
    headings: [],
    figures: [],
    tables: [],
    glossary: [],
    anchors: new Set(),
    ids: options.ids ?? new Set(),
  };
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const html = renderBlocks(lines, ctx);
  return {
    html,
    headings: ctx.headings,
    figures: ctx.figures,
    tables: ctx.tables,
    glossary: ctx.glossary,
    links: ctx.links,
    errors: ctx.errors,
    anchors: ctx.anchors,
    state: ctx.state,
  };
}

function uniqueId(base, ctx) {
  let id = base;
  let suffix = 2;
  while (ctx.ids.has(id)) {
    id = `${base}-${suffix}`;
    suffix += 1;
  }
  ctx.ids.add(id);
  ctx.anchors.add(id);
  return id;
}

function renderBlocks(lines, ctx) {
  let out = "";
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
      i += 1;
      continue;
    }
    if (/^```/.test(line)) {
      const lang = line.slice(3).trim();
      const code = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i])) {
        code.push(lines[i]);
        i += 1;
      }
      i += 1;
      out += `<pre class="code"${lang ? ` data-lang="${escapeAttr(lang)}"` : ""}><code>${escapeHtml(code.join("\n"))}</code></pre>`;
      continue;
    }
    const heading = /^(#{1,4})\s+(.+?)\s*$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      let text = heading[2];
      let explicitId = null;
      const idMatch = /\s*\{#([A-Za-z0-9_-]+)\}\s*$/.exec(text);
      if (idMatch) {
        explicitId = idMatch[1];
        text = text.slice(0, idMatch.index).trim();
      }
      const id = explicitId ?? slugify(text);
      const finalId = explicitId
        ? (ctx.ids.add(id), ctx.anchors.add(id), id)
        : uniqueId(id, ctx);
      if (level === 1 || level === 2) {
        ctx.headings.push({ level, id: finalId, title: text });
      }
      out += `<h${level} id="${escapeAttr(finalId)}" data-level="${level}">${renderInline(text, ctx)}</h${level}>\n`;
      i += 1;
      continue;
    }
    if (/^:::\s/.test(line)) {
      const directive = parseDirective(lines, i);
      if (directive) {
        out += renderDirective(directive, ctx);
        i = directive.next;
        continue;
      }
    }
    if (/^:::\s*$/.test(line.trim())) {
      i += 1;
      continue;
    }
    if (/^(?:---|\*\*\*|___)\s*$/.test(line)) {
      out += "<hr>\n";
      i += 1;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quote = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quote.push(lines[i].replace(/^>\s?/, ""));
        i += 1;
      }
      out += `<blockquote>${renderBlocks(quote, ctx)}</blockquote>\n`;
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const result = renderList(lines, i, ctx);
      out += result.html;
      i = result.next;
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const result = renderList(lines, i, ctx);
      out += result.html;
      i = result.next;
      continue;
    }
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const table = parseTable(lines, i);
      out += renderTable(table.header, table.rows, ctx);
      i = table.next;
      continue;
    }
    const standalone = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/.exec(
      line.trim(),
    );
    if (standalone) {
      if (!standalone[1].trim()) {
        ctx.errors.push(
          `Image "${standalone[2]}" is missing alt text (${ctx.chapter})`,
        );
      }
      ctx.state.figure += 1;
      const number = ctx.state.figure;
      const id = `figure-${number}`;
      ctx.ids.add(id);
      ctx.anchors.add(id);
      const src = ctx.resolveAsset
        ? ctx.resolveAsset(standalone[2], ctx.chapter)
        : standalone[2];
      ctx.figures.push({
        id,
        number,
        alt: standalone[1],
        src: standalone[2],
        caption: standalone[3] ?? "",
      });
      out += `<figure class="figure" id="${id}"><img src="${escapeAttr(src)}" alt="${escapeAttr(standalone[1])}"><figcaption><span class="figure__label">${escapeHtml(ctx.labels.figure)} ${number}</span>${standalone[3] ? ` — ${renderInline(standalone[3], ctx)}` : ""}</figcaption></figure>\n`;
      i += 1;
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() !== "") {
      if (para.length > 0 && isBlockStart(lines[i], lines[i + 1])) break;
      para.push(lines[i]);
      i += 1;
    }
    out += `<p>${renderInline(para.join("\n").trim(), ctx)}</p>\n`;
  }
  return out;
}

function renderList(lines, start, ctx) {
  const markerRe = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  const first = markerRe.exec(lines[start]);
  const ordered = /\d/.test(first[2]);
  const baseIndent = first[1].length;
  let i = start;
  const items = [];
  while (i < lines.length) {
    const m = markerRe.exec(lines[i]);
    if (!m || m[1].length !== baseIndent || /\d/.test(m[2]) !== ordered) {
      break;
    }
    let text = m[3];
    i += 1;
    let nestedHtml = "";
    while (i < lines.length) {
      const line = lines[i];
      if (line.trim() === "") {
        const nextMarker = markerRe.exec(lines[i + 1] ?? "");
        if (
          nextMarker &&
          nextMarker[1].length === baseIndent &&
          /\d/.test(nextMarker[2]) === ordered
        ) {
          i += 1;
          break;
        }
        if (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) {
          i += 1;
          continue;
        }
        break;
      }
      const nestedMarker = markerRe.exec(line);
      if (nestedMarker && nestedMarker[1].length > baseIndent) {
        const nestedResult = renderList(lines, i, ctx);
        nestedHtml += nestedResult.html;
        i = nestedResult.next;
        continue;
      }
      if (nestedMarker && nestedMarker[1].length === baseIndent) break;
      if (/^\s+/.test(line)) {
        text += ` ${line.trim()}`;
        i += 1;
        continue;
      }
      break;
    }
    items.push(`<li>${renderInline(text, ctx)}${nestedHtml}</li>`);
    if (i < lines.length && lines[i].trim() === "") {
      const nextMarker = markerRe.exec(lines[i + 1] ?? "");
      if (
        nextMarker &&
        nextMarker[1].length === baseIndent &&
        /\d/.test(nextMarker[2]) === ordered
      ) {
        i += 1;
      } else {
        break;
      }
    }
  }
  const tag = ordered ? "ol" : "ul";
  return { html: `<${tag}>${items.join("")}</${tag}>\n`, next: i };
}

function renderDirective(directive, ctx) {
  const { name, attrs, body } = directive;
  if (name === "callout") {
    const type = ["note", "tip", "warning", "danger"].includes(attrs.type)
      ? attrs.type
      : "note";
    const title = attrs.title || ctx.labels[type] || ctx.labels.note;
    return `<aside class="callout callout--${type}" role="note"><p class="callout__title">${renderInline(title, ctx)}</p>${renderBlocks(body, ctx)}</aside>\n`;
  }
  if (name === "figure") {
    return `${renderFigure(attrs, ctx)}\n`;
  }
  if (name === "table") {
    const tableStart = body.findIndex(
      (line, index) =>
        line.includes("|") && isTableSeparator(body[index + 1] ?? ""),
    );
    if (tableStart === -1) {
      throw new Error(`table directive has no GFM table (${ctx.chapter})`);
    }
    const table = parseTable(body, tableStart);
    return `${renderTable(table.header, table.rows, ctx, { caption: attrs.caption, id: attrs.id })}\n`;
  }
  if (name === "glossary") {
    return `${renderGlossary(body, ctx)}\n`;
  }
  throw new Error(`Unknown directive "${name}" (${ctx.chapter})`);
}
