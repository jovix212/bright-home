/**
 * Minimal PDF writer for report downloads: landscape A4, the built-in
 * Helvetica fonts, wrapped table cells, header rows repeated on each page and
 * page numbers. No dependency beyond Node's zlib, so it never needs upgrading.
 * Text outside the Windows-1252 character set (for example Chinese names)
 * prints as "?"; the Excel export keeps every character.
 */
import { deflateSync } from "node:zlib";

export type PdfCell = string | number | null;
export type PdfTable = { title: string; columns: string[]; rows: PdfCell[][] };
export type PdfReport = {
  organisation: string; title: string; subtitle: string; generated: string;
  metrics?: { label: string; value: string }[];
  tables: PdfTable[];
  notes?: string[];
};

const PAGE_W = 842, PAGE_H = 595, MARGIN = 40, CONTENT_W = PAGE_W - MARGIN * 2, BOTTOM = MARGIN + 24;

// Advance widths (1/1000 em) for ASCII 32–126, from the standard Helvetica AFM files.
const REGULAR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
// Windows-1252 bytes 0x80–0x9F for the punctuation the app uses.
const WIN: Record<string, number> = { "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99 };
const SWAP: Record<string, string> = { "→": "->", "←": "<-", "↑": "+", "↓": "-", "−": "-", "≥": ">=", "≤": "<=", " ": " ", "\t": " " };
const SPECIAL_W: Record<number, number> = { 0x85: 1000, 0x91: 222, 0x92: 222, 0x93: 333, 0x94: 333, 0x95: 350, 0x96: 556, 0x97: 1000, 0xb7: 278 };

/** Text as single-byte Windows-1252 characters. */
function encode(text: string) {
  let out = "";
  for (const ch of text.normalize("NFC")) {
    if (SWAP[ch] !== undefined) { out += SWAP[ch]; continue; }
    const code = ch.codePointAt(0)!;
    if ((code >= 32 && code <= 126) || (code >= 0xa0 && code <= 0xff)) out += ch;
    else if (WIN[ch]) out += String.fromCharCode(WIN[ch]);
    else if (code >= 32) out += "?";
  }
  return out;
}
function width(encoded: string, bold: boolean, size: number) {
  const table = bold ? BOLD : REGULAR;
  let w = 0;
  for (let i = 0; i < encoded.length; i++) {
    const c = encoded.charCodeAt(i);
    w += c >= 32 && c <= 126 ? table[c - 32] : SPECIAL_W[c] ?? 556;
  }
  return w * size / 1000;
}
/** Word-wrap encoded text to a width; long words are split. */
function wrap(encoded: string, max: number, bold: boolean, size: number) {
  const lines: string[] = [];
  for (const para of encoded.split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (width(next, bold, size) <= max) { line = next; continue; }
      if (line) lines.push(line);
      let rest = word;
      while (width(rest, bold, size) > max && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && width(rest.slice(0, cut), bold, size) > max) cut--;
        lines.push(rest.slice(0, cut)); rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}
const esc = (s: string) => s.replace(/[\\()]/g, m => `\\${m}`);
const num = (n: number) => (Math.round(n * 100) / 100).toString();

export function formatPdfCell(value: PdfCell, column: string) {
  if (value === null) return "N/A";
  if (typeof value === "number") return /RM|%/.test(column) ? value.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : value.toLocaleString("en-MY");
  return value;
}

class Pages {
  pages: string[][] = [];
  y = 0;
  constructor() { this.add(); }
  get ops() { return this.pages[this.pages.length - 1]; }
  add() { this.pages.push([]); this.y = PAGE_H - MARGIN; }
  ensure(height: number) { if (this.y - height < BOTTOM) { this.add(); return true; } return false; }
  text(x: number, y: number, encoded: string, size: number, bold = false, grey = 0.12) {
    this.ops.push(`${num(grey)} g BT /${bold ? "F2" : "F1"} ${size} Tf ${num(x)} ${num(y)} Td (${esc(encoded)}) Tj ET`);
  }
  fill(x: number, y: number, w: number, h: number, grey: number) { this.ops.push(`${num(grey)} g ${num(x)} ${num(y)} ${num(w)} ${num(h)} re f`); }
  line(x1: number, y: number, x2: number, grey = 0.85, weight = 0.5) { this.ops.push(`${num(grey)} G ${weight} w ${num(x1)} ${num(y)} m ${num(x2)} ${num(y)} l S`); }
  /** A paragraph of wrapped text at the current position. */
  paragraph(text: string, size: number, opts: { bold?: boolean; grey?: number; gap?: number } = {}) {
    const lines = wrap(encode(text), CONTENT_W, Boolean(opts.bold), size), lead = size * 1.35;
    for (const l of lines) { this.ensure(lead); this.y -= lead; this.text(MARGIN, this.y + size * 0.25, l, size, opts.bold, opts.grey); }
    this.y -= opts.gap ?? 0;
  }
}

function drawMetrics(p: Pages, metrics: { label: string; value: string }[]) {
  const perRow = Math.min(4, metrics.length), gap = 10, w = (CONTENT_W - gap * (perRow - 1)) / perRow, h = 52;
  for (let i = 0; i < metrics.length; i += perRow) {
    p.ensure(h + gap);
    const top = p.y;
    metrics.slice(i, i + perRow).forEach((m, j) => {
      const x = MARGIN + j * (w + gap);
      p.fill(x, top - h, w, h, 0.965);
      const label = wrap(encode(m.label), w - 16, false, 7.5).slice(0, 2);
      label.forEach((l, k) => p.text(x + 8, top - 13 - k * 9, l, 7.5, false, 0.42));
      p.text(x + 8, top - h + 10, encode(m.value), 14, true);
    });
    p.y = top - h - gap;
  }
  p.y -= 6;
}

function drawTable(p: Pages, table: PdfTable) {
  const size = table.columns.length > 10 ? 6.5 : table.columns.length > 7 ? 7.5 : 8, lead = size * 1.3, pad = 4;
  const head = table.columns.map(c => encode(c));
  const body = table.rows.map(row => table.columns.map((c, j) => encode(formatPdfCell(row[j] ?? null, c))));
  const numeric = table.columns.map((_, j) => table.rows.some(r => typeof r[j] === "number") && table.rows.every(r => r[j] === null || typeof r[j] === "number" || r[j] === "" || r[0] === "Total"));
  // Natural widths, then shrink the widest columns until the table fits the page.
  const longestWord = (h: string) => Math.max(...h.split(" ").map(w => width(w, true, size)));
  const natural = head.map((h, j) => Math.min(240, Math.max(longestWord(h), width(h, true, size) * 0.6, ...body.map(r => width(r[j], false, size))) + pad * 2));
  const widths = [...natural];
  const minW = Math.max(28, Math.min(60, CONTENT_W / table.columns.length));
  let total = widths.reduce((s, w) => s + w, 0);
  while (total > CONTENT_W + 0.5) {
    const widest = widths.indexOf(Math.max(...widths));
    const second = Math.max(minW, ...widths.filter((_, i) => i !== widest));
    const next = Math.max(minW, widths[widest] - (total - CONTENT_W), second);
    if (next >= widths[widest]) { const scale = CONTENT_W / total; widths.forEach((w, i) => { widths[i] = w * scale; }); break; }
    widths[widest] = next; total = widths.reduce((s, w) => s + w, 0);
  }
  // Fill the page width so every table lines up with the summary boxes above it.
  if (total < CONTENT_W) widths.forEach((w, i) => { widths[i] = w * CONTENT_W / total; });
  const xs = widths.map((_, i) => MARGIN + widths.slice(0, i).reduce((s, w) => s + w, 0));
  const right = MARGIN + widths.reduce((s, w) => s + w, 0);
  const cells = (row: string[], bold: boolean) => row.map((v, j) => wrap(v, widths[j] - pad * 2, bold, size));

  const titleBlock = (continued: boolean) => {
    p.y -= 14;
    p.text(MARGIN, p.y, encode(`${table.title}${continued ? " (continued)" : ""}`), 10.5, true);
    if (!continued) { const count = encode(`${table.rows.length} ${table.rows.length === 1 ? "row" : "rows"}`); p.text(right - width(count, false, 7.5), p.y, count, 7.5, false, 0.42); }
    p.y -= 8;
  };
  const header = () => {
    const lines = cells(head, true), h = Math.max(...lines.map(l => l.length)) * lead + pad * 2;
    p.fill(MARGIN, p.y - h, right - MARGIN, h, 0.94);
    lines.forEach((ls, j) => ls.forEach((l, k) => {
      const x = numeric[j] ? xs[j] + widths[j] - pad - width(l, true, size) : xs[j] + pad;
      p.text(x, p.y - pad - (k + 1) * lead + size * 0.3, l, size, true, 0.25);
    }));
    p.y -= h;
  };
  // Keep a title and header with at least three rows instead of stranding them at a page foot.
  p.ensure(22 + (lead * 2 + pad * 2) + 3 * (lead + pad * 2));
  titleBlock(false); header();
  if (!body.length) { p.y -= lead + pad; p.text(MARGIN + pad, p.y, encode("No records match this period and scope."), size, false, 0.42); p.y -= pad * 2; return; }
  body.forEach((row, i) => {
    const lines = cells(row, row[0] === "Total"), h = Math.max(...lines.map(l => l.length)) * lead + pad * 2;
    if (p.ensure(h)) { titleBlock(true); header(); }
    lines.forEach((ls, j) => ls.forEach((l, k) => {
      const bold = table.rows[i][0] === "Total";
      const x = numeric[j] ? xs[j] + widths[j] - pad - width(l, bold, size) : xs[j] + pad;
      p.text(x, p.y - pad - (k + 1) * lead + size * 0.3, l, size, bold, table.rows[i][j] === null ? 0.55 : 0.12);
    }));
    p.y -= h;
    p.line(MARGIN, p.y, right);
  });
  p.y -= 10;
}

/** Builds the PDF file bytes. */
export function renderPdfReport(report: PdfReport): Uint8Array {
  const p = new Pages();
  p.text(MARGIN, p.y - 10, encode(report.organisation), 9, false, 0.42);
  p.y -= 32;
  p.text(MARGIN, p.y, encode(report.title), 18, true);
  p.y -= 18;
  p.text(MARGIN, p.y, encode(report.subtitle), 9.5, false, 0.3);
  p.y -= 13;
  p.text(MARGIN, p.y, encode(report.generated), 8, false, 0.42);
  p.y -= 18;
  if (report.metrics?.length) drawMetrics(p, report.metrics);
  report.tables.forEach(t => drawTable(p, t));
  if (report.notes?.length) {
    p.ensure(30); p.y -= 6; p.paragraph("Notes", 9, { bold: true, gap: 2 });
    report.notes.forEach(n => p.paragraph(n, 7.5, { grey: 0.38, gap: 3 }));
  }

  // Footer on every page, then assemble the file.
  const footer = encode(`${report.organisation} · ${report.title}`);
  p.pages.forEach((ops, i) => {
    const label = encode(`Page ${i + 1} of ${p.pages.length}`);
    ops.push(`0.5 g BT /F1 7 Tf ${MARGIN} ${MARGIN - 6} Td (${esc(footer)}) Tj ET`);
    ops.push(`0.5 g BT /F1 7 Tf ${num(PAGE_W - MARGIN - width(label, false, 7))} ${MARGIN - 6} Td (${esc(label)}) Tj ET`);
  });

  const objects: (string | Buffer)[] = [];
  const add = (body: string | Buffer) => { objects.push(body); return objects.length; };
  const catalog = add(""), pagesId = add("");
  const regular = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const bold = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const info = add(`<< /Title (${esc(encode(report.title))}) /Producer (Tuition centre system) >>`);
  const kids = p.pages.map(ops => {
    const data = deflateSync(Buffer.from(ops.join("\n"), "latin1"));
    const stream = Buffer.concat([Buffer.from(`<< /Length ${data.length} /Filter /FlateDecode >>\nstream\n`, "latin1"), data, Buffer.from("\nendstream", "latin1")]);
    const content = add(stream);
    return add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${regular} 0 R /F2 ${bold} 0 R >> >> /Contents ${content} 0 R >>`);
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map(k => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  let offset = chunks[0].length;
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(offset);
    const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, "latin1"), typeof body === "string" ? Buffer.from(body, "latin1") : body, Buffer.from("\nendobj\n", "latin1")]);
    chunks.push(chunk); offset += chunk.length;
  });
  const xref = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`, ...offsets.map(o => `${String(o).padStart(10, "0")} 00000 n \n`)].join("");
  chunks.push(Buffer.from(`${xref}trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${offset}\n%%EOF\n`, "latin1"));
  return new Uint8Array(Buffer.concat(chunks));
}
