---
name: "OneSwasth — Clinical Operations"
description: "Calm, low-complexity light-mode design system for independent Indian outpatient clinics."
---

## Overview

OneSwasth is a clinic operations platform built around the philosophy **Digitise the friction, not the doctor**. The interface is calm, structured, and immediately scannable for busy receptionists and time-pressed general practitioners on desktop and tablet screens.

The visual style is **Minimalist Clinical Utility**: crisp neutral grey surfaces, a restrained clinical blue primary accent, subtle green/amber/red status indicators, and generous whitespace with hairline borders instead of heavy shadows or decorative cards.

## Colors

The palette uses a restrained clinical blue (`#004395` / `#1E5BB8`) for primary operational actions and active navigation states, set against clean neutral light surfaces (`#F9F9FF` canvas, `#FFFFFF` cards and tables, `#F3F3FB` subtle containers). Status hues are strictly semantic—used only for doctor availability, visit/appointment states, and system alerts.

- **Primary & Primary Container:** Reserved for primary actions (e.g., *Mark Consulting*, *Add Walk-in*, *Register Patient*) and active navigation indicators.
- **Surfaces & Outlines:** Layered neutral tones (`surface` → `surface-container-low` → `surface-container-lowest`) with subtle `outline-variant` (`#C3C6D4`) borders to separate operational zones without visual noise.
- **Semantic Statuses:** Subtle tinted containers (`success-container`, `warning-container`, `error-container`, `info-container`) paired with high-contrast foreground text for *Available*, *Delayed*, *Temporarily Unavailable / Absent*, *Waiting*, *Consulting*, *Completed*, and *Cancelled*.

```yaml
colors:
  primary: "#004395"
  on-primary: "#FFFFFF"
  primary-container: "#1E5BB8"
  on-primary-container: "#FFFFFF"
  secondary: "#4D5E83"
  on-secondary: "#FFFFFF"
  secondary-container: "#D8E2FF"
  on-secondary-container: "#1E3052"
  surface: "#F9F9FF"
  surface-dim: "#D9D9E2"
  surface-bright: "#FFFFFF"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#F3F3FB"
  surface-container: "#EDEDF6"
  surface-container-high: "#E7E7F0"
  surface-container-highest: "#E1E2EA"
  on-surface: "#191B21"
  on-surface-variant: "#424752"
  outline: "#737783"
  outline-variant: "#C3C6D4"
  inverse-surface: "#2E3037"
  inverse-on-surface: "#F0F0F9"
  success: "#166534"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  warning: "#92400E"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFDAD6"
  on-error-container: "#93000A"
  info: "#1E5BB8"
  on-info: "#FFFFFF"
  info-container: "#D8E2FF"
  on-info-container: "#002E6A"
```

## Typography

**Red Hat Display** anchors page titles and section headings with clear geometric authority, while **Commissioner** handles all operational tables, patient rows, forms, and buttons with high legibility (97.3 legibility score). **Source Code Pro** is used for Visit IDs, queue numbers, timestamps, and phone numbers with `tabular-nums`.

```yaml
typography:
  headline-lg:
    fontFamily: "Red Hat Display"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Red Hat Display"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Commissioner"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Commissioner"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Commissioner"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Commissioner"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

OneSwasth uses a **desktop-first sidebar + workspace layout** (`240px` persistent left navigation rail, collapsible on tablet viewports) with a `12-column` fluid content area. A strict `4px`/`8px` spacing scale keeps tables, patient rows, and action bars aligned and uncluttered.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

OneSwasth uses **Low-contrast outlines** rather than heavy drop shadows. Primary containers sit on `surface-container-lowest` (`#FFFFFF`) with a `1px` `outline-variant` border over the `#F9F9FF` `surface` background. Floating confirmation dialogs, reassignment popovers, and Undo toasts use a subtle ambient shadow alongside a `1px` border.

## Shapes

Clean, restrained corners (`6px`–`8px`) keep the workspace practical and structured. Status pills and availability badges use `full` (`9999px`) radius to distinguish read-only state indicators from rectangular action buttons (`DEFAULT: 8px`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 10px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

Motion is minimal, fast, and strictly functional. Interactive state changes (hover, focus, row selection) resolve in `100ms`. Confirmation modals and Undo snackbars enter smoothly in `200ms` and exit in `150ms`. No decorative loops or pulsing indicators.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, calm, and operational. Labels describe the exact clinic action (*Mark Consulting*, *Reassign Doctor*, *Confirm Arrival*, *Close Clinic Day*) rather than generic verbs (*Submit*, *OK*, *Proceed*).
- **Capitalisation:** Sentence case for table headers, helper text, and alerts; Title Case for navigation items, page titles, and primary action buttons.
- **Terminology:** Strictly preserve OneSwasth domain distinctions—*Patient*, *Appointment*, *Visit*, *Waiting*, *Consulting*, *Completed*, *Cancelled*, *No-show*, and *Follow-up*. Never conflate *Follow-up* with *Appointment*.
- **Error & Stale-data copy:** State clearly when an action failed or queue data is stale, and provide a direct recovery action (*Retry*, *Refresh Queue*).
- **Dates & numbers:** Use Indian clinic conventions (`DD MMM YYYY`, `12-hour` `hh:mm AM/PM`, 10-digit mobile numbers with `+91` or `98XXX XXXXX` formatting, `tabular-nums` on all queue positions and timestamps).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Alert** → `@components/alert.html` — `alert-info`
- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
