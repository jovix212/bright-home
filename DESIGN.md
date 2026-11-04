---
name: "Tuition Centre Operations"
description: "Observed UI foundation: configurable teal, neutral surfaces and Geist typography."
colors:
  "background": "#f4f7f9"
  "surface": "#ffffff"
  "surface-soft": "#eef3f6"
  "foreground": "#172b3a"
  "muted": "#586b79"
  "muted-soft": "#5e6d78"
  "border": "#dfe7ec"
  "border-strong": "#b8c7d1"
  "brand": "#147d72"
  "brand-dark": "#0e625a"
  "brand-soft": "#e4f3ef"
  "workspace-active": "#147d6b"
  "workspace-on-active": "#ffffff"
  "success": "#11744f"
  "warning": "#895400"
  "danger": "#b42338"
  "info": "#245fa8"
  "night-background": "#111b24"
  "night-surface": "#192630"
  "night-surface-soft": "#22333f"
  "night-foreground": "#f2f2f0"
  "night-muted": "#a1a1aa"
  "night-muted-soft": "#93a4b0"
  "night-border": "#30434f"
  "night-border-strong": "#526673"
  "night-brand": "#35d3b6"
  "night-brand-dark": "#6ee7d0"
  "night-brand-soft": "#1d3a36"
  "night-workspace-active": "#6ee7d0"
  "night-workspace-on-active": "#102d26"
  "night-success": "#34d399"
  "night-warning": "#fbbf24"
  "night-danger": "#f87171"
  "night-info": "#60a5fa"
typography:
  "headline":
    fontFamily: "var(--font-geist-sans), system-ui, -apple-system, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  "title":
    fontFamily: "var(--font-geist-sans), system-ui, -apple-system, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.4
  "section-title":
    fontFamily: "var(--font-geist-sans), system-ui, -apple-system, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 600
  "body":
    fontFamily: "var(--font-geist-sans), system-ui, -apple-system, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  "control":
    fontFamily: "var(--font-geist-sans), system-ui, -apple-system, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "13px"
  "label":
    fontFamily: "var(--font-geist-sans), system-ui, -apple-system, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "12px"
  "note":
    fontFamily: "var(--font-geist-sans), system-ui, -apple-system, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "12px"
    lineHeight: 1.6
  "identifier":
    fontFamily: "var(--font-geist-mono), ui-monospace, monospace"
    fontSize: "12px"
    lineHeight: "16px"
  "account-outstanding":
    fontFamily: "var(--font-geist-sans), system-ui, -apple-system, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: "36px"
    letterSpacing: "-0.025em"
  "account-fact":
    fontFamily: "var(--font-geist-sans), system-ui, -apple-system, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "18px"
    fontWeight: 600
  "metric-value":
    fontFamily: "var(--font-geist-sans), system-ui, -apple-system, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "clamp(20px, 2vw, 28px)"
    fontWeight: 600
    letterSpacing: "-0.03em"
  "status":
    fontFamily: "var(--font-geist-sans), system-ui, -apple-system, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "11px"
    fontWeight: 500
rounded:
  "control": "8px"
  "navigation-link": "9px"
  "workspace-pill": "999px"
  "full": "calc(infinity * 1px)"
  "metric": "12px"
  "card": "14px"
  "document-list": "16px"
spacing:
  "1": "4px"
  "1.5": "6px"
  "2": "8px"
  "2.5": "10px"
  "3": "12px"
  "3.5": "14px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "7": "28px"
  "8": "32px"
  "10": "40px"
  "12": "48px"
  "control-block": "9px"
components:
  "button-primary":
    backgroundColor: "{colors.brand}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "9px 14px"
    typography: "{typography.control}"
  "button-primary-hover":
    backgroundColor: "{colors.brand-dark}"
  "button-primary-night":
    backgroundColor: "{colors.night-brand}"
    textColor: "{colors.night-workspace-on-active}"
  "button-secondary":
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.control}"
    padding: "9px 12px"
    typography: "{typography.control}"
  "button-secondary-hover":
    backgroundColor: "{colors.surface-soft}"
  "field":
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.control}"
    padding: "9px 10px"
    typography: "{typography.control}"
  "navigation-rail-slot":
    width: "64px"
  "navigation-pinned-slot":
    width: "256px"
  "navigation-pin":
    textColor: "{colors.muted}"
    rounded: "{rounded.control}"
    width: "32px"
    height: "32px"
  "navigation-pin-hover":
    backgroundColor: "{colors.surface-soft}"
    textColor: "{colors.foreground}"
  "navigation-pin-selected":
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-dark}"
  "navigation-pin-night":
    textColor: "{colors.night-muted}"
  "navigation-pin-hover-night":
    backgroundColor: "{colors.night-surface-soft}"
    textColor: "{colors.night-foreground}"
  "navigation-pin-selected-night":
    backgroundColor: "{colors.night-brand-soft}"
    textColor: "{colors.night-brand-dark}"
  "navigation-pin-coarse":
    width: "44px"
    height: "44px"
  "navigation-link":
    textColor: "{colors.muted}"
    rounded: "{rounded.navigation-link}"
    height: "38px"
  "navigation-link-current":
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-dark}"
  "local-tab":
    textColor: "{colors.muted}"
    rounded: "{rounded.control}"
    padding: "10px 14px"
    typography: "{typography.control}"
  "local-tab-current":
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-dark}"
  "document-filter-current":
    rounded: "{rounded.full}"
    backgroundColor: "{colors.foreground}"
    textColor: "{colors.background}"
    padding: "6px 14px"
    typography: "{typography.control}"
  "card":
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
  "account-summary":
    padding: "24px"
  "payment-review":
    typography: "{typography.label}"
---

# Design System: Tuition Centre Operations

## Overview

This document records the implemented UI foundation, extracted on 3 November 2026 from the source reviewed on 2 November. It preserves the incumbent teal accent, blue-neutral surfaces, Geist typography, light and dark themes, compact controls and configurable organisation identity. It is a source record for extending the current interface, not a replacement visual identity.

The UI-01–05 correction review closed F1–F4 with a scoped SHIP verdict. That verdict does not approve the full revamp, a release, finance, payroll or security. The original foundation did not deliver pinned labels or Reports/Settings consolidation. The separate 4 November 2026 UI-09-C SHIP verdict adds optional desktop pinning as documented below; it does not widen that earlier verdict. Reports/Settings consolidation retains its separate A/B records and saved snapshots. UI-09-D and combined UI-09 acceptance remain outstanding; family accounts, cross-student allocation, attendance and parent self-service remain gated.

**Qualitative metadata:** Creative North Star, mood adjectives, aesthetic metaphor, descriptive brand color names and a component-feel phrase are unchosen. They have not been inferred from the code. Elevation below is an observed mechanism, not a confirmed brand philosophy. The public product name remains unconfirmed; the title above follows PRODUCT.md.

**Key Characteristics:**

- Semantic CSS variables carry the light and dark palette.
- Compact horizontal contact details, one outstanding-debt summary and a separate account-activity area establish the implemented account hierarchy.
- Container width governs dense summaries and document rows; wide tables scroll inside their panels.
- Native controls and a native modal dialog support contextual editing; task actions stay explicit.
- Desktop labels are an explicit per-user opt-in: pinned navigation reserves its labelled width, the default rail keeps overlay expansion, and mobile ignores the retained desktop choice.

**Evidence:** `src/app/globals.css` is the palette and operations-primitive source; `src/app/layout.tsx` loads Geist and Geist Mono; `src/components/PageHeader.tsx`, `Sidebar.tsx`, `StudentAccountPanel.tsx`, and `src/components/operations/{ContextEditor,ContextActionForm,StudentPaymentEditor,StudentPaymentForm,BillingViewController}.tsx` establish the implemented patterns. `src/app/(app)/invoices/page.tsx` establishes status filters, badges and available-width document rows. Tailwind expansions below come from the installed `node_modules/tailwindcss/theme.css`, not a replacement scale.

The extraction was checked against all 28 paths in `docs/qa/leo-build-20261102/ui-foundation-source.json`; all hashes matched. Review boundaries and accepted/rejected capture families are in `UI_FOUNDATION_REVIEW_PACKET.md` and `UI_FOUNDATION_FIX_EVIDENCE.md` in the same QA directory. The independent scoped verdict is `../pusat-tuisyen-integriti-jaya/discovery/implementation/reviews/UI01_05_FINISH_VERDICT_20261102.md`. No context, detector, build, database or release action was performed for this documentation.

The C extension was checked before documentation against all 48 paths (3 changed and 45 references) in `docs/qa/leo-build-20261104/ui09-c-source.json`; all hashes matched. Its independent C-only SHIP verdict is `UI09_C_FINISH_REVIEW_20261104.md` in that directory. This bounded documentation pass compared the pin/rail/mobile source with eight relevant accepted images and their DOM/state records; it relies on the complete 76-image finish review for the wider consumer matrix. The extension check in the same directory records pre/post design hashes and limits. No context, detector, build, test, browser or database run was performed for this extension.

## Colors

The palette uses teal for task emphasis and blue-neutral canvas, surfaces, text and borders. Status hues communicate record state rather than introducing secondary brand accents. Token values in frontmatter are normative; the same-named CSS variable in `globals.css` remains the implementation authority.

### Primary

- **Brand teal** (`brand`): primary actions. **Teal hover** (`brand-dark`): primary hover, selected navigation text and account-credit emphasis. Despite its name, this hover token becomes lighter in the dark theme.
- **Soft teal** (`brand-soft`): current local tabs, current sidebar destinations and highlighted invoice allocations.
- **Workspace selection** (`workspace-active`, `workspace-on-active`): the moving Students/Teachers switch and its text. This pair is distinct from the general primary-action pair.

### Neutral

- **Canvas** (`background`), **panel** (`surface`) and **soft panel** (`surface-soft`): page background, working panels, control/table headings and hover surfaces.
- **Main ink** (`foreground`), **secondary text** (`muted`) and **tertiary text** (`muted-soft`): task content, supporting explanation and compact record metadata.
- **Divider** (`border`) and **strong divider** (`border-strong`): panel/table boundaries and field/button strokes.

### Status

`success`, `warning`, `danger` and `info` retain their explicit meanings. Paid and Sent badges use the corresponding status text over a ten-percent tint; Draft uses the divider and secondary text. Receipt-type badges use the info tint. Error messages use danger text and a danger border. The corrected placeholder uses secondary text with full opacity.

### Theme application

The unprefixed frontmatter colors are the default light theme. `night-` is a documentation prefix for each same-named CSS variable under `:root[data-theme="dark"]`; it is not a new runtime variable or a new palette. The attribute is applied on `<html>` before first paint and the user's theme choice is persisted. Do not add a competing color-scheme media query.

Primary controls use white text in light mode and the existing dark teal ink in dark mode. Selected Documents status filters use the inverse canvas/main-ink pair in both themes, with the count inheriting the selected text color. These treatments are separate from the soft-teal local tabs.

No tonal ramp is defined by the source. The sidecar records the existing colors only and deliberately omits synthetic ramps.

## Typography

Geist is the application sans family with the fallback stack in frontmatter. Geist Mono, with its existing monospace fallbacks, appears on document identifiers. The root loads both through `next/font`; no added font dependency or display face is part of this foundation.

- **Headline:** PageHeader uses the frontmatter headline role with a tight line height and modest negative tracking. Its subtitle uses the body role and secondary text.
- **Title:** contextual editor headings use the title role. Card titles use the smaller section-title role; some account-activity headings retain the inherited base size.
- **Body and controls:** ordinary text uses the existing body role; operations fields, buttons and tabs use control size. Operations tables use body size with a line height of (1.5).
- **Labels and notes:** field labels use the label role; notes use the note role. Table headers use label size with semibold weight; status pills use the status role.
- **Amounts:** account debt uses account-outstanding, related facts use account-fact, and existing metric cards use metric-value. Monetary figures use tabular numerals. Identifier size does not create a second general body family.

There is no demonstrated display/hero hierarchy and no single mathematical type-scale rule. Do not infer either from these observed sizes.

## Layout

At desktop widths from (768px), the default icon rail uses navigation-rail-slot (64px). Unpinned expanded navigation uses the existing labelled width (256px) as an overlay, preserving the main pane's left edge and width. An explicit pin reserves navigation-pinned-slot (256px) and reduces the main pane's available width; Unpin restores the rail reservation and leaves navigation expanded as the incumbent overlay. Below (768px), the current rail/drawer behavior retains the rail reservation, hides the pin control and ignores the saved desktop pin without erasing it.

Operations pages are centered, full-width within a maximum (1280px), with a minimum width of zero. Page gutters are (16px), increasing to (40px) at (768px); bottom space is (48px). PageHeader has matching horizontal gutters, top/bottom space of (32px/24px), and narrow/default/wide maximums from the installed Tailwind containers (48rem/64rem/80rem). Its title/actions row wraps with a gap of (16px), while actions wrap with a gap of (8px). Legacy content-width compensation matches the header's padded content box.

The shared spacing vocabulary uses the installed quarter-rem utility scale plus the controls' explicit block padding. Common form/card sections use (16px), (20px) or (24px); the source is not uniformly one density.

- **Contact strip:** flex-wraps its label/value groups; overall gap is (16px), with (12px/28px) between data groups. Long values may wrap rather than widen the page.
- **Account summary:** one column at narrow content widths; at an available container width of (760px), debt and related facts become columns in a (1:1.7) ratio. Related facts auto-fit with a minimum of (140px) or the full available width.
- **Existing metrics:** one/two/four columns at available container thresholds of (460px/920px). These are inherited regression-consumer patterns, not a claim that later Reports work is complete.
- **Form/filter grids:** auto-fit columns with minimums of (240px/200px), bounded by the actual available width; gaps are (16px/12px).
- **Documents:** stacked rows become matching header/row grids only when the list container reaches (880px). Student/Parent retains a minimum column of (160px); identity is not sacrificed to a viewport-only breakpoint.
- **Allocation rows:** invoice context and numeric input use flexible space plus an amount column of (100–130px), separated by (16px).
- **Tables/charts:** horizontal overflow is local. Table cells have minimums of (128px), first cells (160px); charts retain their existing (360px) plot minimum.
- **Context editor:** a full-height right-side native dialog, full width on small screens and capped at (36rem) from (640px). Header/footer are stable flex regions; form fields scroll in the remaining space. This is not a second page inside a dialog.

Coarse-pointer rules increase operations controls to a minimum height of (44px). Existing sidebar links/theme controls also reach (44px) and the workspace switch reaches (50px). The navigation pin uses its compact width/height (32px) on fine pointers; the coarse-pointer variant sets minimum width/height and flex basis to (44px). These source rules do not constitute physical-device verification.

## Elevation & Depth

Working cards use surface tone and one-pixel borders; operations cards have no assigned box shadow. The existing expanded sidebar has a lateral shadow, its workspace thumb has a small shadow, and existing report segments have a small selected-state shadow. There is no source-wide ban on shadows and no confirmed material metaphor. Exact shadow strings live in the sidecar.

Sidebar width/thumb movement uses the existing (240ms) easing curve, labels reveal in (120ms), and workspace content reveals in (160ms). The existing reduced-motion media query removes those transitions and animation. No new motion token or animation has been designed for this documentation.

Printed invoices use their paper treatment and suppress app chrome; report print rules also use light paper and scoped typography. This document describes the application interface rather than redefining the document templates.

## Shapes

Controls and local tabs use the control radius; sidebar destinations use navigation-link, common cards use card, legacy metrics use metric, and Documents lists retain document-list. The workspace switch and document filter/status pills remain fully rounded forms. Native fields and dialogs retain their platform behavior.

Borders distinguish resting controls and panels. Focused operations fields receive a brand outline (2px) with a (1px) offset; operations-page/header links, buttons and summaries receive a brand focus-visible outline (2px) with a (3px) offset. The navigation pin uses the control radius and a brand focus-visible outline (2px) with a (2px) offset. Existing sidebar/filter controls also retain browser focus behavior where no custom focus rule is assigned.

Existing `SearchInput` is a separate incumbent variant: fixed height (40px), rounded corners (12px), and ring-based focus. The compound day/month/year picker uses grouped native selects, the control radius and a focus-within ring. It has not been replaced by a single operations field. These differences are recorded, not silently normalized.

## Components

### Buttons

The primary action uses the brand fill, semibold control text, control radius, a minimum height of (40px), and block/inline padding of (9px/14px). Hover uses the existing hover token. The secondary action uses a surface fill, strong border, normal control text and padding of (9px/12px); hover uses soft surface. Disabled buttons reduce opacity to (0.5) and use a not-allowed cursor. The coarse-pointer minimum applies as described in Layout.

Link-style actions use the hover-brand text token, an underline and an underline offset of (3px). They do not need a second filled-button treatment for the same task.

### Inputs / Fields

Operations fields use a strong one-pixel border, surface fill, control radius and padding of (9px/10px). Labels stack above fields with a gap of (6px). Placeholders use fully opaque secondary text. Validation displays an alert with danger text/border, the control radius and padding of (10px/12px). Error feedback and pending status must remain visible without erasing the draft.

### Cards / Containers

Operations cards use the card radius, a one-pixel divider border and surface fill. The base card adds no padding; the consuming section supplies it. The reusable title row uses semibold section-title text, a bottom divider and padding of (16px/20px). Tables use soft-surface headers and hover rows, with cell padding of (12px/16px). Empty states center supporting text with padding of (32px/20px).

### Navigation

The incumbent sidebar retains its icon rail with overlay expansion by hover on fine pointers, keyboard focus, and the explicit toggle. Main destinations use compact icon/text rows, current-page semantics and the soft-teal selected treatment. Icons are existing inline SVG. The Students/Teachers switch uses a horizontal sliding selection and remembers permitted workspace locations; switching workspace does not change identity or permission. Mobile, keyboard and reduced-motion behavior remain distinct source paths.

The optional Pin navigation / Unpin navigation button appears in the expanded desktop brand row. It uses secondary text at rest, soft surface/main ink on hover and soft teal/hover-brand text when pressed; the same semantic variables resolve through both existing themes. Its `aria-pressed` state and accessible name expose the display choice. Configurable brand copy shrinks and truncates with ellipsis within the existing row. Default is unpinned; only the validated `pinned` value in the user-specific local preference restores the desktop pin. Missing, invalid or unreadable storage defaults to rail; a failed write retains the current explicit choice in component state. Pointer leave, blur, outside clicks and Escape do not clear an explicit desktop pin. The brand button becomes Collapse navigation while pinned and explicitly clears the pin, returning to collapsed rail; Unpin restores the rail reservation with the overlay still open. Toggling the display mode preserves the current task URL, selection and unsaved fields. The preference confers no permission and mobile retains it solely for a later desktop return.

Local tabs use control-sized labels, the control radius and padding of (10px/14px), with a soft-teal current state and horizontal scrolling. Billing's implemented destinations are Monthly billing, Documents and Payments, filtered by the current user's permissions. Documents status filters wrap and use the inverse selected state; they are not the same component as the scrolling local tabs. At the original foundation snapshot, sidebar Reports switching and repeated Settings links remained incumbent behavior pending UI-09; their A/B changes retain separate documentation and acceptance.

### Student account

The account starts with one issued-debt summary and three related facts, followed by Account activity. Credit is a separate figure, not negative fees. Invoice and payment histories remain linked to the student, and Record payment is the primary activity action when permitted. Compact contact details precede the local section tabs; profile-state actions remain secondary. This is a student account, not a family account or a payroll view.

### Contextual editing and payment review

`ContextEditor` uses native `showModal()` for focus containment and an inert background, initially focuses its heading and restores focus to the originating control on close. Only one editor may be active. Dirty closure requests a Keep/Discard decision; pending saves block close, disable the form and expose a status. `ContextActionForm` retains draft values on validation errors and places review, error and submit controls in a non-scrolling footer for editor layouts.

The payment editor has explicit Record payment / Apply existing credit modes. Clicking the current mode is a no-op. Switching an edited draft asks for Keep/Discard, disables Save during that decision and restores focus to the applicable mode control. Amount, invoice allocations, dates, method, fund custody, collecting teacher and optional reference are retained in the implemented form. Review keeps the received/available amount, applied amount, remaining credit and outstanding-after figure separate. The canonical server writers and permission boundaries remain authoritative.

A successful received payment offers its actual receipt link; applying existing credit states that no new cash payment or receipt was created. The sidecar snippets are static visual primitives: they do not simulate a native dialog, save a financial record or implement these workflows.

## Do's and Don'ts

### Do:

- **Do** use the existing semantic CSS variables for interface colors and preserve both theme values.
- **Do** give the current task and its primary action priority over repeated summary tiles.
- **Do** size grids from available content width and keep wide tables inside their scroll containers.
- **Do** preserve the native editor, visible focus, dirty-draft decisions and pending protections.
- **Do** keep issued charges, applied amounts, outstanding debt and unused credit visibly distinct.
- **Do** obtain organisation identity from configurable settings and preserve permission-filtered navigation.
- **Do** preserve the default rail, explicit Pin/Unpin and brand Collapse semantics without granting access or clearing unsaved task state.

### Don't:

- **Don't** replace this incumbent system with a new palette, font package, hardcoded centre identity or invented brand metaphor.
- **Don't** treat a payment-mode click as permission to erase an edited draft.
- **Don't** describe allocating existing credit as a new cash payment or a new receipt.
- **Don't** extend the original foundation or UI-09-C verdict to Reports/Settings consolidation, UI-09-D, whole UI-09, family accounts, attendance or parent self-service.
- **Don't** treat the correction verdict or these static component previews as full-system, accessibility or release approval.
