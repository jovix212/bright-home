const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  ImageRun, Header, Footer, AlignmentType, LevelFormat,
  HeadingLevel, BorderStyle, WidthType, ShadingType, VerticalAlign,
  PageNumber, PageBreak, TabStopType, TabStopPosition, Bookmark, InternalHyperlink,
} = require("docx");

// ---- Design tokens (from spec.css) ----
const NAVY = "0A1F3D", NAVY_SOFT = "2A3F5C", BRASS = "C79A3A", BRASS_SOFT = "E5C77A";
const TEAL_DARK = "1F8C79", INK = "1A2926", MUTED = "6B7572", RULE = "D9DEDC", SOFT = "F4F6F5";
const CONTENT_W = 9360; // US Letter, 1" margins

const A = "/Users/jovixtee/Downloads/assets/png";
const logo3r = fs.readFileSync(A + "/3r-vertical-navy-brass-1200.png");
const sym3r = fs.readFileSync(A + "/3r-symbol-navy-brass-256.png");

// ---- Run / paragraph helpers ----
const T = (text, o = {}) => new TextRun({ text, font: "Arial", ...o });
const P = (text, o = {}) =>
  new Paragraph({ spacing: { after: 120, line: 300 }, children: [T(text, { size: 20, color: INK, ...o })] });
const lead = (text) =>
  new Paragraph({ spacing: { after: 160, line: 300 }, children: [T(text, { size: 22, color: NAVY })] });
const runs = (arr) =>
  new Paragraph({ spacing: { after: 120, line: 300 }, children: arr.map((r) => T(r.text, { size: 19, color: MUTED, ...r })) });

const screen = (parts) =>
  new Paragraph({
    spacing: { after: 140 },
    children: [
      T("SCREEN  ", { size: 15, color: BRASS, bold: true, characterSpacing: 30 }),
      ...parts.map((p) => T(p.text, { size: 18, color: p.bold ? NAVY : MUTED, bold: !!p.bold })),
    ],
  });

const bullet = (text, level = 0) =>
  new Paragraph({
    numbering: { reference: "bullets", level },
    spacing: { after: 70, line: 290 },
    children: typeof text === "string" ? [T(text, { size: 20, color: INK })] : text,
  });

const spacer = (h = 120) => new Paragraph({ spacing: { after: h }, children: [T("")] });

// ---- Headings: explicit formatting + Heading style (Word nav/TOC) + bookmark ----
const tocEntries = [];
let bmId = 0;
const slug = (t) => "bm" + bmId++ + "_" + t.replace(/[^a-zA-Z0-9]+/g, "").slice(0, 24);
const splitNum = (t) => {
  const m = t.match(/^(\d+(?:\.\d+)?\.?)\s+(.*)$/);
  return m ? [m[1], m[2]] : ["", t];
};

function heading(t, level) {
  const anchor = slug(t);
  tocEntries.push({ level, text: t, anchor });
  const [n, rest] = splitNum(t);
  const cfg = {
    1: { size: 30, before: 40, after: 200, caps: false, brassRule: true },
    2: { size: 21, before: 260, after: 110, caps: true, ruleColor: RULE },
    3: { size: 21, before: 180, after: 70, caps: false },
  }[level];
  const titleText = cfg.caps ? rest.toUpperCase() : rest;
  const kids = [];
  if (n) kids.push(T(n + "  ", { bold: true, size: cfg.size, color: BRASS, characterSpacing: level === 2 ? 24 : 0 }));
  kids.push(T(titleText, { bold: true, size: cfg.size, color: NAVY, characterSpacing: level === 2 ? 28 : 0 }));
  return new Paragraph({
    heading: level === 1 ? HeadingLevel.HEADING_1 : level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3,
    spacing: { before: cfg.before, after: cfg.after },
    keepNext: true,
    border:
      cfg.brassRule ? { bottom: { style: BorderStyle.SINGLE, size: 8, color: BRASS, space: 4 } }
      : cfg.ruleColor ? { bottom: { style: BorderStyle.SINGLE, size: 4, color: cfg.ruleColor, space: 3 } }
      : undefined,
    children: [new Bookmark({ id: anchor, children: kids })],
  });
}
const H1 = (t) => heading(t, 1);
const H2 = (t) => heading(t, 2);
const H3 = (t) => heading(t, 3);

// ---- Tables: navy header (white), brass underline, hairline body, soft zebra ----
const hair = { style: BorderStyle.SINGLE, size: 1, color: RULE };
const cellPad = { top: 70, bottom: 70, left: 130, right: 130 };

function table(headers, rows, widths) {
  const head = new TableRow({
    tableHeader: true,
    children: headers.map(
      (h, i) =>
        new TableCell({
          width: { size: widths[i], type: WidthType.DXA },
          margins: cellPad,
          verticalAlign: VerticalAlign.CENTER,
          shading: { fill: NAVY, type: ShadingType.CLEAR },
          borders: { bottom: { style: BorderStyle.SINGLE, size: 8, color: BRASS }, top: hair, left: hair, right: hair },
          children: [new Paragraph({ spacing: { after: 0 }, children: [T(String(h).toUpperCase(), { bold: true, color: "FFFFFF", size: 16, characterSpacing: 16 })] })],
        })
    ),
  });
  const body = rows.map(
    (r, ri) =>
      new TableRow({
        children: r.map(
          (c, i) =>
            new TableCell({
              width: { size: widths[i], type: WidthType.DXA },
              margins: cellPad,
              verticalAlign: VerticalAlign.TOP,
              shading: { fill: ri % 2 ? SOFT : "FFFFFF", type: ShadingType.CLEAR },
              borders: { top: hair, bottom: hair, left: hair, right: hair },
              children: [new Paragraph({ spacing: { after: 0, line: 264 }, children: [T(String(c), { size: 18, color: i === 0 ? NAVY : INK, bold: i === 0 })] })],
            })
        ),
      })
  );
  return new Table({ width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: widths, rows: [head, ...body] });
}

// ---- Callout: left accent border, soft fill, small-caps label ----
function callout(label, bodyText, variant = "brass") {
  const accent = variant === "guarantee" ? TEAL_DARK : variant === "rule" ? NAVY : BRASS;
  return new Table({
    width: { size: CONTENT_W, type: WidthType.DXA },
    columnWidths: [CONTENT_W],
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: CONTENT_W, type: WidthType.DXA },
            margins: { top: 110, bottom: 110, left: 180, right: 160 },
            shading: { fill: SOFT, type: ShadingType.CLEAR },
            borders: {
              left: { style: BorderStyle.SINGLE, size: 14, color: accent },
              top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE },
            },
            children: [
              new Paragraph({ spacing: { after: 50 }, children: [T(label.toUpperCase(), { bold: true, size: 15, color: accent, characterSpacing: 30 })] }),
              new Paragraph({ spacing: { after: 0, line: 280 }, children: [T(bodyText, { size: 19, color: INK })] }),
            ],
          }),
        ],
      }),
    ],
  });
}

// ---- Numbered steps: brass leading-zero counters ----
function steps(items) {
  return new Table({
    width: { size: CONTENT_W, type: WidthType.DXA },
    columnWidths: [620, CONTENT_W - 620],
    rows: items.map(
      (it, i) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 620, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 0, right: 60 },
              borders: { top: hair, bottom: hair, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
              children: [new Paragraph({ spacing: { after: 0 }, children: [T(String(i + 1).padStart(2, "0"), { bold: true, size: 18, color: BRASS, characterSpacing: 12 })] })],
            }),
            new TableCell({
              width: { size: CONTENT_W - 620, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 60, right: 60 },
              borders: { top: hair, bottom: hair, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
              children: [new Paragraph({ spacing: { after: 0, line: 276 }, children: it })],
            }),
          ],
        })
    ),
  });
}

// ---- Rule cards (R01..) ----
function ruleCards(items) {
  return new Table({
    width: { size: CONTENT_W, type: WidthType.DXA },
    columnWidths: [760, CONTENT_W - 760],
    rows: items.map(
      (it, i) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 760, type: WidthType.DXA }, margins: { top: 90, bottom: 90, left: 0, right: 60 },
              borders: { top: hair, bottom: hair, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
              children: [new Paragraph({ spacing: { after: 0 }, children: [T("R" + String(i + 1).padStart(2, "0"), { bold: true, size: 17, color: BRASS, characterSpacing: 16 })] })],
            }),
            new TableCell({
              width: { size: CONTENT_W - 760, type: WidthType.DXA }, margins: { top: 90, bottom: 90, left: 60, right: 40 },
              borders: { top: hair, bottom: hair, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
              children: [
                new Paragraph({ spacing: { after: 40 }, children: [T(it.title, { bold: true, size: 19, color: NAVY })] }),
                new Paragraph({ spacing: { after: 0, line: 276 }, children: [T(it.desc, { size: 18, color: INK })] }),
              ],
            }),
          ],
        })
    ),
  });
}

// ---- Section opener (full page) ----
function opener(numStr, title, summary, subs) {
  const band = new Table({
    width: { size: CONTENT_W, type: WidthType.DXA },
    columnWidths: [CONTENT_W],
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: CONTENT_W, type: WidthType.DXA },
            margins: { top: 220, bottom: 220, left: 200, right: 200 },
            shading: { fill: NAVY, type: ShadingType.CLEAR },
            borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
            children: [
              new Paragraph({
                tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_W - 200 }],
                spacing: { after: 0 },
                children: [
                  T("SECTION", { size: 15, color: BRASS_SOFT, bold: true, characterSpacing: 40 }),
                  T("   /   ", { size: 15, color: "FFFFFF" }),
                  T(numStr, { size: 15, color: BRASS_SOFT, bold: true, characterSpacing: 40 }),
                  T("\t", { size: 15 }),
                  T("3R Strategy Lab · Bright Home Functional Specification", { size: 14, color: "B9C2D0" }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
  const subRun = [];
  subs.forEach((s, i) => {
    if (i) subRun.push(T("    ", { size: 15 }));
    subRun.push(T(s.k + " ", { size: 15, color: BRASS, bold: true, characterSpacing: 20 }));
    subRun.push(T(s.v.toUpperCase(), { size: 15, color: NAVY, bold: true, characterSpacing: 20 }));
  });
  return [
    band,
    new Paragraph({ spacing: { before: 900, after: 0 }, children: [T(numStr.replace(/^0/, "").padStart(2, "0"), { bold: true, size: 240, color: BRASS })] }),
    new Paragraph({ spacing: { before: 120, after: 0 }, children: [T(title, { bold: true, size: 64, color: NAVY })] }),
    new Paragraph({ spacing: { before: 200, after: 220 }, indent: { right: 7400 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: BRASS, space: 2 } }, children: [T("")] }),
    new Paragraph({ spacing: { after: 0, line: 320 }, indent: { right: 2600 }, children: [T(summary, { size: 26, color: INK })] }),
    new Paragraph({ spacing: { before: 900, after: 0 }, border: { top: { style: BorderStyle.SINGLE, size: 4, color: RULE, space: 6 } }, children: subRun }),
    new Paragraph({ children: [new PageBreak()] }),
  ];
}

// ---- Cover ----
const dashed = { style: BorderStyle.DASHED, size: 4, color: TEAL_DARK };
const metaCell = (k, v) =>
  new TableCell({
    width: { size: CONTENT_W / 4, type: WidthType.DXA }, margins: { top: 120, bottom: 40, left: 0, right: 120 },
    borders: { top: { style: BorderStyle.SINGLE, size: 6, color: NAVY }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
    children: [
      new Paragraph({ spacing: { after: 50 }, children: [T(k.toUpperCase(), { size: 13, color: MUTED, bold: true, characterSpacing: 28 })] }),
      new Paragraph({ spacing: { after: 0 }, children: [T(v, { size: 18, color: NAVY, bold: true })] }),
    ],
  });

const cover = [
  new Paragraph({
    spacing: { after: 60 }, tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_W }],
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: NAVY, space: 6 } },
    children: [
      T("3R STRATEGY LAB · CLIENT DELIVERABLE", { size: 15, color: NAVY, bold: true, characterSpacing: 50 }),
      T("\t", {}),
      T("CONFIDENTIAL — FOR THE NAMED CLIENT ONLY", { size: 14, color: MUTED, characterSpacing: 30 }),
    ],
  }),
  new Paragraph({ spacing: { before: 1500, after: 0 }, alignment: AlignmentType.CENTER,
    children: [new ImageRun({ type: "png", data: logo3r, transformation: { width: 210, height: 210 }, altText: { title: "3R Strategy Lab", description: "3R Strategy Lab", name: "logo3r" } })] }),
  new Paragraph({ spacing: { before: 260, after: 0 }, alignment: AlignmentType.CENTER,
    children: [T("FUNCTIONAL SPECIFICATION · V1.0", { size: 17, color: BRASS, bold: true, characterSpacing: 90 })] }),
  new Paragraph({ spacing: { before: 180, after: 0 }, alignment: AlignmentType.CENTER,
    children: [T("Bright Home", { bold: true, size: 76, color: NAVY })] }),
  new Paragraph({ spacing: { before: 120, after: 0 }, alignment: AlignmentType.CENTER,
    children: [T("Daycare Operations Platform", { size: 30, color: INK })] }),
  spacer(420),
  new Table({
    width: { size: 4400, type: WidthType.DXA }, columnWidths: [900, 3500], alignment: AlignmentType.CENTER,
    borders: { top: { style: BorderStyle.SINGLE, size: 4, color: RULE }, bottom: { style: BorderStyle.SINGLE, size: 4, color: RULE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE }, insideHorizontal: { style: BorderStyle.NONE }, insideVertical: { style: BorderStyle.NONE } },
    rows: [new TableRow({ children: [
      new TableCell({ width: { size: 900, type: WidthType.DXA }, margins: { top: 140, bottom: 140, left: 0, right: 120 }, verticalAlign: VerticalAlign.CENTER,
        borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
        children: [new Table({ width: { size: 760, type: WidthType.DXA }, columnWidths: [760],
          rows: [new TableRow({ children: [new TableCell({ width: { size: 760, type: WidthType.DXA }, margins: { top: 130, bottom: 130, left: 60, right: 60 },
            borders: { top: dashed, bottom: dashed, left: dashed, right: dashed },
            children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 }, children: [T("LOGO TBD", { size: 12, color: TEAL_DARK, bold: true, characterSpacing: 20 })] })] })] })] })] }),
      new TableCell({ width: { size: 3500, type: WidthType.DXA }, margins: { top: 140, bottom: 140, left: 80, right: 0 }, verticalAlign: VerticalAlign.CENTER,
        borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
        children: [
          new Paragraph({ spacing: { after: 30 }, children: [T("Bright Home", { size: 20, color: NAVY, bold: true })] }),
          new Paragraph({ spacing: { after: 0 }, children: [T("THE PRODUCT — DOCUMENTED HEREIN", { size: 13, color: MUTED, characterSpacing: 30 })] }),
        ] }),
    ] })],
  }),
  spacer(420),
  new Table({
    width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: [CONTENT_W / 4, CONTENT_W / 4, CONTENT_W / 4, CONTENT_W / 4],
    rows: [new TableRow({ children: [
      metaCell("Prepared by", "3R Strategy Lab"),
      metaCell("Prepared for", "Bright Home Daycare"),
      metaCell("Document date", "16 May 2026"),
      metaCell("Status", "Draft for review"),
    ] })],
  }),
  spacer(260),
  new Table({
    width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: [CONTENT_W],
    rows: [new TableRow({ children: [new TableCell({
      width: { size: CONTENT_W, type: WidthType.DXA }, margins: { top: 140, bottom: 140, left: 160, right: 160 },
      shading: { fill: SOFT, type: ShadingType.CLEAR },
      borders: { top: hair, bottom: hair, left: hair, right: hair },
      children: [new Paragraph({ spacing: { after: 0, line: 270 }, children: [
        T("About this document.  ", { size: 16, color: NAVY, bold: true }),
        T("A specification of record for the Bright Home daycare operations platform. Content is authoritative; layout, headings, and tables are styled for legibility but the wording is final. The document is editable in Microsoft Word and uses real heading styles so the Navigation pane and table of contents work as expected.", { size: 16, color: MUTED }),
      ] })],
    })] })],
  }),
  new Paragraph({ children: [new PageBreak()] }),
];

// ---- Body ----
const body = [];
const add = (...x) => body.push(...x);

add(...opener("01", "Introduction", "Why this document exists, who owns it, and what is in and out of scope for the Bright Home platform.",
  [{ k: "1.1", v: "Purpose" }, { k: "1.2", v: "Status & Ownership" }, { k: "1.3", v: "Background" }, { k: "1.4", v: "Scope" }, { k: "1.5", v: "Glossary" }]));
add(H1("1. Introduction"));
add(H2("1.1 Purpose"));
add(P("This document specifies the functional behaviour of the Bright Home daycare operations platform as currently built. It is the reference for what the system does, who can do it, and the rules that govern each action. It is written so that a non-technical reader can verify behaviour screen by screen, and so the project team can extend it as the system grows."));
add(H2("1.2 Document status & ownership"));
add(P("This is a living document. It is owned by the 3R Strategy Lab project team and is expected to be extended and edited as the system evolves. Each change should bump the version and date on the cover page."));
add(H2("1.3 Background"));
add(P("Bright Home is a daycare and tuition centre (~44 students, Bandar Puteri Puchong). Before this system, billing was done by hand: invoices drafted in Canva, payment screenshots collected over WhatsApp, and reconciliation tracked manually. This platform replaces that with a single operator-friendly web application that issues invoices, turns them into receipts on payment, tracks expenses, and surfaces what needs attention — without spreadsheets or re-typing."));
add(H2("1.4 Scope"));
add(P("In scope (built and specified in full):"));
add(bullet("Invoice & Receipt — students, line-item presets, invoice creation, the invoice lifecycle, the print/PDF document, and WhatsApp delivery."));
add(bullet("Expense Tracking — expense records, categories, and CSV export."));
add(bullet("Cross-cutting — authentication, roles & permissions, organisation settings, and the dashboard."));
add(P("Planned, not yet built (outlined in §11 for the team to expand):"));
add(bullet("Parental Update."));
add(bullet("Student Quality (teacher assessment)."));
add(P("Out of scope: line-item discounts, online payment collection, and parent-facing logins. These are noted where relevant."));
add(H2("1.5 Glossary"));
add(table(["Term", "Meaning"], [
  ["Invoice", "A bill issued to a parent for one student. A DRAFT or SENT invoice renders as an “Invoice”."],
  ["Receipt", "The same record as the invoice, once marked PAID. There is no separate receipt object."],
  ["Line-item preset", "A reusable fee definition (e.g. Daycare Fee) the owner manages, used to build invoices quickly."],
  ["Owner", "Full-access role. Manages users, settings, and all records."],
  ["Staff", "Limited role whose abilities are granted per-permission by an Owner."],
  ["Needs Attention", "Dashboard list of SENT invoices due within a configurable window (or overdue)."],
], [2400, 6960]));
add(new Paragraph({ children: [new PageBreak()] }));

add(...opener("02", "Roles & Permissions", "Who signs in, what each role can do, and the guarantees that keep the owner unambiguously in control.",
  [{ k: "2.1", v: "Authentication" }, { k: "2.2", v: "Roles" }, { k: "2.3", v: "Permission rules" }, { k: "2.4", v: "Owner-safety" }]));
add(H1("2. Roles & Permissions"));
add(P("Access is controlled by an authenticated session and a role-based permission model. There is no public sign-up; accounts are created by an Owner."));
add(H2("2.1 Authentication"));
add(bullet("Sign-in is by email and password on the /login screen. There is no self-service sign-up or password reset; an Owner manages accounts."));
add(bullet("Passwords are stored salted and hashed (scrypt). Plain passwords are never stored."));
add(bullet("A successful sign-in creates a signed session cookie valid for 14 days. Closing the browser does not sign the user out within that window."));
add(bullet("Any unauthenticated request to an app screen is redirected to /login. A deactivated user's session stops working immediately."));
add(H2("2.2 Roles"));
add(table(["Role", "Capability"], [
  ["Owner", "Unconditional access to every feature, including user management, role permissions, and all settings. There must always be at least one active Owner."],
  ["Staff", "No abilities by default. An Owner grants individual permissions (e.g. create invoices, record expenses). Staff never see admin-only screens."],
], [1800, 7560]));
add(H2("2.3 Permission rules"));
add(bullet("Owners bypass all permission checks by definition."));
add(bullet("Staff abilities are stored as role permissions and can be changed at any time from the admin area; changes take effect on the next action."));
add(bullet("Admin-only permissions (user management, role configuration) can never be granted to Staff."));
add(bullet("A Staff member attempting an action they lack permission for is redirected to the dashboard rather than shown an error."));
add(H2("2.4 Owner-safety guarantees"));
add(callout("G1 — One owner, always", "The last active Owner cannot be demoted, deactivated, or deleted — the system blocks the action.", "guarantee"));
add(callout("G2 — No self-lockout", "A user cannot change their own role or delete their own account.", "guarantee"));
add(new Paragraph({ children: [new PageBreak()] }));

add(...opener("03", "Dashboard", "The first screen after sign-in: a glance at the month, recent activity, and anything that needs attention.",
  [{ k: "3.1", v: "At-a-glance" }, { k: "3.2", v: "Quick action" }, { k: "3.3", v: "Needs Attention" }]));
add(H1("3. Dashboard"));
add(screen([{ text: "/" }, { text: "  ·  the home screen after sign-in" }]));
add(P("The dashboard answers “what do I need to do today?” on one screen, with no scrolling. It greets the user by first name with a time-of-day greeting and shows today's date."));
add(H2("3.1 At-a-glance figures"));
add(table(["Tile", "Shows", "Rule"], [
  ["Revenue this month", "Total billed on invoices issued in the current calendar month, plus a 6-month trend sparkline.", "Sum of all line-item amounts on invoices whose issue date is on/after the 1st of the month. Includes unpaid invoices."],
  ["Unpaid", "Count and total ringgit of invoices not yet paid.", "Every invoice with status other than PAID, regardless of due date."],
  ["Students", "Count of active students.", "Inactive students are excluded."],
], [2100, 3630, 3630]));
add(H2("3.2 Quick action & recent activity"));
add(bullet("A prominent “+ New Invoice” action — the most common task gets the loudest button."));
add(bullet("Recent Activity lists the 6 most recently created invoices with a status dot (green = paid, amber = not paid), student name, invoice number, date and amount. Each row links to the invoice."));
add(bullet("Empty state invites the user to create their first invoice."));
add(H2("3.3 Needs Attention"));
add(bullet("Lists up to 5 invoices that are SENT and have a due date falling within the configured attention window — or already overdue. Sorted soonest-due first."));
add(bullet("Each row shows a relative label: “due in 3d” (amber), “due today”, or “5d overdue” (red)."));
add(bullet("DRAFT and PAID invoices never appear here. Invoices with no due date never appear here."));
add(bullet("The window length is the Needs Attention setting (default 7 days), configured in Organisation settings."));
add(callout("Empty state", "When nothing is due, the panel shows a calm “You’re on track” message rather than an empty list.", "rule"));
add(new Paragraph({ children: [new PageBreak()] }));

add(...opener("04", "Students", "The enrolment record: listing, creating, editing, and viewing the children in the daycare's care.",
  [{ k: "4.1", v: "Student list" }, { k: "4.2", v: "New / edit" }, { k: "4.3", v: "Student detail" }]));
add(H1("4. Students"));
add(H2("4.1 Student list"));
add(screen([{ text: "/students" }]));
add(bullet("Shows every student with parent name, phone, active status and total billed."));
add(bullet("Students are never hard-deleted from the UI; they are deactivated so historical invoices still resolve to a real student."));
add(H2("4.2 New / edit student"));
add(screen([{ text: "/students/new" }, { text: ", " }, { text: "/students/[id]" }]));
add(table(["Field", "Required", "Notes"], [
  ["Student name", "Yes", "Free text."],
  ["Parent name", "Yes", "Appears on the invoice “bill to” block."],
  ["Parent phone", "Yes", "Used to pre-fill the WhatsApp message."],
  ["Parent email", "No", "Optional record only."],
  ["Active", "Default on", "Inactive students are hidden from the new-invoice picker but retained for history."],
  ["Notes", "No", "Free text for anything that doesn't fit a field."],
], [1900, 1300, 6160]));
add(H2("4.3 Student detail"));
add(bullet("Left: editable profile (name, parent, phone, active toggle, notes)."));
add(bullet("Right: full invoice history for that student, newest first, each row linking to the invoice. Answers “did this family pay last month?” in one click."));
add(new Paragraph({ children: [new PageBreak()] }));

add(...opener("05", "Line-Item Presets", "Pre-defined fees and services that drop onto an invoice with one click — the vocabulary of the daycare's billing.",
  [{ k: "5", v: "Definition · Fields · Rules" }]));
add(H1("5. Line-Item Presets"));
add(screen([{ text: "/settings/presets" }]));
add(lead("Most daycares charge the same handful of things month after month. Line-item presets let the owner define these once and reuse them on every invoice — no code change is needed to add or reprice a fee."));
add(H3("Fields"));
add(table(["Field", "Required", "Notes"], [
  ["Description", "Yes", "e.g. “Daycare Fee”. Shown as the line description on the invoice."],
  ["Default price", "Yes", "Numeric. Pre-fills the line amount; can be overridden per invoice."],
  ["Price label", "No", "Optional display string, e.g. “RM650/month”, shown beside the price."],
  ["Active", "Default on", "Inactive presets disappear from the new-invoice picker but remain on past invoices unchanged."],
], [1900, 1300, 6160]));
add(H3("Rules"));
add(ruleCards([
  { title: "Presets are owner-managed", desc: "Presets can be added, inline-edited and deleted from settings." },
  { title: "Edits do not propagate", desc: "Editing or deleting a preset never alters invoices already issued — line items are copied onto the invoice at creation time." },
  { title: "No discounts in this version", desc: "Discounts are intentionally not supported." },
]));
add(new Paragraph({ children: [new PageBreak()] }));

add(...opener("06", "Invoices & Receipts", "The financial heart of Bright Home: lifecycle, numbering, creation, and the document the parent receives.",
  [{ k: "6.1", v: "Lifecycle" }, { k: "6.2", v: "Numbering" }, { k: "6.3", v: "Creating" }, { k: "6.4", v: "Detail" }, { k: "6.5", v: "Invoice vs Receipt" }]));
add(H1("6. Invoices & Receipts"));
add(P("Invoice and Receipt are the same record. The status determines which it is and how it renders. This is the core concept of the invoicing model."));
add(H2("6.1 Lifecycle & statuses"));
add(table(["Status", "Means", "Renders as", "Available actions"], [
  ["DRAFT", "Created, not yet sent. The default on creation.", "Invoice", "Mark as sent; edit; delete."],
  ["SENT", "Issued to the parent; awaiting payment.", "Invoice", "Mark as paid; eligible for Needs Attention."],
  ["PAID", "Payment recorded.", "Receipt", "Re-open; print receipt."],
], [1300, 2900, 1500, 3660]));
add(H3("Transition rules"));
add(bullet("New invoices are always created as DRAFT. Nothing reaches a parent until the user explicitly marks it sent."));
add(bullet("Mark as paid records the payment timestamp, an optional payment method, and an optional payment-proof URL (e.g. the WhatsApp screenshot)."));
add(bullet("Re-open returns a PAID invoice to DRAFT and clears the paid timestamp, payment method and proof — used to correct a mistaken “paid”."));
add(bullet("Deleting an invoice removes it and its line items permanently. It is tucked away in a danger zone."));
add(H2("6.2 Invoice numbering"));
add(bullet("Every invoice gets a unique, continuously increasing integer. The user never types or chooses a number."));
add(bullet("The number is drawn from a single organisation counter that increments atomically, so two invoices created at the same moment never collide and numbers are never reused — even if an invoice is later deleted."));
add(new Paragraph({ children: [new PageBreak()] }));
add(H2("6.3 Creating an invoice"));
add(screen([{ text: "/invoices/new" }]));
add(steps([
  [T("Select one or more students. ", { size: 19, color: NAVY, bold: true }), T("Selecting several creates one separate invoice per student in a single submission (bulk issue for a class or for siblings).", { size: 19, color: INK })],
  [T("Add line items. ", { size: 19, color: NAVY, bold: true }), T("From presets or by hand. Each line has a description, optional price label, unit price and quantity; the amount is unit price × quantity, rounded to 2 decimals.", { size: 19, color: INK })],
  [T("Set dates. ", { size: 19, color: NAVY, bold: true }), T("Issue date defaults to today; due date is optional. An invoice with no due date never appears in Needs Attention.", { size: 19, color: INK })],
  [T("Add notes. ", { size: 19, color: NAVY, bold: true }), T("Optional. A running total is shown.", { size: 19, color: INK })],
  [T("Submit. ", { size: 19, color: NAVY, bold: true }), T("Each invoice is saved as DRAFT and stamped with the creating user. A single-student submission opens that invoice; a multi-student submission returns to the list.", { size: 19, color: INK })],
]));
add(callout("Validation", "At least one student and one non-empty line item are required; blank line rows are ignored. Invalid or non-positive quantities default to 1.", "rule"));
add(H2("6.4 Invoice detail"));
add(screen([{ text: "/invoices/[id]" }]));
add(bullet("Left: a live preview of the exact document the parent will receive, with zoom controls. What is shown is what prints."));
add(bullet("Right: a summary (student, parent, phone, total, status) and the status-appropriate actions from §6.1."));
add(bullet("“View / Print” opens the clean full-page document in a new tab."));
add(bullet("“Send via WhatsApp” opens WhatsApp to the parent's phone with a pre-filled message containing the invoice number, student name and total — one tap to send."));
add(new Paragraph({ children: [new PageBreak()] }));
add(H2("6.5 The document — Invoice vs Receipt"));
add(screen([{ text: "/invoices/[id]/print" }]));
add(table(["Element", "Invoice (SENT)", "Receipt (PAID)"], [
  ["Document mode", "Renders as an Invoice (sub-total / total).", "Renders as a Receipt (paid stamp, payment date and method)."],
  ["Page", "A4 portrait, full-bleed, no app chrome.", "Same layout; the browser print dialog handles Save as PDF."],
  ["Payment-term note", "Dynamic — states the organisation's configured attention-day count.", "Same source value; never a hard-coded number."],
], [2200, 3580, 3580]));
add(callout("Swappable templates", "The active template is an organisation setting. New designs can be added without rewriting invoices, and each invoice remembers the template it was created with.", "rule"));
add(new Paragraph({ children: [new PageBreak()] }));

add(...opener("07", "Expense Tracking", "Capturing what the daycare spends, so the month closes with both sides of the ledger.",
  [{ k: "7.1", v: "Expense record" }, { k: "7.2", v: "Permissions" }, { k: "7.3", v: "Categories" }, { k: "7.4", v: "Export" }]));
add(H1("7. Expense Tracking"));
add(screen([{ text: "/expenses" }, { text: ", " }, { text: "/expenses/new" }, { text: ", " }, { text: "/expenses/[id]" }]));
add(P("A simple ledger of money going out, mirroring the clarity of the invoice side."));
add(H2("7.1 Expense record"));
add(table(["Field", "Required", "Notes"], [
  ["Date", "Yes", "When the expense occurred."],
  ["Category", "Yes", "Chosen from managed categories (see §7.3)."],
  ["Vendor", "Yes", "Who was paid."],
  ["Amount", "Yes", "Numeric ringgit amount."],
  ["Description", "No", "Short free text."],
  ["Payment method", "No", "e.g. cash, transfer."],
  ["Receipt URL", "No", "Link to a stored receipt image."],
  ["One-time", "Default off", "Flags non-recurring spend so it can be separated in analysis."],
  ["Notes", "No", "Free text."],
], [1900, 1300, 6160]));
add(bullet("Every expense records who created and who last updated it."));
add(bullet("Date, category, vendor and a valid amount are mandatory; the form rejects a save without them."));
add(H2("7.2 Permissions"));
add(bullet("Creating, editing and deleting expenses are each separately permissioned (expense.create, expense.edit, expense.delete). An Owner has all; Staff have only what is granted."));
add(H2("7.3 Expense categories"));
add(screen([{ text: "/settings/expense-categories" }]));
add(bullet("Categories are user-managed (add, rename, activate/deactivate, delete). Managing categories requires the preset-management permission."));
add(bullet("Deactivating a category hides it from new-expense selection but leaves existing expenses unchanged."));
add(H2("7.4 Export"));
add(bullet("Expenses can be exported to CSV for accounting or for sharing with a bookkeeper, covering the selected date range."));
add(new Paragraph({ children: [new PageBreak()] }));

add(...opener("08", "Organisation Settings", "The single source of truth for the daycare's identity — what every invoice and receipt is printed onto.",
  [{ k: "8.1", v: "Organisation profile" }, { k: "8.2", v: "Template selection" }]));
add(H1("8. Organisation Settings"));
add(screen([{ text: "/settings/org" }, { text: ", " }, { text: "/settings/templates" }, { text: ", " }, { text: "/settings/presets" }]));
add(P("Set once, applied to every document forever. Re-branding the whole system is a one-screen job."));
add(H2("8.1 Organisation profile"));
add(bullet("Business name, tagline, address, phone and email — these print on every invoice and receipt."));
add(bullet("Bank name, account name and account number — the “transfer to” block on the document."));
add(bullet("Logo: uploaded and stored inside the database (not as a server file), so it survives redeploys. A brand colour can be set instead/as well."));
add(bullet("Needs Attention window: how many days before a due date a SENT invoice is flagged on the dashboard. This same value drives the dynamic payment-term note on the printed document."));
add(bullet("Default template: which design renders invoices and receipts."));
add(H2("8.2 Template selection"));
add(bullet("Pick from the available templates, preview, and set one as the default. No code change required. Switching templates does not change documents already issued."));
add(new Paragraph({ children: [new PageBreak()] }));

add(...opener("09", "User & Role Administration", "Inviting staff, tuning their permissions, and the safeguards that prevent an organisation locking itself out.",
  [{ k: "9.1", v: "Managing users" }, { k: "9.2", v: "Staff permissions" }, { k: "9.3", v: "Safeguards" }]));
add(H1("9. User & Role Administration"));
add(screen([{ text: "/admin/users" }, { text: "  ·  owner-only", bold: false }]));
add(H2("9.1 Managing users"));
add(bullet("Create a user with name, email, password (minimum 6 characters) and role (Owner or Staff). Email must be unique."));
add(bullet("Edit a user's name, role, active status, or set a new password."));
add(bullet("Deactivating a user immediately invalidates their session."));
add(H2("9.2 Configuring Staff permissions"));
add(bullet("An Owner selects which permissions the Staff role holds. The set is rebuilt from the selection each time it is saved."));
add(bullet("Admin-only permissions are never offered for assignment to Staff."));
add(H2("9.3 Safeguards"));
add(callout("S1 — The owner cannot be removed", "The last active Owner cannot be demoted, deactivated or deleted; the system rejects the operation.", "guarantee"));
add(callout("S2 — No self-lockout", "A user cannot change their own role or delete their own account.", "guarantee"));
add(new Paragraph({ children: [new PageBreak()] }));

add(...opener("10", "Cross-Cutting Rules", "Five principles that hold across every feature in this document. When in doubt, these are the tiebreakers.",
  [{ k: "10", v: "Five system-wide principles" }]));
add(H1("10. Cross-Cutting Rules"));
add(lead("Where a specific section is silent, these five rules apply."));
add(ruleCards([
  { title: "History is preserved, not destroyed", desc: "Students and presets are deactivated rather than deleted; line items are copied onto invoices so later edits to a preset never rewrite history." },
  { title: "One document, two states", desc: "There is no separate receipt artefact to design, store or reconcile — a receipt is a paid invoice." },
  { title: "Money is computed from line items", desc: "Totals are always derived (unit price × quantity), never stored as a separate editable figure." },
  { title: "Nothing is sent automatically", desc: "Every outbound step (mark sent, WhatsApp) is an explicit user action." },
  { title: "Configuration over code", desc: "Org details, branding, templates, presets and categories are all user-editable without a deployment." },
]));
add(new Paragraph({ children: [new PageBreak()] }));

add(...opener("11", "Roadmap — Future Modules", "What comes next. Brief by design — these outlines give shape to future scope conversations, not commitments.",
  [{ k: "11.1", v: "Parental Update" }, { k: "11.2", v: "Student Quality" }, { k: "11.3", v: "Extending this doc" }]));
add(H1("11. Roadmap — Future Modules"));
add(P("These modules are agreed in scope but not yet built. The descriptions below are deliberately high-level; the project team should expand each into full functional detail when work begins, following the same screen-by-screen structure used above."));
add(H2("11.1 Parental Update"));
add(P("Goal: give the daycare a structured, repeatable way to keep parents informed (e.g. daily or periodic updates on a child) instead of ad-hoc WhatsApp messages."));
add(P("To be defined by the team:"));
add(bullet("What an “update” contains and who composes it."));
add(bullet("How updates reach parents (in-app, WhatsApp hand-off consistent with the invoicing flow, or other) and whether parents get any login."));
add(bullet("Permission model for Staff composing vs sending updates."));
add(bullet("Whether updates are tied to a student record and retained as history."));
add(H2("11.2 Student Quality (teacher assessment)"));
add(P("Goal: turn founder-driven, in-her-head judgement of how each child is doing into a structured, repeatable assessment record."));
add(P("To be defined by the team:"));
add(bullet("The assessment rubric/fields and cadence (per term, per month)."));
add(bullet("Who records assessments and who can view them."));
add(bullet("How results are presented to parents, if at all, and the relationship to Parental Update."));
add(bullet("Retention and per-student history."));
add(H2("11.3 Extending this document"));
add(bullet("When a planned module is built, replace its outline with full functional detail in the established format: screen path, fields table, rules, and any lifecycle/status table."));
add(bullet("Bump the version and date on the cover. Headings use the Word Heading 1/2/3 styles — the Navigation pane and Table of Contents depend on them. Continue the existing numbering; do not renumber earlier sections."));
add(new Table({ width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: [CONTENT_W - 900, 900],
  rows: [new TableRow({ children: [
    new TableCell({ width: { size: CONTENT_W - 900, type: WidthType.DXA }, margins: { top: 200, bottom: 60, left: 0, right: 120 },
      borders: { top: { style: BorderStyle.SINGLE, size: 6, color: NAVY }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
      children: [
        new Paragraph({ spacing: { after: 60 }, children: [T("— END OF DOCUMENT —", { size: 14, color: BRASS, bold: true, characterSpacing: 50 })] }),
        new Paragraph({ spacing: { after: 0, line: 280 }, children: [T("Prepared by 3R Strategy Lab for Bright Home Daycare. Document version 1.0 · 16 May 2026. For revisions, contact the document owner.", { size: 16, color: MUTED })] }),
      ] }),
    new TableCell({ width: { size: 900, type: WidthType.DXA }, margins: { top: 200, bottom: 60, left: 60, right: 0 }, verticalAlign: VerticalAlign.CENTER,
      borders: { top: { style: BorderStyle.SINGLE, size: 6, color: NAVY }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
      children: [new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 0 },
        children: [new ImageRun({ type: "png", data: sym3r, transformation: { width: 40, height: 40 }, altText: { title: "3R", description: "3R symbol", name: "sym" } })] })] }),
  ] })],
}));

// ---- TOC (built after body; populated on open) ----
const tocTitle = [
  new Paragraph({
    spacing: { after: 60 }, tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_W }],
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: NAVY, space: 6 } },
    children: [
      T("Contents", { bold: true, size: 36, color: NAVY }),
      T("\t", {}),
      T(tocEntries.filter((e) => e.level === 1).length + " SECTIONS · CLICK TO NAVIGATE", { size: 14, color: MUTED, characterSpacing: 24 }),
    ],
  }),
  spacer(120),
];
const toc = [
  ...tocTitle,
  ...tocEntries
    .filter((e) => e.level <= 2)
    .map((e) => {
      const [n, rest] = splitNum(e.text);
      const major = e.level === 1;
      return new Paragraph({
        spacing: { after: major ? 60 : 30, before: major ? 120 : 0 },
        indent: { left: major ? 0 : 460 },
        border: { bottom: { style: BorderStyle.SINGLE, size: major ? 6 : 2, color: major ? NAVY : RULE, space: 3 } },
        children: [
          new InternalHyperlink({
            anchor: e.anchor,
            children: [
              T((n || "").padEnd(major ? 5 : 6, " "), { bold: major, size: major ? 17 : 15, color: major ? BRASS : MUTED, characterSpacing: 16 }),
              T(major ? rest.toUpperCase() : rest, { bold: major, size: major ? 19 : 17, color: major ? NAVY : INK, characterSpacing: major ? 16 : 0 }),
            ],
          }),
        ],
      });
    }),
  new Paragraph({ children: [new PageBreak()] }),
];

// ---- Running header / footer ----
const runHead = new Header({
  children: [new Paragraph({
    tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_W }],
    border: { bottom: { style: BorderStyle.SINGLE, size: 3, color: RULE, space: 6 } },
    spacing: { after: 0 },
    children: [
      T("3R STRATEGY LAB · BRIGHT HOME — FUNCTIONAL SPECIFICATION", { size: 13, color: NAVY, bold: true, characterSpacing: 30 }),
      T("\t", {}),
      T("V1.0 · 2026-05-16", { size: 13, color: MUTED, characterSpacing: 20 }),
    ],
  })],
});
const runFoot = new Footer({
  children: [new Paragraph({
    tabStops: [{ type: TabStopType.CENTER, position: CONTENT_W / 2 }, { type: TabStopType.RIGHT, position: CONTENT_W }],
    border: { top: { style: BorderStyle.SINGLE, size: 3, color: RULE, space: 6 } },
    spacing: { before: 0 },
    children: [
      T("3RSL · BH-FSPEC · V1.0", { size: 13, color: MUTED, characterSpacing: 20 }),
      T("\t", {}),
      T("Bright Home — Functional Specification", { size: 13, color: MUTED }),
      T("\t", {}),
      T("PAGE ", { size: 13, color: NAVY, bold: true, characterSpacing: 20 }),
      new TextRun({ children: [PageNumber.CURRENT], size: 13, color: NAVY, bold: true, font: "Arial" }),
    ],
  })],
});

const PAGE = { size: { width: 12240, height: 15840 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } };

const doc = new Document({
  creator: "3R Strategy Lab",
  title: "Bright Home — Functional Specification",
  description: "Functional specification for the Bright Home daycare operations platform",
  styles: {
    default: { document: { run: { font: "Arial", size: 20, color: INK } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 30, bold: true, font: "Arial", color: NAVY }, paragraph: { spacing: { before: 40, after: 200 }, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 21, bold: true, font: "Arial", color: NAVY }, paragraph: { spacing: { before: 260, after: 110 }, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 21, bold: true, font: "Arial", color: NAVY }, paragraph: { spacing: { before: 180, after: 70 }, outlineLevel: 2 } },
    ],
  },
  numbering: {
    config: [
      { reference: "bullets", levels: [
        { level: 0, format: LevelFormat.BULLET, text: "—", alignment: AlignmentType.LEFT, style: { run: { color: BRASS }, paragraph: { indent: { left: 360, hanging: 240 } } } },
      ] },
    ],
  },
  sections: [
    { properties: { page: PAGE }, children: cover },
    { properties: { type: "nextPage", page: PAGE }, headers: { default: runHead }, footers: { default: runFoot }, children: [...toc, ...body] },
  ],
});

Packer.toBuffer(doc).then((buf) => { fs.writeFileSync("/tmp/bh-spec/BrightHome_Functional_Spec.docx", buf); console.log("written", buf.length); });
