import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import { inflateSync } from "node:zlib";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, "..");
function load(file) {
  const mod = { exports: {} };
  const code = ts.transpileModule(readFileSync(resolve(root, file), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { module: mod, exports: mod.exports, require, Buffer, Uint8Array, Math, String, Number, Object, Array, Date }, { filename: file });
  return mod.exports;
}
const { renderPdfReport, formatPdfCell } = load("src/lib/pdf-report.ts");

test("report PDF is a well-formed file whose cross-reference offsets point at each object", () => {
  const rows = Array.from({ length: 120 }, (_, i) => [`Student ${i + 1} — Form 2`, "Bank transfer", 150.5 + i, null]);
  const bytes = Buffer.from(renderPdfReport({ organisation: "Fictional Centre", title: "Profit & loss · 2026", subtitle: "2026 · Whole centre", generated: "Generated today",
    metrics: [{ label: "Fees issued", value: "RM 1,000.00" }], tables: [{ title: "Payments", columns: ["Student", "Method", "Amount (RM)", "Note"], rows }], notes: ["Fees issued − teacher pay − other expenses → net. 王小明"] }));
  const text = bytes.toString("latin1");
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.ok(text.trimEnd().endsWith("%%EOF"));
  const start = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.ok(text.slice(start).startsWith("xref"));
  const offsets = [...text.slice(start).matchAll(/(\d{10}) 00000 n/g)].map(m => Number(m[1]));
  offsets.forEach((o, i) => assert.ok(text.slice(o).startsWith(`${i + 1} 0 obj`), `object ${i + 1}`));
  const pages = Number(text.match(/\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/)[1]);
  assert.ok(pages >= 3, "120 rows run over several pages");
  // Page streams decompress, carry the repeated header and page numbers, and swap unsupported characters.
  const streams = [...text.matchAll(/FlateDecode >>\nstream\n/g)].map(m => { const from = m.index + m[0].length, to = text.indexOf("\nendstream", from); return inflateSync(bytes.subarray(from, to)).toString("latin1"); });
  assert.equal(streams.length, pages);
  assert.ok(streams[1].includes("(Payments \\(continued\\)) Tj"));
  assert.ok(streams.at(-1).includes(`(Page ${pages} of ${pages}) Tj`));
  assert.ok(streams.join("").includes("teacher pay - other expenses -> net. ???"));
  assert.ok(streams[0].includes("\x97 Form 2"), "em dash uses its Windows-1252 byte");
});

test("PDF cells format money like the report screen", () => {
  assert.equal(formatPdfCell(1234.5, "Amount (RM)"), "1,234.50");
  assert.equal(formatPdfCell(null, "Amount (RM)"), "N/A");
  assert.equal(formatPdfCell(12, "Students"), "12");
});
