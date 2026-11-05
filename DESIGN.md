---
name: "Tuition centre system"
description: "The kedai wall calendar in two-colour print: paper, ink rules, calendar red for what is owed, almanac blue for what you press."
colors:
  paper: "#ffffff"
  surface: "#ffffff"
  surface-soft: "#f4f4f2"
  ink: "#111111"
  rule: "#111111"
  muted: "#555555"
  muted-soft: "#666666"
  hairline: "#e2e2e0"
  border-strong: "#b5b5b2"
  calendar-red: "#d71920"
  almanac-blue: "#1d4fa0"
  almanac-blue-deep: "#163d7c"
  almanac-blue-wash: "#eaf0f9"
  success: "#1f6f3a"
  warning: "#8a5300"
  danger: "#d71920"
  info: "#1d4fa0"
  night-paper: "#121212"
  night-surface: "#171717"
  night-surface-soft: "#222222"
  night-ink: "#f2f2f0"
  night-rule: "#e8e8e4"
  night-muted: "#b0b0ac"
  night-muted-soft: "#a3a3a0"
  night-hairline: "#2e2e2c"
  night-border-strong: "#55554f"
  night-calendar-red: "#ff6b6b"
  night-almanac-blue: "#8fb0ea"
  night-almanac-blue-deep: "#b3caf2"
  night-almanac-blue-wash: "#1c2840"
  night-success: "#5fd08a"
  night-warning: "#fbbf24"
typography:
  display:
    fontFamily: "Archivo, system-ui, -apple-system, Helvetica Neue, Arial, sans-serif"
    fontSize: "56px"
    fontWeight: 800
    lineHeight: 1
    fontVariation: "'wdth' 75"
    fontFeature: "'tnum'"
  money:
    fontFamily: "Archivo, system-ui, -apple-system, Helvetica Neue, Arial, sans-serif"
    fontSize: "40px"
    fontWeight: 800
    lineHeight: 1
    fontVariation: "'wdth' 80"
    fontFeature: "'tnum'"
  headline:
    fontFamily: "Archivo, system-ui, -apple-system, Helvetica Neue, Arial, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Archivo, system-ui, -apple-system, Helvetica Neue, Arial, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "Archivo, system-ui, -apple-system, Helvetica Neue, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Archivo, system-ui, -apple-system, Helvetica Neue, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.08em"
  mono:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
rounded:
  none: "0px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  gutter-phone: "16px"
  gutter-wide: "40px"
components:
  button-primary:
    backgroundColor: "{colors.almanac-blue}"
    textColor: "{colors.paper}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "9px 14px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.almanac-blue-deep}"
    textColor: "{colors.paper}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "9px 12px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-soft}"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "9px 10px"
  counter-search:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "0 16px"
    height: "56px"
  method-option:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "8px 12px"
    height: "40px"
  method-option-selected:
    backgroundColor: "{colors.almanac-blue-wash}"
    textColor: "{colors.almanac-blue-deep}"
  status-pill:
    backgroundColor: "{colors.surface-soft}"
    textColor: "{colors.muted}"
    rounded: "{rounded.none}"
    padding: "5px 8px"
  month-tab:
    backgroundColor: "{colors.calendar-red}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "0 0 0 16px"
    height: "48px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "18px 24px"
---

# Design System: Tuition centre system

## Overview

**Creative North Star: "The Kedai Wall Calendar"**

The system is the free calendar a shop or bank hands out each year, printed in two colours on white paper. The centre's work runs on months, so the interface reads like that calendar: black ink type and printed rules, a red tab naming the month, red on Sundays and on money still owed, and one blue reserved for the things staff press. Depth comes from ruled lines, not from cards floating on a tinted ground.

Density is operator-grade. A front-desk staff member reads the week, finds a family and takes a payment from one screen, so figures are large and condensed, labels are plain, and panels are plain ruled boxes. The Counter (staff home) is the first and fullest expression of the world. Other pages have the shell, tokens, type and square corners but still use inherited card and tile layouts until their own surfaces (Month, Records) are built.

The world is printed, not lit. There are no gradients, glows or soft-shadow cards. Night mode is the same calendar at night (warm dark paper, light ink rules, red and blue lifted to stay readable), set by an explicit theme attribute and never by a media query.

**Key Characteristics:**
- Paper-white ground with ink rules (1px panels, 2px week-strip and page-title rules).
- Two inks with fixed jobs: calendar red for Sundays, money owed and the month tab; almanac blue for actions, focus and links.
- Archivo throughout; condensed weight-800 numerals for days and money.
- Square corners everywhere; the hand circle on an owed month is the one intentional curve.
- Light and night themes from the same token names.

## Colors

A two-ink print palette on white paper. Grey does the quiet work, and the two inks never trade jobs.

### Primary
- **Calendar Red** (calendar-red): the red of a printed Sunday. It is used for Sunday names and numerals in the week strip, every amount still owed (family owes, child still owes, owed month sums, the 2-months-behind list), the counts beside rail links, and the month tab at the top of the rail. It is also the danger/error token, so an error reads as something to fix. Night: night-calendar-red.

### Secondary
- **Almanac Blue** (almanac-blue): the only action colour. It fills primary buttons, draws focus outlines (2px) and the 3px wash halo on large fields, marks selected segments, and is the caret and selection tint. Hover deepens to **Almanac Blue Deep** (almanac-blue-deep), which also colours links. **Almanac Blue Wash** (almanac-blue-wash) is the selected-state fill. In night mode blue lifts (night-almanac-blue) and hover goes lighter, not darker; filled blue controls switch to dark ink text.

### Neutral
- **Paper** (paper / surface): page ground and panel ground. Both are white because panels are drawn by rules, not by tone.
- **Ink** (ink / rule): all primary type and the structural rules (panel outlines, week-strip top rule, page-title rule, search field stroke, rail edge).
- **Muted** (muted): secondary text, meta lines, labels. **Muted Soft** (muted-soft) for tertiary text and icons.
- **Hairline** (hairline): dividers inside a panel (between children, list rows, day cells).
- **Border Strong** (border-strong): strokes on ordinary fields, secondary buttons and segment options.
- **Surface Soft** (surface-soft): table headings, hover rows, the current rail link.
- **Status** (success, warning, info): green for settled or present, amber for waiting or late, info shares almanac blue. Status pills tint their tone at 12–14% over the surface.

### Named Rules
**The Two Inks Rule.** Red and blue never trade jobs. Red means a Sunday, money owed or the month; blue means something you can press or that has focus. A red button or a blue debt is a misprint.

**The Red Is Owed Rule.** On a money figure, red always means still owed. Paid sums stay ink or muted, so owed, paid and part-paid read differently at a glance.

## Typography

**Display Font:** Archivo (variable, width axis loaded) with system-ui, Helvetica Neue, Arial
**Body Font:** Archivo at normal width
**Label/Mono Font:** Geist Mono, kept for identifiers and time stamps only

**Character:** One grotesque in two widths. Condensed and heavy, it prints the calendar's numerals and the money; at normal width, regular and bold, it is the plain operator voice for everything else.

### Hierarchy
- **Display** (800, 56px, line-height 1, width 75%): day numerals in the week strip; 30px on phones. The month tab uses the same cut at 24px with 0.06em tracking.
- **Money** (800, 40px, line-height 1, width 80%): the family-owes figure and the payment-taken figure. Smaller money uses the same cut: child still-owes 20px and the amount field 28px (both at width 85%), and To-settle counts 30px at width 78%.
- **Headline** (700, 28px, -0.01em): page titles, sitting on the 2px ink rule.
- **Title** (700, 15–22px): panel and section headings (family name 22px, Take payment 18px, list headings 15px).
- **Body** (400, 13–14px, 1.5): UI text, rows, notes (notes 12px muted).
- **Label** (700, 12px, 0.08em, uppercase): weekday names on the week strip only, as printed on a calendar.

### Named Rules
**The Calendar Numeral Rule.** Day numbers and money figures that must be read across a counter are Archivo 800 at a condensed width (75–85%) with tabular figures. Words are never condensed.

**The Plain Voice Rule.** Everything that is not a numeral is Archivo at normal width, regular for reading and bold for headings. No second display face.

## Layout

A left rail plus one content column. The rail is 64px collapsed and 256px pinned or hover-expanded, ruled off by a 1px ink line; on phones it stays a 64px icon rail. Content sits in a 1280px frame with a 16px gutter on phones and 40px from 768px.

The page title sits on a 2px ink rule. On the Counter the week strip replaces that rule: a seven-column strip with a 2px ink top rule, 1px ink bottom rule and hairline day dividers. Today is outlined in 2px ink, and each past day shows its takings at the foot of the cell. Below it, the counter search runs full width, then a two-column grid of the main column and a 420px payment column. The grid switches by container width (980px), not viewport. Below that width, payment follows the family slip directly.

Spacing works on a 4px base, mostly 8, 12, 16 and 24px. Panels pad 18–24px, rows pad 10–12px vertically, and sections stack 24px apart. Layouts respond to the content width (container queries) because the rail changes the available width.

## Elevation & Depth

Flat by construction. Panels, the rail and the week are separated by printed rules, not by shadows or tonal steps. A panel is a 1px ink outline on paper; inner divisions are hairlines. The only blur-like effect is the 3px almanac-blue-wash halo on focused large fields, which marks focus, not height. Floating overlays (the inactivity warning) are the one place a shadow is acceptable.

### Named Rules
**The Rule Not Shadow Rule.** Structure is drawn with ink rules: 1px around panels, 2px for the week strip's top and the page title. Panels and the rail carry no box-shadow at rest.

## Shapes

Square print. Every radius token resolves to 0, so buttons, fields, panels, pills, segment options, the month tab and the IJ mark (a 2px ink square) all have sharp corners. The one deliberate curve is the hand circle: an owed month is ringed by a 2px calendar-red ellipse with uneven radii and a -3° tilt, like a date circled in pen. A part-paid month gets a dashed ring.

### Named Rules
**The Square Print Rule.** Corners are 0. The only curve is the hand circle around money owed, and it should look drawn, not like a rounded chip.

## Components

### Buttons
Printed, flat and decisive.
- **Shape:** square (0).
- **Primary:** almanac-blue fill with white text, 600 weight, 13px, at least 40px tall (44px on touch). The Counter's take-payment button is 50px tall at 16px and states the amount ("Take RM 420").
- **Hover / Focus:** hover deepens to almanac-blue-deep; focus is a 2px almanac-blue outline offset 2–3px. Disabled drops to 50% opacity.
- **Secondary:** paper fill, 1px border-strong stroke, ink text; hover fills surface-soft.

### Chips (status pills)
- **Style:** square, 11px 600, 5px 8px, tinted at 12–14% of the tone (success, info, warning, danger) or surface-soft and muted when neutral.
- **State:** tone carries the meaning; pills are labels, not buttons.

### Cards / Containers (panels)
- **Corner Style:** square (0).
- **Background:** paper.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px ink on Counter panels (family slip, Take payment); inner sections divided by hairlines. Lists open on a 1px ink rule and divide rows with hairlines.
- **Internal Padding:** 18–24px.

### Inputs / Fields
- **Style:** square, paper fill, 1px border-strong stroke, 13px, 9px 10px. Selects use a drawn ink chevron (light) or light-ink chevron (night) instead of the native arrow.
- **Focus:** 2px almanac-blue outline. The counter search (56px, 2px ink stroke, 20px text) and the amount field (56px, 1px ink stroke, 28px condensed figure) switch to an almanac-blue border with a 3px wash halo.
- **Error / Disabled:** error is a square box with a 1px danger stroke and danger text; disabled controls drop to 50% opacity.

### Segmented method picker
One tap per counter method. Square options (Cash, DuitNow, Bank transfer, TNG) in a wrapping row with 6px gaps, 40px tall, border-strong stroke. The selected option takes an almanac-blue stroke, wash fill and deep-blue 600 text. Less common methods sit in a square "More…" select that takes the same selected style. The last choice is remembered on the device; Cash is the default.

### Navigation
- **Month tab:** a 48px calendar-red band at the top of the rail with the month in condensed 800 at 24px (e.g. "NOV 2026"; "NOV" when collapsed). In night mode its text is dark.
- **Mark:** the centre's initials in a 32px square with a 2px ink stroke. Branding comes from organisation data.
- **Links:** 13px 500 muted, 38px tall, square. Hover and current page fill surface-soft; the current link turns ink and 700. Waiting counts sit at the right in condensed 800 calendar red with no badge shape.
- **Mobile:** the rail collapses to 64px icons.

### Week strip (signature)
Seven days under a 2px ink rule. Each cell shows an uppercase weekday label, a 56px condensed numeral and what was taken that day ("RM 900 taken", "RM 940 so far", "Nothing taken"). Today gets a 2px ink outline and a "· TODAY" tag on wide screens. Sunday's name and numeral are calendar red. On phones the cells keep all seven days at 30px and drop the takings line; today's total moves beside the search label.

### Family slip (signature)
A 1px ink panel headed by the parent's name (22px 700), phone and child count, with the family-owes figure in 40px condensed calendar red on the right. Each child row lists service months (e.g. "Oct 2026"); owed months are hand-circled in red with their sum in red, and paid months show "RM 270 paid 3 Nov" in muted text. Each child's still-owes figure sits at the right in 20px condensed type, red when owed.

## Do's and Don'ts

### Do:
- **Do** draw structure with ink rules: 1px around panels, 2px for the week strip's top and under page titles.
- **Do** keep calendar red for Sundays, money still owed, rail waiting counts and the month tab (and the danger state).
- **Do** keep almanac blue for primary actions, focus outlines, selected options and links.
- **Do** set day numerals and money in Archivo 800 at a condensed width (75–85%) with tabular figures.
- **Do** keep every corner square (radius 0); ring an owed month with the hand-drawn red ellipse, dashed when part-paid.
- **Do** define night values under the explicit dark theme attribute with the same token names, and give filled blue controls dark ink text in night mode.
- **Do** take the centre's name, initials and logo from organisation data; show no logo until one is uploaded.
- **Do** keep owed, paid and part-paid money visually distinct on every surface that shows it.

### Don't:
- **Don't** use red for buttons, links, decoration or emphasis that is not a Sunday, money owed or an error.
- **Don't** use blue for money states or as a decorative accent.
- **Don't** put box-shadows on panels, the rail or the week strip; floating overlays are the only exception.
- **Don't** round corners or use pill shapes; the hand circle around money owed is the only curve.
- **Don't** mark a day red for a public holiday, or print lunar dates, until a verified source exists; Sundays are always red.
- **Don't** switch themes with a prefers-color-scheme media query; the theme is a stored user choice.
- **Don't** hardcode a client name, initials or logo in a component.
