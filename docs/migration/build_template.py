"""Builds Integriti_Jaya_data_template.xlsx: the workbook Leo fills in for the data migration.

The Students sheet uses exactly the columns of the app's Students → Import from Excel,
so it can be uploaded as-is (after the example row is removed); required columns are shown with red headers. The other sheets are
loaded by a one-off script. Run: python3 build_template.py

Coverage: every item the system stores is either collected here or listed under "Not carried over" on the first tab
(see MIGRATION_COVERAGE.md beside this file). Keep the two in step when the data model changes.
"""
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.comments import Comment

F = "Arial"
HEAD = Font(name=F, bold=True, color="FFFFFF", size=10)
HEADFILL = PatternFill("solid", fgColor="111111")
REQFILL = PatternFill("solid", fgColor="D71920")     # header of a column that must be filled
FILL = PatternFill("solid", fgColor="FFF2A8")        # cells Leo fills in
EXFONT = Font(name=F, italic=True, color="777777", size=10)
BODY = Font(name=F, size=10)
thin = Side(style="thin", color="D0D0D0")
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)
ROWS = 400  # fill-in rows per sheet

LEVELS = [f"Standard {i}" for i in range(1, 7)] + [f"Form {i}" for i in range(1, 6)]
STATUS = ["New", "Active", "Temporary stop", "Inactive", "Withdrawn", "Graduated", "Transferred", "Registered, never attended"]
MARKETING = ["Marketing allowed", "Marketing not allowed", "Opted out", "Invalid contact", "Do not contact"]

wb = Workbook()


def sheet(title, headers, widths, example, required=(), notes=None):
    ws = wb.create_sheet(title)
    ws.append(headers)  # exact names: the Students sheet must match the app importer
    for c in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=c)
        cell.font, cell.border = HEAD, BOX
        cell.fill = REQFILL if headers[c - 1] in required else HEADFILL
        cell.alignment = Alignment(wrap_text=True, vertical="center")
        ws.column_dimensions[cell.column_letter].width = widths[c - 1]
    ws.row_dimensions[1].height = 34
    ws.append(example)
    for c in range(1, len(headers) + 1):
        cell = ws.cell(row=2, column=c)
        cell.font, cell.border, cell.number_format = EXFONT, BOX, "@"
    for r in range(3, ROWS + 3):
        for c in range(1, len(headers) + 1):
            cell = ws.cell(row=r, column=c)
            cell.fill, cell.font, cell.border, cell.number_format = FILL, BODY, BOX, "@"
    ws.freeze_panes = "A3"
    for col, text in (notes or {}).items():
        ws[f"{col}1"].comment = Comment(text, "3R Strategy Lab")
    return ws


def dropdown(ws, col, formula, msg="Pick a value from the dropdown list."):
    dv = DataValidation(type="list", formula1=formula, allow_blank=True, showErrorMessage=True,
                        errorTitle="Please choose from the list", error=msg)
    ws.add_data_validation(dv)
    dv.add(f"{col}3:{col}{ROWS + 2}")


# Hidden lists for the dropdowns
L = wb.active
L.title = "Lists"
YESNO = ["Yes", "No"]
PRESETS = ["Front desk", "Front desk + finance", "Records only", "We'll choose with 3R"]
for col, (title, values) in zip("ABCDEFGHI", [
    ("Standard / form", LEVELS), ("Status", STATUS), ("Marketing permission", MARKETING),
    ("Gender", ["Male", "Female"]), ("Pay type", ["Monthly salary", "Commission"]),
    ("Commission type", ["% of the fee", "RM per student"]), ("Yes / No", YESNO),
    ("Role", ["Owner", "Staff"]), ("Staff access", PRESETS)]):
    L[f"{col}1"] = title
    for i, v in enumerate(values, 2):
        L[f"{col}{i}"] = v

# 1. Students: the exact columns of the app's Import from Excel (asterisks are stripped before upload)
stu = sheet("Students",
    ["Student name", "Chinese name", "Birth year", "Date of birth", "Gender", "School", "Standard / form", "Parent name",
     "Parent mobile", "Parent email", "Telegram", "Address", "Registration date", "Status", "Marketing permission", "Notes"],
    [24, 14, 11, 14, 10, 22, 15, 22, 16, 24, 14, 30, 16, 16, 22, 34],
    ["Tan Wei Ming", "陈伟明", "2013", "2013-05-14", "Male", "SJK(C) Contoh", "Standard 6", "Tan Ah Kow", "012-345 6789",
     "", "", "", "2025-01-06", "Active", "Marketing allowed", "EXAMPLE ROW: leave it, we remove it"],
    required=("Student name", "Birth year", "Parent name", "Parent mobile"),
    notes={"C": "Four digits, e.g. 2013.", "D": "Optional. Write as 2013-05-14.",
           "I": "Brothers and sisters must have exactly the same parent mobile: that's how families are grouped.",
           "M": "The date they first joined, e.g. 2025-01-06. Blank = the day we load the data.",
           "N": "Blank = Active. For a student who left, pick their status and write the date they left in Notes.",
           "O": "May we send them promotions? Blank = Marketing not allowed.",
           "P": "Anything staff should know. If the student has an ID in your old records, write it here (e.g. Old ID: A123); the system gives new IDs S0001, S0002…. A second parent's name and mobile can go here too."})
dropdown(stu, "E", "=Lists!$D$2:$D$3")
dropdown(stu, "G", "=Lists!$A$2:$A$12")
dropdown(stu, "N", "=Lists!$B$2:$B$9")
dropdown(stu, "O", "=Lists!$C$2:$C$6")

# 2. Subjects each student takes now, and who teaches it
sub = sheet("Subjects",
    ["Student name", "Parent mobile", "Subject", "Standard / form", "Started in (month, YYYY-MM)", "Teacher",
     "Pays a different monthly fee (RM, only if not the Fees amount)"],
    [24, 16, 22, 15, 18, 24, 26],
    ["Tan Wei Ming", "012-345 6789", "Mathematics", "Standard 6", "2025-01", "Cikgu Lim", ""],
    required=("Student name", "Parent mobile", "Subject", "Standard / form", "Teacher"),
    notes={"A": "One row per subject: a student with 3 subjects has 3 rows. Write the name exactly as on the Students sheet.",
           "C": "Pick from the Fees sheet, so fill the Fees sheet first.", "F": "Pick from the Teachers sheet, so fill it first.",
           "G": "Leave blank for the normal fee. Only for a student on a special rate (sibling discount, old rate, scholarship): write what they really pay. The system bills the standard fee, so we agree how to handle each one before loading."})
dropdown(sub, "C", "=Fees!$A$3:$A$402", "Add the subject to the Fees sheet first, then pick it here.")
dropdown(sub, "D", "=Lists!$A$2:$A$12")
dropdown(sub, "F", "=Teachers!$A$3:$A$402", "Add the teacher to the Teachers sheet first, then pick them here.")

# 3. Teachers
tea = sheet("Teachers",
    ["Teacher name", "Mobile", "Email for their sign-in (optional)", "Started teaching here (month, YYYY-MM)", "Pay type",
     "Monthly salary (RM)", "Subjects they can teach", "May issue monthly invoices for their own students",
     "May see their own students' unpaid months", "Notes"],
    [24, 16, 28, 20, 16, 16, 30, 22, 22, 30],
    ["Cikgu Lim", "012-555 0101", "lim@example.com", "2024-03", "Commission", "", "Mathematics, Science", "No", "Yes", "EXAMPLE ROW"],
    required=("Teacher name", "Pay type"),
    notes={"C": "Only if the teacher should sign in to mark attendance and see their pay.",
           "E": "Monthly salary, or Commission (then fill the Commission sheet).", "F": "Only for Monthly salary.",
           "G": "Every subject they are able to teach, even ones with no students yet, separated by commas. Used when assigning students.",
           "H": "Only for teachers with a sign-in. Yes = they can issue monthly invoices (with extra charges) for the students assigned to them. Blank = No.",
           "I": "Only for teachers with a sign-in. Yes = they can see which months their students still owe. Blank = No."})
dropdown(tea, "E", "=Lists!$E$2:$E$3")
dropdown(tea, "H", "=Lists!$G$2:$G$3")
dropdown(tea, "I", "=Lists!$G$2:$G$3")

# 4. Commission rates
com = sheet("Commission",
    ["Teacher", "Subject", "Standard / form", "Commission type", "Amount (% or RM)"],
    [24, 22, 15, 18, 16],
    ["Cikgu Lim", "Mathematics", "Standard 6", "% of the fee", "40"],
    required=("Teacher", "Subject", "Standard / form", "Commission type", "Amount (% or RM)"),
    notes={"A": "Only teachers paid by commission. One row per subject and level they teach.",
           "E": "40 means 40% of the monthly fee, or RM 40 per student."})
dropdown(com, "A", "=Teachers!$A$3:$A$402")
dropdown(com, "B", "=Fees!$A$3:$A$402")
dropdown(com, "C", "=Lists!$A$2:$A$12")
dropdown(com, "D", "=Lists!$F$2:$F$3")

# 5. Fees
fee = sheet("Fees",
    ["Subject", "Short code (2–4 letters, optional)", "Standard / form", "Monthly fee (RM)", "Fee starts from (month, YYYY-MM)"],
    [22, 16, 15, 16, 20],
    ["Mathematics", "MATH", "Standard 6", "90", "2026-01"],
    required=("Subject", "Standard / form", "Monthly fee (RM)"),
    notes={"A": "One row per subject AND level: Mathematics Standard 6 and Mathematics Form 1 are two rows. If a fee is already decided to change on a later date, add another row with the new fee and the month it starts.",
           "B": "Shown on small labels, e.g. BM, BC, BI, MATH."})
dropdown(fee, "C", "=Lists!$A$2:$A$12")

# 6. Unpaid before start (opening balances)
sheet("Unpaid before start",
    ["Student name", "Parent mobile", "Month the fee was for (YYYY-MM)", "Amount still owed (RM)", "Note"],
    [24, 16, 22, 18, 34],
    ["Tan Wei Ming", "012-345 6789", "2026-10", "90", "EXAMPLE ROW"],
    required=("Student name", "Parent mobile", "Month the fee was for (YYYY-MM)", "Amount still owed (RM)"),
    notes={"A": "Leave this sheet empty if every family starts at zero.",
           "D": "What is still owed for that month, not the full fee if they paid part."})

# 7. Paid in advance (student credit on the start date)
sheet("Paid in advance",
    ["Student name", "Parent mobile", "Amount paid in advance (RM)", "Note"],
    [24, 16, 22, 40],
    ["Tan Wei Ming", "012-345 6789", "180", "EXAMPLE ROW: paid December early"],
    required=("Student name", "Parent mobile", "Amount paid in advance (RM)"),
    notes={"A": "Money a family has already paid for months not billed yet. It is used up automatically when the next invoices are issued. Leave empty if none.",
           "C": "Only money not yet used for any fee. Do not repeat it on Unpaid before start."})

# 8. Teachers: money held and pay still owed on the start date
sheet("Teacher money",
    ["Teacher", "Parents' money the teacher still holds (RM)", "Pay still owed to the teacher (RM)", "For which month(s)", "Note"],
    [24, 24, 22, 22, 34],
    ["Cikgu Lim", "250", "1200", "2026-10", "EXAMPLE ROW"],
    required=("Teacher",),
    notes={"B": "Fees parents paid to the teacher in class that the teacher has not handed to the centre yet. Blank = none.",
           "C": "Pay earned before the start date but not paid yet. Blank = none.",
           "D": "The month the unpaid pay is for, e.g. 2026-10. One month per row: if two months are owed, use two rows (leave the held money on one row only)."})
dropdown(wb["Teacher money"], "A", "=Teachers!$A$3:$A$402")

# 9. Staff who sign in
staff = sheet("Staff",
    ["Name", "Email for sign-in", "Role", "Note"],
    [24, 30, 12, 34],
    ["Nur Liyana", "office@example.com", "Staff", "EXAMPLE ROW"],
    required=("Name", "Email for sign-in", "Role"),
    notes={"B": "Each person signs in with their own email. Passwords are never written here: we send each person a link to set their own.",
           "C": "Owner = can do everything, including settings and staff access. Staff = what the centre allows on the Centre sheet. Teachers go on the Teachers sheet, not here."})
dropdown(staff, "C", "=Lists!$H$2:$H$3")

# 10. Extra charges (one-off items added to invoices)
sheet("Extra charges",
    ["Item", "Usual price (RM)", "How the price shows on the invoice (optional)"],
    [30, 16, 30],
    ["Registration fee", "50", "RM 50"],
    required=("Item", "Usual price (RM)"),
    notes={"A": "Items staff add to an invoice besides subject fees, e.g. registration fee, workbook, exam papers, holiday class.",
           "C": "Usually leave blank. Only if the invoice should show something like 'RM 120 per term'."})

# 11. Expense categories
sheet("Expense categories",
    ["Category"],
    [34],
    ["Rent"],
    required=("Category",),
    notes={"A": "How you group the centre's spending: rent, utilities, internet, printing, stationery, advertising, maintenance, software, insurance… Teacher pay is not an expense category: it comes from Teachers."})

# 12. Centre settings and money on the start date (one answer per row)
c = wb.create_sheet("Centre")
c.sheet_view.showGridLines = False
for col, w in (("A", 4), ("B", 44), ("C", 40), ("D", 60)):
    c.column_dimensions[col].width = w
for col, text in (("B", "Item"), ("C", "Your answer"), ("D", "What it is for")):
    cell = c[f"{col}2"]
    cell.value, cell.font, cell.fill, cell.border = text, HEAD, HEADFILL, BOX
CENTRE = [
    ("Start", None, None),
    ("First month billed in the new system (YYYY-MM)", "2026-12", "Everything before this month stays in your old records; the sheets above give the balances on this date. Starting on the 1st of a month is easiest."),
    ("Business type", "Sole proprietor / Partnership / Sdn Bhd", "For the accounts (balance sheet) and your accountant."),
    ("Your centre", None, None),
    ("Centre name (as on invoices)", "Pusat Tuisyen Integriti Jaya", "Printed on every invoice and receipt."),
    ("Short line under the name (optional)", "Standard 1 to Form 5 tuition", "Printed under the name."),
    ("Phone", "", "Printed on invoices."),
    ("Email", "", "Printed on invoices."),
    ("Address", "", "Printed on invoices."),
    ("Logo", "Send the image file separately", "PNG or JPG, square works best, under 2 MB."),
    ("Brand colour (optional)", "e.g. #147D72", "Colour of lines and headings on invoices."),
    ("Name shown in the app's menu (optional)", "", "Blank = the centre name."),
    ("Two-letter badge (optional)", "e.g. IJ", "Shown beside the name in the menu."),
    ("Bank details printed on invoices", None, None),
    ("Bank name", "", "Parents pay into this account."),
    ("Account name", "", ""),
    ("Account number", "", ""),
    ("Numbering", None, None),
    ("Next invoice number", "e.g. 1 or 2401", "Blank = start at 1. Write your next number to carry on from your old invoices."),
    ("Receipt numbers", "Start at R-00001 / We need to carry on from ____", "Receipts start at R-00001 unless you tell us otherwise."),
    ("Money on the start date (for the accounts)", None, None),
    ("Bank balance on the start date (RM)", "", "From the bank statement on the start date."),
    ("Cash in hand on the start date (RM)", "", "Cash kept at the centre (petty cash), not in the bank."),
    ("Owner capital (RM, optional)", "", "Only if your accountant keeps it separately. Blank = the balancing figure."),
    ("Staff and safety", None, None),
    ("What staff may do", "Front desk / Front desk + finance / Records only", "All staff share one set of permissions; the owner can change it any time."),
    ("Sign out after how many idle minutes", "30", "0 = never. 30 is the default."),
    ("Flag unpaid invoices due within how many days", "7", "Shown as 'needs attention' for follow-up. 7 is the default."),
    ("Parents online", None, None),
    ("Parents can view invoices and receipts at /parents", "Yes / No", "Parents use their mobile number and a child's student ID."),
    ("Telegram announcements", None, None),
    ("Telegram channel", "@yourcentre or 'private'", "The channel parents join. Create the bot and channel first (we'll guide you)."),
    ("Channel invite link", "https://t.me/+…", "Shown on the parents page so families can join."),
    ("Announce new monthly invoices automatically", "Yes / No", "One post when the month's invoices are all issued."),
    ("Wording of that post (optional)", "", "Blank = the standard wording. Never include names or amounts."),
]
r = 3
for item, answer, note in CENTRE:
    if answer is None and note is None:
        cell = c[f"B{r}"]
        cell.value, cell.font = item, Font(name=F, bold=True, size=11)
        r += 1
        continue
    c[f"B{r}"], c[f"C{r}"], c[f"D{r}"] = item, None, note
    c[f"B{r}"].font, c[f"D{r}"].font = BODY, Font(name=F, size=9, color="555555")
    c[f"C{r}"].fill, c[f"C{r}"].font, c[f"C{r}"].border, c[f"C{r}"].number_format = FILL, BODY, BOX, "@"
    if answer:
        c[f"C{r}"].comment = Comment(f"Example: {answer}", "3R Strategy Lab")
    for col in "BD":
        c[f"{col}{r}"].alignment = Alignment(wrap_text=True, vertical="top")
    c[f"C{r}"].alignment = Alignment(wrap_text=True, vertical="top")
    r += 1
c["B1"], c["B1"].font = "Your centre, settings and money on the start date", Font(name=F, bold=True, size=14)

# How to fill (first tab)
g = wb.create_sheet("How to fill", 0)
g.sheet_view.showGridLines = False
for col, w in (("A", 3), ("B", 26), ("C", 92)):
    g.column_dimensions[col].width = w
g["B2"] = "Integriti Jaya: your data for the new system"
g["B2"].font = Font(name=F, bold=True, size=16)
g["B3"] = "Fill in the yellow cells on each sheet. Grey rows are examples: leave them, we remove them when we load your data."
g["B4"] = "Red column headers must be filled. Cells with an arrow: pick from the list. Headers with a small red corner have a tip: hover over them."
for c in ("B3", "B4"):
    g[c].font = BODY
steps = [("Sheet", "What to put there"),
         ("1. Centre", "Your centre's details for invoices, bank account, start month, numbering, money in the bank on the start date, and settings."),
         ("2. Fees", "Every subject and level you teach, with its monthly fee. Fill this early: other sheets pick subjects from it."),
         ("3. Teachers", "Every teacher teaching now: how they are paid, what they can teach, and an email if they should sign in."),
         ("4. Commission", "Only for teachers paid by commission: their rate for each subject and level."),
         ("5. Students", "Every current student, one row each, with the parent's name and mobile. Add students who stopped too if you want to keep them for marketing (set Status)."),
         ("6. Subjects", "Each subject a student takes now, and who teaches it. One row per student per subject."),
         ("7. Unpaid before start", "Fees parents still owe from before the start month, one row per student per month. Leave empty if everyone starts at zero."),
         ("8. Paid in advance", "Money families have already paid for months not billed yet. Leave empty if none."),
         ("9. Teacher money", "Parents' money a teacher still holds, and pay still owed to a teacher, on the start date."),
         ("10. Staff", "Office staff and owners who sign in. Teachers go on the Teachers sheet."),
         ("11. Extra charges", "One-off items added to invoices, such as registration fee or workbook, with their usual price."),
         ("12. Expense categories", "How you group the centre's spending.")]
for i, (a, b) in enumerate(steps, 6):
    head = i == 6
    for col, val in (("B", a), ("C", b)):
        cell = g[f"{col}{i}"]
        cell.value = val
        cell.font = HEAD if head else BODY
        if head:
            cell.fill = HEADFILL
        cell.alignment = Alignment(wrap_text=True, vertical="top")
        cell.border = BOX
g["B21"] = "Good to know"
g["B21"].font = Font(name=F, bold=True, size=11)
tips = ["Type names the same way on every sheet. Sheets are matched by student name + parent mobile, and by teacher name.",
        "Brothers and sisters must share the same parent mobile, written the same way (e.g. 012-345 6789).",
        "Months are written YYYY-MM, e.g. 2026-11. Dates are YYYY-MM-DD, e.g. 2025-01-06.",
        "Money is in RM, numbers only (90, not RM90).",
        "Not sure about a row? Fill in what you know and write your question in Notes. We check everything before loading.",
        "Old student IDs: write them in Notes on the Students sheet. The system gives everyone a new ID (S0001…), which parents use on the parents page.",
        "Balances are as at the start of the first month billed in the new system (Centre sheet). Stop taking payments in the old system from that date.",
        "This file has parents' phone numbers and bank details: please send it to us directly, not in a group chat."]
for i, t in enumerate(tips, 22):
    g[f"B{i}"], g[f"C{i}"] = "•", t
    g[f"B{i}"].font = BODY
    g[f"B{i}"].alignment = Alignment(horizontal="right", vertical="top")
    g[f"C{i}"].font = BODY
    g[f"C{i}"].alignment = Alignment(wrap_text=True)
r0 = 22 + len(tips) + 1
g[f"B{r0}"] = "Not carried over"
g[f"B{r0}"].font = Font(name=F, bold=True, size=11)
not_carried = [
    "Past invoices and receipts, and past payments: they stay in your old records. What is still owed or paid in advance carries over through the sheets above.",
    "Past attendance, class records and teacher pay statements: the new system records them from the start month.",
    "Past expenses: the accounts start on the start month. Your accountant keeps the earlier years.",
    "Past status changes (when a student stopped or returned): only each student's status today carries over; write a leaving date in Notes.",
    "Activity and sign-in history from the old system.",
]
for i, t in enumerate(not_carried, r0 + 1):
    g[f"B{i}"], g[f"C{i}"] = "•", t
    g[f"B{i}"].font = BODY
    g[f"B{i}"].alignment = Alignment(horizontal="right", vertical="top")
    g[f"C{i}"].font = BODY
    g[f"C{i}"].alignment = Alignment(wrap_text=True)
k = r0 + len(not_carried) + 2
g[f"B{k}"] = "Yellow = fill in"
g[f"B{k}"].fill, g[f"B{k}"].font = FILL, BODY
g[f"B{k+1}"] = "Grey italic = example"
g[f"B{k+1}"].font = EXFONT
g[f"B{k+2}"] = "Red header = must fill"
g[f"B{k+2}"].fill, g[f"B{k+2}"].font = REQFILL, HEAD

wb._sheets = [wb[n] for n in ["How to fill", "Centre", "Fees", "Teachers", "Commission", "Students", "Subjects", "Unpaid before start",
                               "Paid in advance", "Teacher money", "Staff", "Extra charges", "Expense categories", "Lists"]]
wb["Lists"].sheet_state = "hidden"
wb.active = 0
wb.save("Integriti_Jaya_data_template.xlsx")
print("saved")
