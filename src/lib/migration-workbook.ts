import { phoneKey } from "./student-lifecycle";
import { validateImport, IMPORT_COLUMNS, type ImportRow } from "./student-import";
import { validChannel, validInviteLink, MAX_TEMPLATE_LENGTH } from "./telegram";

/**
 * Reads the filled go-live workbook (docs/migration/Integriti_Jaya_data_template.xlsx)
 * into a checked load plan. Pure: the loader (scripts/migration-load.ts) does the
 * writing. Every problem is reported with its sheet and row; nothing is guessed.
 */

export type Cell = string | number | boolean | Date | null | undefined;
export type Sheets = Record<string, Cell[][]>;
export type Problem = { sheet: string; row: number | null; message: string };

export const LEVELS = [...Array.from({ length: 6 }, (_, i) => `Standard ${i + 1}`), ...Array.from({ length: 5 }, (_, i) => `Form ${i + 1}`)];
export const STAFF_PRESET_LABELS = ["Front desk", "Front desk + finance", "Records only"];

export const SHEET_COLUMNS: Record<string, string[]> = {
  Fees: ["Subject", "Short code (2–4 letters, optional)", "Standard / form", "Monthly fee (RM)", "Fee starts from (month, YYYY-MM)"],
  Teachers: ["Teacher name", "Mobile", "Email for their sign-in (optional)", "Started teaching here (month, YYYY-MM)", "Pay type", "Monthly salary (RM)", "Subjects they can teach", "May issue monthly invoices for their own students", "May see their own students' unpaid months", "Notes"],
  Commission: ["Teacher", "Subject", "Standard / form", "Commission type", "Amount (% or RM)"],
  Students: [...IMPORT_COLUMNS],
  Subjects: ["Student name", "Parent mobile", "Subject", "Standard / form", "Started in (month, YYYY-MM)", "Teacher", "Pays a different monthly fee (RM, only if not the Fees amount)"],
  "Unpaid before start": ["Student name", "Parent mobile", "Month the fee was for (YYYY-MM)", "Amount still owed (RM)", "Note"],
  "Paid in advance": ["Student name", "Parent mobile", "Amount paid in advance (RM)", "Note"],
  "Teacher money": ["Teacher", "Parents' money the teacher still holds (RM)", "Pay still owed to the teacher (RM)", "For which month(s)", "Note"],
  Staff: ["Name", "Email for sign-in", "Role", "Note"],
  "Extra charges": ["Item", "Usual price (RM)", "How the price shows on the invoice (optional)"],
  "Expense categories": ["Category"],
};

export const CENTRE_ITEMS = {
  start: "First month billed in the new system (YYYY-MM)",
  businessType: "Business type",
  name: "Centre name (as on invoices)",
  tagline: "Short line under the name (optional)",
  phone: "Phone", email: "Email", address: "Address", logo: "Logo",
  colour: "Brand colour (optional)",
  appName: "Name shown in the app's menu (optional)",
  badge: "Two-letter badge (optional)",
  bankName: "Bank name", accountName: "Account name", accountNumber: "Account number",
  nextInvoice: "Next invoice number", receipts: "Receipt numbers",
  bank: "Bank balance on the start date (RM)", cashInHand: "Cash in hand on the start date (RM)", capital: "Owner capital (RM, optional)",
  staffPreset: "What staff may do", idle: "Sign out after how many idle minutes", attention: "Flag unpaid invoices due within how many days",
  parents: "Parents can view invoices and receipts at /parents",
  channel: "Telegram channel", invite: "Channel invite link", auto: "Announce new monthly invoices automatically", wording: "Wording of that post (optional)",
} as const;

export type Plan = {
  start: string;
  centre: {
    name: string; tagline: string; phone: string; email: string; address: string; colour: string | null; appName: string; badge: string;
    bankName: string; accountName: string; accountNumber: string; nextInvoice: number | null; bank: number; cashInHand: number; capital: number;
    staffPreset: string | null; idle: number | null; attention: number | null; parents: boolean | null;
    channel: string; invite: string; auto: boolean | null; wording: string;
  };
  fees: { subject: string; code: string; level: string; amount: number; month: string }[];
  teachers: { name: string; mobile: string; email: string | null; startMonth: string; mode: "SALARY" | "COMMISSION"; salary: number; tags: string[]; canBill: boolean; canSeeUnpaid: boolean; notes: string }[];
  commission: { teacher: string; subject: string; level: string; mode: "PERCENT" | "FIXED"; value: number }[];
  students: (ImportRow & { key: string })[];
  enrolments: { studentKey: string; subject: string; level: string; month: string; teacher: string; specialFee: number | null; row: number }[];
  unpaid: { studentKey: string; month: string; amount: number; note: string }[];
  prepaid: { studentKey: string; amount: number; note: string }[];
  teacherMoney: { teacher: string; held: number; owed: number; month: string | null; note: string }[];
  staff: { name: string; email: string; role: "OWNER" | "STAFF" }[];
  extras: { description: string; price: number; label: string | null }[];
  categories: string[];
};

// ── Cell readers ────────────────────────────────────────────────────────────
const isoParts = (d: Date) => new Date(d.getTime() + 12 * 3600_000).toISOString(); // Excel dates are local midnight; noon-shift then read UTC
export function text(v: Cell): string {
  if (v instanceof Date) return isoParts(v).slice(0, 10);
  if (v === null || v === undefined) return "";
  return String(v).trim();
}
export function money(v: Cell): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
  const t = text(v).replace(/^RM\s*/i, "").replace(/,/g, "").replace(/\s+/g, "");
  if (!t) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return NaN;
  return Math.round(Number(t) * 100) / 100;
}
export function month(v: Cell): string | null {
  if (v instanceof Date) return isoParts(v).slice(0, 7);
  const t = text(v).replace(/\//g, "-");
  if (!t) return null;
  const m = /^(\d{4})-(\d{1,2})$/.exec(t);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return "invalid";
  return `${m[1]}-${m[2].padStart(2, "0")}`;
}
const yesNo = (v: Cell): boolean | null => { const t = text(v).toLowerCase(); return !t ? null : t === "yes" || t === "y" ? true : t === "no" || t === "n" ? false : null; };
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const studentKey = (name: string, mobile: string) => `${name.trim().toLowerCase().replace(/\s+/g, " ")}|${phoneKey(mobile)}`;
const levelOf = (v: Cell) => LEVELS.find(l => same(l, text(v))) ?? null;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Data rows of a template sheet: header on row 1, example on row 2, data from row 3; blank rows dropped. */
function rowsOf(sheets: Sheets, name: string, problems: Problem[]): { row: number; get: (column: string) => Cell }[] {
  const grid = sheets[name];
  if (!grid) { problems.push({ sheet: name, row: null, message: "Sheet is missing. Use the template as sent." }); return []; }
  const header = (grid[0] ?? []).map(h => text(h));
  const columns = SHEET_COLUMNS[name];
  const missing = columns.filter(c => !header.includes(c));
  if (missing.length) { problems.push({ sheet: name, row: 1, message: `Columns missing or renamed: ${missing.join(", ")}. Use the template as sent.` }); return []; }
  return grid.slice(2).map((cells, i) => ({ row: i + 3, get: (column: string) => cells[header.indexOf(column)] }))
    .filter(r => columns.some(c => text(r.get(c)) !== ""));
}

// ── The whole workbook ──────────────────────────────────────────────────────
export function readWorkbook(sheets: Sheets, options: { acceptStandardFees?: boolean; thisYear?: number } = {}) {
  const errors: Problem[] = [], warnings: Problem[] = [];
  const err = (sheet: string, row: number | null, message: string) => errors.push({ sheet, row, message });
  const warn = (sheet: string, row: number | null, message: string) => warnings.push({ sheet, row, message });

  // Centre (one answer per row, items in column B, answers in column C)
  const centreGrid = sheets["Centre"];
  const reported = new Set<string>();
  const answer = (item: string): Cell => {
    if (!centreGrid) return null;
    const found = centreGrid.find(r => text(r[1]) === item);
    if (!found) { if (!reported.has(item)) err("Centre", null, `Row “${item}” is missing. Use the template as sent.`); reported.add(item); return null; }
    return found[2];
  };
  if (!centreGrid) err("Centre", null, "Sheet is missing. Use the template as sent.");
  const C = CENTRE_ITEMS;
  const start = month(answer(C.start));
  if (!start || start === "invalid") err("Centre", null, `${C.start}: write the month as YYYY-MM, e.g. 2026-12.`);
  const num = (item: string, opts: { required?: boolean } = {}) => {
    const v = money(answer(item));
    if (v === null) { if (opts.required) err("Centre", null, `${item}: required.`); return 0; }
    if (Number.isNaN(v) || v < 0) { err("Centre", null, `${item}: write a number of ringgit, e.g. 12500.50.`); return 0; }
    return v;
  };
  const intIn = (item: string, lo: number, hi: number) => {
    const t = text(answer(item));
    if (!t) return null;
    const n = Number(t);
    if (!Number.isInteger(n) || n < lo || n > hi) { err("Centre", null, `${item}: write a whole number from ${lo} to ${hi}.`); return null; }
    return n;
  };
  const nextInvoiceText = text(answer(C.nextInvoice));
  const nextInvoice = nextInvoiceText ? Number(nextInvoiceText.replace(/^#/, "")) : null;
  if (nextInvoice !== null && (!Number.isInteger(nextInvoice) || nextInvoice < 1)) err("Centre", null, `${C.nextInvoice}: write a whole number, e.g. 2401.`);
  const colour = text(answer(C.colour)) || null;
  if (colour && !/^#[0-9a-fA-F]{6}$/.test(colour)) err("Centre", null, `${C.colour}: write it as #RRGGBB, e.g. #147D72, or leave blank.`);
  const presetText = text(answer(C.staffPreset));
  const staffPreset = presetText ? STAFF_PRESET_LABELS.find(p => same(p, presetText)) ?? null : null;
  if (presetText && !staffPreset) warn("Centre", null, `${C.staffPreset}: “${presetText}” is not a preset. Staff start with no permissions; set them in Settings → Access.`);
  const channel = text(answer(C.channel)), invite = text(answer(C.invite));
  if (channel && !validChannel(channel)) err("Centre", null, `${C.channel}: write @name, or the private channel's -100… id (we can find it for you).`);
  if (!validInviteLink(invite)) err("Centre", null, `${C.invite}: should start with https://t.me/`);
  const wording = text(answer(C.wording));
  if (wording.length > MAX_TEMPLATE_LENGTH) err("Centre", null, `${C.wording}: keep it under ${MAX_TEMPLATE_LENGTH} characters.`);
  const auto = yesNo(answer(C.auto)), parents = yesNo(answer(C.parents));
  if (auto && !channel) err("Centre", null, "Automatic Telegram posts need the Telegram channel.");
  const badge = text(answer(C.badge));
  if (badge.length > 2) err("Centre", null, `${C.badge}: at most 2 letters.`);
  const receipts = text(answer(C.receipts));
  if (receipts && !/^start at r-?0*1$/i.test(receipts) && !/^r-?0*1$/i.test(receipts)) warn("Centre", null, `${C.receipts}: “${receipts}”. Receipt numbers always start at R-00001; carrying on an old sequence needs a code change first.`);
  const businessType = text(answer(C.businessType));
  if (!businessType) warn("Centre", null, `${C.businessType}: not given. Ask Leo's accountant before the first balance sheet.`);
  if (!text(answer(C.name))) err("Centre", null, `${C.name}: required (printed on every invoice).`);
  if (!text(answer(C.bankName)) || !text(answer(C.accountNumber))) warn("Centre", null, "Bank details are blank, so invoices will not show where to pay.");
  const centre: Plan["centre"] = {
    name: text(answer(C.name)), tagline: text(answer(C.tagline)), phone: text(answer(C.phone)), email: text(answer(C.email)), address: text(answer(C.address)),
    colour, appName: text(answer(C.appName)), badge, bankName: text(answer(C.bankName)), accountName: text(answer(C.accountName)), accountNumber: text(answer(C.accountNumber)),
    nextInvoice: Number.isInteger(nextInvoice) ? nextInvoice : null, bank: num(C.bank), cashInHand: num(C.cashInHand), capital: num(C.capital),
    staffPreset, idle: intIn(C.idle, 0, 480), attention: intIn(C.attention, 1, 90), parents, channel, invite, auto, wording,
  };
  const startMonth = start && start !== "invalid" ? start : "";

  // Fees
  const fees: Plan["fees"] = [];
  const subjectCodes = new Map<string, string>();
  for (const r of rowsOf(sheets, "Fees", errors)) {
    const subject = text(r.get("Subject")), level = levelOf(r.get("Standard / form")), amount = money(r.get("Monthly fee (RM)"));
    const m = month(r.get("Fee starts from (month, YYYY-MM)")) ?? startMonth;
    let code = text(r.get("Short code (2–4 letters, optional)")).toUpperCase();
    if (!subject) err("Fees", r.row, "Subject is blank.");
    if (!level) err("Fees", r.row, `Standard / form “${text(r.get("Standard / form"))}” is not one of Standard 1–6, Form 1–5.`);
    if (amount === null || Number.isNaN(amount) || amount < 0) err("Fees", r.row, "Monthly fee must be a number, e.g. 90.");
    if (m === "invalid" || !m) err("Fees", r.row, "Fee start month must be YYYY-MM.");
    if (code && !/^[A-Z0-9_-]{1,20}$/.test(code)) err("Fees", r.row, "Short code: letters and numbers only.");
    const known = [...subjectCodes.entries()].find(([s]) => same(s, subject));
    if (known && code && known[1] && known[1] !== code) err("Fees", r.row, `${subject} already has short code ${known[1]}.`);
    if (!known && subject) subjectCodes.set(subject, code);
    if (known && !code) code = known[1];
    if (subject && level && amount !== null && !Number.isNaN(amount) && m && m !== "invalid") {
      if (fees.some(f => same(f.subject, subject) && f.level === level && f.month === m)) err("Fees", r.row, `${subject} ${level} from ${m} is listed twice.`);
      fees.push({ subject: known ? known[0] : subject, code, level, amount, month: m });
    }
  }
  const feeFor = (subject: string, level: string) => fees.find(f => same(f.subject, subject) && f.level === level);
  const subjectName = (s: string) => fees.find(f => same(f.subject, s))?.subject ?? null;
  if (startMonth) for (const [subject] of subjectCodes) for (const level of new Set(fees.filter(f => f.subject === subject).map(f => f.level))) {
    if (!fees.some(f => f.subject === subject && f.level === level && f.month <= startMonth)) warn("Fees", null, `${subject} ${level} has no fee in force by ${startMonth}.`);
  }

  // Teachers
  const teachers: Plan["teachers"] = [];
  for (const r of rowsOf(sheets, "Teachers", errors)) {
    const name = text(r.get("Teacher name")), payType = text(r.get("Pay type")).toLowerCase();
    const email = text(r.get("Email for their sign-in (optional)")).toLowerCase() || null;
    const mode = payType.startsWith("monthly") || payType === "salary" ? "SALARY" : payType.startsWith("commission") ? "COMMISSION" : null;
    const salary = money(r.get("Monthly salary (RM)"));
    const started = month(r.get("Started teaching here (month, YYYY-MM)")) ?? startMonth;
    if (!name) err("Teachers", r.row, "Teacher name is blank.");
    if (teachers.some(t => same(t.name, name))) err("Teachers", r.row, `${name} is listed twice. Teacher names must be unique.`);
    if (!mode) err("Teachers", r.row, "Pay type must be Monthly salary or Commission.");
    if (mode === "SALARY" && (salary === null || Number.isNaN(salary) || salary <= 0)) err("Teachers", r.row, "Monthly salary is needed for a salaried teacher.");
    if (email && !EMAIL.test(email)) err("Teachers", r.row, `Email “${email}” does not look right.`);
    if (started === "invalid" || !started) err("Teachers", r.row, "Started teaching month must be YYYY-MM.");
    const tags = text(r.get("Subjects they can teach")).split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
    for (const tag of tags) if (!subjectName(tag)) err("Teachers", r.row, `Subject “${tag}” is not on the Fees sheet.`);
    const canBill = yesNo(r.get("May issue monthly invoices for their own students")) ?? false;
    const canSeeUnpaid = yesNo(r.get("May see their own students' unpaid months")) ?? false;
    if ((canBill || canSeeUnpaid) && !email) warn("Teachers", r.row, `${name}: billing permissions need a sign-in email; they are ignored without one.`);
    if (name && mode && started && started !== "invalid") teachers.push({ name, mobile: text(r.get("Mobile")), email, startMonth: started, mode, salary: mode === "SALARY" ? salary ?? 0 : 0,
      tags: tags.map(t => subjectName(t)).filter((t): t is string => Boolean(t)), canBill: canBill && Boolean(email), canSeeUnpaid: canSeeUnpaid && Boolean(email), notes: text(r.get("Notes")) });
  }
  const teacherNamed = (n: string) => teachers.find(t => same(t.name, n)) ?? null;

  // Commission
  const commission: Plan["commission"] = [];
  for (const r of rowsOf(sheets, "Commission", errors)) {
    const teacher = teacherNamed(text(r.get("Teacher"))), subject = subjectName(text(r.get("Subject"))), level = levelOf(r.get("Standard / form"));
    const type = text(r.get("Commission type")).toLowerCase(), value = money(r.get("Amount (% or RM)"));
    const mode = type.startsWith("%") || type.includes("percent") ? "PERCENT" : type.startsWith("rm") ? "FIXED" : null;
    if (!teacher) err("Commission", r.row, `Teacher “${text(r.get("Teacher"))}” is not on the Teachers sheet.`);
    else if (teacher.mode !== "COMMISSION") err("Commission", r.row, `${teacher.name} is paid a monthly salary; commission rows are only for commission teachers.`);
    if (!subject) err("Commission", r.row, `Subject “${text(r.get("Subject"))}” is not on the Fees sheet.`);
    if (!level) err("Commission", r.row, "Standard / form is not one of Standard 1–6, Form 1–5.");
    if (subject && level && !feeFor(subject, level)) err("Commission", r.row, `${subject} ${level} has no fee on the Fees sheet.`);
    if (!mode) err("Commission", r.row, "Commission type must be “% of the fee” or “RM per student”.");
    if (value === null || Number.isNaN(value) || value < 0 || (mode === "PERCENT" && value > 100)) err("Commission", r.row, "Amount must be a number (at most 100 for a percentage).");
    if (teacher && subject && level && commission.some(c => c.teacher === teacher.name && c.subject === subject && c.level === level)) err("Commission", r.row, `${teacher.name}, ${subject} ${level} is listed twice.`);
    if (teacher && subject && level && mode && value !== null && !Number.isNaN(value)) commission.push({ teacher: teacher.name, subject, level, mode, value });
  }

  // Students: the app's own import rules
  const studentRows = rowsOf(sheets, "Students", errors);
  const records = studentRows.map(r => Object.fromEntries(IMPORT_COLUMNS.map(c => [c, r.get(c) instanceof Date ? text(r.get(c)) : r.get(c) ?? ""])));
  const imported = validateImport(records, options.thisYear ?? new Date().getFullYear()).rows;
  const students: Plan["students"] = [];
  imported.forEach((s, i) => {
    const row = studentRows[i].row;
    for (const e of s.errors) err("Students", row, `${s.name || "(no name)"}: ${e}`);
    for (const w of s.warnings) warn("Students", row, `${s.name}: ${w}`);
    const key = studentKey(s.name, s.parentPhone);
    if (students.some(x => x.key === key)) err("Students", row, `${s.name} with mobile ${s.parentPhone} is listed twice.`);
    if (!s.errors.length) students.push({ ...s, line: row, key });
  });
  const studentFor = (sheet: string, row: number, name: Cell, mobile: Cell) => {
    const key = studentKey(text(name), text(mobile));
    if (!students.some(s => s.key === key)) { err(sheet, row, `${text(name)} (${text(mobile)}) is not on the Students sheet with that exact name and mobile.`); return null; }
    return key;
  };

  // Subjects (enrolments + who teaches them)
  const enrolments: Plan["enrolments"] = [];
  for (const r of rowsOf(sheets, "Subjects", errors)) {
    const key = studentFor("Subjects", r.row, r.get("Student name"), r.get("Parent mobile"));
    const subject = subjectName(text(r.get("Subject"))), level = levelOf(r.get("Standard / form")), teacher = teacherNamed(text(r.get("Teacher")));
    const m = month(r.get("Started in (month, YYYY-MM)")) ?? startMonth;
    const special = money(r.get("Pays a different monthly fee (RM, only if not the Fees amount)"));
    if (!subject) err("Subjects", r.row, `Subject “${text(r.get("Subject"))}” is not on the Fees sheet.`);
    if (!level) err("Subjects", r.row, "Standard / form is not one of Standard 1–6, Form 1–5.");
    if (subject && level && !feeFor(subject, level)) err("Subjects", r.row, `${subject} ${level} has no fee on the Fees sheet.`);
    if (!teacher) err("Subjects", r.row, `Teacher “${text(r.get("Teacher"))}” is not on the Teachers sheet.`);
    if (m === "invalid" || !m) err("Subjects", r.row, "Started-in month must be YYYY-MM.");
    if (special !== null) {
      if (Number.isNaN(special)) err("Subjects", r.row, "Special fee must be a number.");
      else if (!options.acceptStandardFees) err("Subjects", r.row, `Special fee RM ${special} for ${text(r.get("Student name"))} (${subject} ${level}): the system bills the standard fee. Agree how to handle it, then clear the cell or load with --accept-standard-fees.`);
      else warn("Subjects", r.row, `Special fee RM ${special} ignored: ${text(r.get("Student name"))} will be billed the standard fee for ${subject} ${level}.`);
    }
    if (key && subject && enrolments.some(e => e.studentKey === key && same(e.subject, subject))) err("Subjects", r.row, `${text(r.get("Student name"))} has ${subject} twice.`);
    if (key && subject && level && teacher && m && m !== "invalid") {
      if (teacher.mode === "COMMISSION" && !commission.some(c => c.teacher === teacher.name && c.subject === subject && c.level === level)) warn("Subjects", r.row, `${teacher.name} has no commission rate for ${subject} ${level}; their pay will be flagged until one is set.`);
      enrolments.push({ studentKey: key, subject, level, month: m, teacher: teacher.name, specialFee: special !== null && !Number.isNaN(special) ? special : null, row: r.row });
    }
  }

  // Money on the start date
  const unpaid: Plan["unpaid"] = [];
  for (const r of rowsOf(sheets, "Unpaid before start", errors)) {
    const key = studentFor("Unpaid before start", r.row, r.get("Student name"), r.get("Parent mobile"));
    const m = month(r.get("Month the fee was for (YYYY-MM)")), amount = money(r.get("Amount still owed (RM)"));
    if (!m || m === "invalid") err("Unpaid before start", r.row, "Month must be YYYY-MM.");
    else if (startMonth && m >= startMonth) err("Unpaid before start", r.row, `${m} is not before the start month ${startMonth}; the new system bills it.`);
    if (amount === null || Number.isNaN(amount) || amount <= 0) err("Unpaid before start", r.row, "Amount still owed must be more than 0.");
    if (key && m && unpaid.some(u => u.studentKey === key && u.month === m)) err("Unpaid before start", r.row, `This student's ${m} is listed twice; add the amounts into one row.`);
    if (key && m && m !== "invalid" && amount && !Number.isNaN(amount) && amount > 0) unpaid.push({ studentKey: key, month: m, amount, note: text(r.get("Note")) });
  }
  const prepaid: Plan["prepaid"] = [];
  for (const r of rowsOf(sheets, "Paid in advance", errors)) {
    const key = studentFor("Paid in advance", r.row, r.get("Student name"), r.get("Parent mobile"));
    const amount = money(r.get("Amount paid in advance (RM)"));
    if (amount === null || Number.isNaN(amount) || amount <= 0) err("Paid in advance", r.row, "Amount must be more than 0.");
    if (key && unpaid.some(u => u.studentKey === key)) warn("Paid in advance", r.row, "This student also owes fees on Unpaid before start. Check the two are not the same money.");
    if (key && amount && !Number.isNaN(amount) && amount > 0) prepaid.push({ studentKey: key, amount, note: text(r.get("Note")) });
  }
  const teacherMoney: Plan["teacherMoney"] = [];
  for (const r of rowsOf(sheets, "Teacher money", errors)) {
    const teacher = teacherNamed(text(r.get("Teacher")));
    const held = money(r.get("Parents' money the teacher still holds (RM)")) ?? 0, owed = money(r.get("Pay still owed to the teacher (RM)")) ?? 0;
    const monthText = text(r.get("For which month(s)")), m = month(r.get("For which month(s)"));
    if (!teacher) err("Teacher money", r.row, `Teacher “${text(r.get("Teacher"))}” is not on the Teachers sheet.`);
    if (Number.isNaN(held) || held < 0 || Number.isNaN(owed) || owed < 0) err("Teacher money", r.row, "Amounts must be numbers.");
    if (owed > 0 && (!m || m === "invalid")) err("Teacher money", r.row, monthText ? `“${monthText}”: one month per row (YYYY-MM). Use a new row for each month owed.` : "Write the month the unpaid pay is for (YYYY-MM).");
    else if (owed > 0 && m && startMonth && m >= startMonth) err("Teacher money", r.row, `${m} is not before the start month; the new system works out that pay.`);
    if (teacher && owed > 0 && m && teacherMoney.some(t => t.teacher === teacher.name && t.month === m && t.owed > 0)) err("Teacher money", r.row, `${teacher.name}'s pay for ${m} is listed twice.`);
    if (teacher && !Number.isNaN(held) && !Number.isNaN(owed) && (held > 0 || owed > 0)) teacherMoney.push({ teacher: teacher.name, held, owed, month: owed > 0 && m && m !== "invalid" ? m : null, note: text(r.get("Note")) });
  }

  // Staff, extra charges, expense categories
  const staff: Plan["staff"] = [];
  for (const r of rowsOf(sheets, "Staff", errors)) {
    const name = text(r.get("Name")), email = text(r.get("Email for sign-in")).toLowerCase(), role = text(r.get("Role")).toLowerCase();
    if (!name) err("Staff", r.row, "Name is blank.");
    if (!EMAIL.test(email)) err("Staff", r.row, `Email “${email}” does not look right.`);
    if (role !== "owner" && role !== "staff") err("Staff", r.row, "Role must be Owner or Staff.");
    if (name && EMAIL.test(email) && (role === "owner" || role === "staff")) staff.push({ name, email, role: role === "owner" ? "OWNER" : "STAFF" });
  }
  const emails = [...staff.map(s => s.email), ...teachers.flatMap(t => t.email ? [t.email] : [])];
  for (const e of new Set(emails)) if (emails.filter(x => x === e).length > 1) err("Staff", null, `Email ${e} is used twice (Staff and Teachers together). Each sign-in needs its own email.`);
  if (!staff.some(s => s.role === "OWNER")) warn("Staff", null, "No Owner listed. The existing owner account stays the only owner.");

  const extras: Plan["extras"] = [];
  for (const r of rowsOf(sheets, "Extra charges", errors)) {
    const description = text(r.get("Item")), price = money(r.get("Usual price (RM)"));
    if (!description) err("Extra charges", r.row, "Item is blank.");
    if (price === null || Number.isNaN(price) || price < 0) err("Extra charges", r.row, "Usual price must be a number.");
    if (description && extras.some(x => same(x.description, description))) err("Extra charges", r.row, `${description} is listed twice.`);
    if (description && price !== null && !Number.isNaN(price) && price >= 0) extras.push({ description, price, label: text(r.get("How the price shows on the invoice (optional)")) || null });
  }
  const categories: string[] = [];
  for (const r of rowsOf(sheets, "Expense categories", errors)) {
    const name = text(r.get("Category"));
    if (categories.some(c => same(c, name))) err("Expense categories", r.row, `${name} is listed twice.`);
    else categories.push(name);
  }
  if (!fees.length) err("Fees", null, "No fees: nothing can be billed.");
  if (!students.length) err("Students", null, "No students.");

  const plan: Plan = { start: startMonth, centre, fees, teachers, commission, students, enrolments, unpaid, prepaid, teacherMoney, staff, extras, categories };
  return { plan, errors, warnings, businessType, logoNote: text(answer(C.logo)) };
}
