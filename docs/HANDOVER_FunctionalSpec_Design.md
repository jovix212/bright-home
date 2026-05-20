# Handover — Bright Home Functional Specification (Design Pass)

**For:** a Claude design session (canvas-design / document design)
**From:** build session, 3R Strategy Lab
**Date:** 2026-05-16
**Goal:** Redesign the *visual presentation* of an existing Word functional-spec document. Content is final and must be preserved verbatim — this is a spec of record. Only the design/layout/branding system should change.

---

## 1. What this document is

A functional specification for the **Bright Home** daycare operations platform, produced by **3R Strategy Lab** as a client deliverable. It will be extended/edited later by a non-technical team member (Viola), so it must stay an editable `.docx` with real Word styles — **not** a flattened image or PDF-as-Word.

- **Audience:** the client (daycare owner) + the 3R project team.
- **Branding decision (locked):** 3R-led, Bright Home as the subject. 3R logo is the primary mark; Bright Home appears as the documented product.
- **Format constraints (locked):** US Letter, 1-inch margins, Arial-or-better, Word Heading 1/2/3 styles so the Navigation pane and a clickable Table of Contents work.

## 2. Current state & why it's being handed over

The current build is at:

- **Output:** `bright-home/docs/BrightHome_Functional_Spec.docx`
- **Generator:** `/tmp/bh-spec/build.js` (docx-js; `npm i docx` already done in `/tmp/bh-spec`)
- **Render check used:** macOS `qlmanage` (QuickLook) — renders the cover/opening only. No LibreOffice on this machine and only Python 3.9 (the docx skill's `validate.py` needs 3.10+), so full-document visual proof was not possible.

**The design is considered weak and needs a redesign.** Observed problems:

- Cover is sparse and generic — large empty gaps, weak hierarchy, the 3R logo asset has heavy internal padding so it renders small and floaty; the two stacked logos (3R then Bright Home) feel unbalanced.
- No real visual system: plain Arial throughout, plain tables, no cover band/graphic, only a thin teal rule under H1s.
- Two small empty squares render above the Table of Contents in QuickLook — these are a page-break/section-break artifact, **not** content in the file (ignorable, but verify after any section restructure).

> The client has not given specific design direction beyond "the current design is bad." The designer has latitude; keep it professional, branded, and client-ready. If specific notes arrive, append them to §6.

## 3. Content structure — preserve all of this, verbatim

Cover → Table of Contents → then:

1. **Introduction** — 1.1 Purpose · 1.2 Document status & ownership · 1.3 Background · 1.4 Scope · 1.5 Glossary (table)
2. **Roles & Permissions** — 2.1 Authentication · 2.2 Roles (table) · 2.3 Permission rules · 2.4 Owner-safety guarantees
3. **Dashboard** — 3.1 At-a-glance figures (table) · 3.2 Quick action & recent activity · 3.3 Needs Attention
4. **Students** — 4.1 Student list · 4.2 New/edit student (field table) · 4.3 Student detail
5. **Line-Item Presets** — intro + field table + rules
6. **Invoices & Receipts** — 6.1 Lifecycle & statuses (table) · 6.2 Numbering · 6.3 Creating an invoice (numbered steps) · 6.4 Invoice detail · 6.5 The document — Invoice vs Receipt
7. **Expense Tracking (Phase 2)** — 7.1 Expense record (field table) · 7.2 Permissions · 7.3 Categories · 7.4 Export
8. **Organisation Settings** — 8.1 Organisation profile · 8.2 Template selection
9. **User & Role Administration** — 9.1 Managing users · 9.2 Staff permissions · 9.3 Safeguards
10. **Cross-Cutting Rules** — 5 principles
11. **Roadmap — Phases 3 & 4** — 11.1 Parental Update · 11.2 Student Quality · 11.3 Extending this document

The authoritative wording lives in `/tmp/bh-spec/build.js` (the `body` array). Lift text from there; do not paraphrase.

## 4. Brand assets & tokens

**3R Strategy Lab kit:** `/Users/jovixtee/Downloads/assets/`
- `png/` and `svg/` — variants: `horizontal`, `vertical`, `symbol`; finishes: `navy-brass` (for light bg), `on-navy` (for dark bg), `mono-navy`, `white-brass`. Sizes up to 2400px / 1024px.
- Currently used: `3r-vertical-navy-brass-1200.png` (cover), `3r-symbol-navy-brass-256.png` (footer).

**Bright Home logo (subject):** inline SVG in `bright-home/docs/export-logo.html` (a cream lamb). A 600px PNG render is at `/tmp/bh-spec/logo.svg.png`. In the app it's stored as base64 in the DB.

**Colour tokens:**
| Token | Hex | Use |
|---|---|---|
| 3R navy | `#0A1F3D` | Primary brand (firm) |
| 3R brass | `#C79A3A` | Brand accent |
| Bright Home teal | `#2EBFA5` | Product accent |
| Teal dark | `#1F8C79` | Product accent (text) |
| Ink | `#1A2926` | Body text |
| Muted | `#6B7572` | Secondary text |
| Border | `#D9DEDC` | Hairlines |
| Soft | `#F4F6F5` | Zebra/table fill |

## 5. Technical constraints & docx-js gotchas (must respect)

- **Editable Word doc, not images.** Body text stays as text. Headings must use `HeadingLevel.HEADING_1/2/3` (for Navigation pane + TOC).
- **Do not rely on `styles.paragraphStyles` overrides for heading appearance** — docx-js silently drops them. Apply formatting on the `TextRun` directly (bold/size/color/font) and use `HeadingLevel` only for outline mapping.
- **`TableOfContents` renders empty on open** (it's a Word field needing manual update). Current build sidesteps this with a manually built TOC: `Bookmark` on each heading + `InternalHyperlink` entries. Keep this approach or the TOC will look broken.
- **Bookmark IDs collide:** docx-js assigns `w:id="1"` to every bookmark. After packing, the build post-processes the `.docx` (unzip → renumber `bookmarkStart/End` `w:id` uniquely → rezip). Any new build must keep this step or TOC links can break in Word.
- **Tables:** dual widths (table `columnWidths` + cell `width`, DXA, must sum), `ShadingType.CLEAR`, never `WidthType.PERCENTAGE`.
- **Validation available here:** unzip + parse every XML part with stdlib `xml.etree`; visual = `qlmanage -t -s 1400 -o . file.docx` (cover/opening only). No LibreOffice.

## 6. Specific client design notes (append as received)

- _(none yet — "current design is bad" was the only direction)_

## 7. Definition of done for the design pass

- New/updated `build.js` (or final `.docx`) with a stronger, professional, 3R-led visual system.
- All §3 content present and unchanged in wording.
- Real Word Heading styles + populated, clickable TOC; editable by a non-technical user.
- US Letter, 1" margins; embedded logos (not linked).
- Renders cleanly (verify cover via `qlmanage`; note the body can't be fully rendered here).
- Output written to `bright-home/docs/BrightHome_Functional_Spec.docx`.
