---
name: "Alverri — Living Study Companion"
description: "A calm, atmospheric, learner-first design system with soft 20px floating cards, Space Grotesk headings, Inter body, indigo primary, and warm seasonal accents."
---

## Overview

Alverri is a proactive study and research companion for learners from primary school to university. Rather than feeling like a corporate dashboard or a sterile quiz tool, the interface feels like a calm, living world: an airy light-paper ground with softly elevated 20px rounded cards, generous breathing room, and an illustrated atmospheric header scene that shifts naturally with season, country, weather, and school calendar events.

The visual language balances warmth and clarity. Space Grotesk brings geometric friendliness to headings and node titles, while Inter keeps long-form lessons, citations, and self-reflection prompts effortless to read across ages. Indigo anchors primary actions and focus states, paired with warm amber and terracotta accents that echo sunlight, harmattan dust, and autumn leaves.

## Colors

The palette pairs a deep, trustworthy indigo primary with warm ochre and terracotta accents on a soft, warm-tinted paper ground. Functional status colors (mastered green, developing amber, needs-care coral) remain distinct from brand accents and are always paired with clear text labels or icons so color is never the sole signal.

- **Primary:** Deep indigo for primary actions, active navigation pills, and mastery highlights.
- **Secondary & Tertiary:** Warm amber and sunlit terracotta for seasonal warmth, streaks, and gentle attention cues.
- **Surfaces:** Layered off-white paper tones (`surface`, `surface-container-low`, `surface-container`) with pure white (`surface-container-lowest`) reserved for elevated 20px cards.

```yaml
colors:
  accent: "#D97707"
  success: "#15803D"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  light:
    primary: "#2A14B4"
    on-primary: "#FFFFFF"
    primary-container: "#4338CA"
    on-primary-container: "#FFFFFF"
    primary-soft: "#EEF2FF"
    on-primary-soft: "#2A14B4"
    secondary: "#904D00"
    on-secondary: "#FFFFFF"
    secondary-container: "#FFEDD5"
    on-secondary-container: "#663500"
    tertiary: "#8F3400"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#FFEDE7"
    on-tertiary-container: "#591D00"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F9F8FC"
    on-background: "#1B1B23"
    surface: "#F9F8FC"
    surface-dim: "#E8E5F0"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F4F2FA"
    surface-container: "#EDEAF5"
    surface-container-high: "#E4E1ED"
    on-surface: "#1B1B23"
    on-surface-variant: "#464554"
    outline: "#777586"
    outline-variant: "#D5D2E2"
  dark:
    primary: "#C3C0FF"
    on-primary: "#1F00A4"
    primary-container: "#4338CA"
    on-primary-container: "#FFFFFF"
    primary-soft: "#25224A"
    on-primary-soft: "#E3DFFF"
    secondary: "#FFB77D"
    on-secondary: "#4D2600"
    secondary-container: "#6E3900"
    on-secondary-container: "#FFDCC3"
    tertiary: "#FFB597"
    on-tertiary: "#591D00"
    tertiary-container: "#7D2D00"
    on-tertiary-container: "#FFDBCD"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#13121B"
    on-background: "#E4E1ED"
    surface: "#13121B"
    surface-dim: "#13121B"
    surface-bright: "#393842"
    surface-container-lowest: "#1B1B26"
    surface-container-low: "#1F1E2B"
    surface-container: "#262534"
    surface-container-high: "#302F3F"
    on-surface: "#E4E1ED"
    on-surface-variant: "#C7C4D7"
    outline: "#918FA0"
    outline-variant: "#464554"
```

## Typography

**Space Grotesk** gives headings, course titles, and Knowledge Tree nodes a warm, curious geometric voice. **Inter** handles all body copy, activity descriptions, quiz options, and citations with open counters and clean `tabular-nums` for session durations and mastery percentages. **JetBrains Mono** is reserved for source metadata and technical snippets.

```yaml
typography:
  display-lg:
    fontFamily: "Space Grotesk"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 46px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Space Grotesk"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Space Grotesk"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.25px
  title-lg:
    fontFamily: "Space Grotesk"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.15px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

Designed primarily for a **1440×900 desktop canvas** with a centered max-width container (`1280px`) and generous `32px` outer page margins. The layout uses CSS Grid with `24px` column gutters and `32px` vertical section rhythm so cards breathe without feeling sparse. Younger-learner views increase touch/click target floors (`min-h-[56px]`) and reduce simultaneous columns to lower cognitive load.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 32px
```

## Elevation & Depth

Alverri uses **soft ambient depth** rather than harsh borders or heavy drop shadows. Primary cards sit on `surface-container-lowest` (`#FFFFFF`) lifted off the `surface` (`#F9F8FC`) paper ground with diffused, indigo-tinted ambient shadows (`0 8px 28px -6px rgba(42, 20, 180, 0.06), 0 2px 8px -2px rgba(27, 27, 35, 0.04)`) and a whisper-thin `1px` `outline-variant` hairline at low opacity. Interactive hover lifts cards gently by `2px` without shifting layout.

## Shapes

Generous, friendly curvature defines the living-world feel. All primary content cards, activity tiles, and study panels use a **20px** (`xl`) corner radius, while nested elements step down proportionally (`14px` for inner blocks, `12px` for inputs, `full` pills for navigation capsules and status chips).

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 14px
  lg: 16px
  xl: 20px
  2xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion serves two roles: calm atmospheric life in the seasonal header (drifting harmattan dust, falling snow, swaying palm silhouettes, floating autumn leaves) and crisp, reassuring feedback on learner actions. All animations animate only `transform` and `opacity` (never layout properties), and every scene respects `@media (prefers-reduced-motion: reduce)` as well as an explicit in-app "Calm motion" toggle that pauses continuous ambient drift.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 280ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  ambient-drift:
    duration: 12000ms
    delay: 0ms
    timingFunction: linear
```

## Voice & Content Strategy

- **Tone:** Warm, encouraging, transparent, and non-judgmental. Never label a learner "genius", "slow", or "behind". Explain *why* each activity was chosen in plain language (e.g., *"Chosen because spacing beats cramming—last reviewed 4 days ago"* or *"Worked examples first while you build confidence here"*).
- **Capitalisation:** Sentence case across all headings, buttons, pills, and node labels.
- **Button labels:** Action-oriented verb phrases (*"Start 15 min lesson"*, *"Confirm what Alverri learned"*, *"Make it simpler"*).
- **Numbers & times:** Always `tabular-nums`, e.g., `15 min`, `72%`, `4 of 5 signals`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
