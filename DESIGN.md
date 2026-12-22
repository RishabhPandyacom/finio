---
version: alpha
name: Finio (Mercury base)
description: A fintech system that moves between a deep ink-violet night world and a pale near-white light world, held together by one confident indigo action pill, soft translucent secondary pills, gently rounded cards and a quiet sans set at light weights. Finio layers engraved banknote art and a graph-paper grid on top.

colors:
  primary: "#5266eb"
  on-primary: "#ffffff"
  periwinkle: "#9cb4e8"
  canvas: "#fbfcfd"
  surface: "#ffffff"
  surface-tint: "#fbfbff"
  lavender: "#edecfb"
  night: "#171721"
  night-raised: "#1e1e2a"
  ink: "#28253b"
  ink-secondary: "#554e7b"
  on-dark: "#ededf3"
  fog: "#c3c3cc"
  slate: "#70707d"

typography:
  display: { fontFamily: Inter Variable, fontSize: 52px, fontWeight: 480, lineHeight: 1.1 }
  stat: { fontFamily: Inter Variable, fontSize: 60px, fontWeight: 480, lineHeight: 1.1 }
  heading-1: { fontFamily: Inter Variable, fontSize: 42px, fontWeight: 480, lineHeight: 1.15 }
  heading-2: { fontFamily: Inter Variable, fontSize: 28px, fontWeight: 480, lineHeight: 1.2 }
  lead: { fontFamily: Inter Variable, fontSize: 24px, fontWeight: 480, lineHeight: 1.25 }
  body-lg: { fontFamily: Inter Variable, fontSize: 18px, fontWeight: 380, lineHeight: 1.45 }
  body: { fontFamily: Inter Variable, fontSize: 16px, fontWeight: 400, lineHeight: 1.5 }
  ui: { fontFamily: Inter Variable, fontSize: 15px, fontWeight: 440, lineHeight: 1.2 }
  ui-sm: { fontFamily: Inter Variable, fontSize: 13.5px, fontWeight: 440, lineHeight: 1.2 }
  eyebrow: { fontFamily: Inter Variable, fontSize: 12.5px, fontWeight: 520, letterSpacing: 0.08em }
  legal: { fontFamily: Inter Variable, fontSize: 12px, fontWeight: 400, lineHeight: 1.45 }

rounded: { xs: 4px, sm: 8px, md: 12px, lg: 16px, xl: 32px, pill: 40px, full: 9999px }
spacing: { xs: 8px, sm: 12px, md: 16px, lg: 20px, xl: 24px, xxl: 32px, huge: 40px, section: 80px, section-lg: 128px }
---

## Overview

Finio feels like a private bank that happens to be software: quiet, precise, slightly nocturnal. The marketing pages move between the night world (`night` #171721) and the light world (`canvas` #fbfcfd). The app itself is light by default with a dark twin. One colour carries actions: Mercury Indigo (`primary` #5266eb). Everything else that is clickable is a soft translucent capsule.

Finio adds two things on top of the Mercury base:

1. **Graph paper.** A faint 48px grid (`lavender` lines on light, `night-raised` lines on dark) sits behind heroes and empty states. It signals "worked out on paper": precise, technical.
2. **Engraved money.** Illustrations are isometric stacks of banknotes with fine-line engraving, drawn in a deep money-green ink (`#173528`, mid `#21503a`) with a gold strap. The portrait is Benjamin Franklin, engraved from the public-domain Duplessis painting. Art is decoration, never a substitute for the product.

## Colors

Mercury's palette is used unchanged. Finio adds data colours that live only inside charts, deltas and status chips, never in chrome:

| Role | Light | Dark |
|---|---|---|
| Income / positive | `#12805c` | `#3ecf9c` |
| Warning | `#b7791f` | `#f0b44c` |
| Danger / over budget | `#d64550` | `#ff7a85` |
| Money ink (illustration) | `#173528` | `#a9c9b4` |
| Gold strap (illustration) | `#d8b158` | `#d8b158` |

Category colours come from a fixed 16-step palette tuned to hold contrast on both canvases.

## Typography

Mercury's custom faces are proprietary. **Inter Variable** is the single substitute for both arcadia and arcadiaDisplay, used at light weights (380 body, 440 UI, 480 headlines). All figures use `font-variant-numeric: tabular-nums`. Hierarchy comes from size and colour, never from bold.

## Layout

8px base unit. Cards pad 24px to 32px. Sections on marketing pages sit 80px to 128px apart. The app shell is a 240px sidebar plus a fluid content column capped at 1240px. Mobile collapses the sidebar into a bottom tab bar.

## Elevation & Depth

Tonal, not shadowed. Cards lift by one step of fill. Only floating layers (menus, dialogs, the command palette) carry a soft stacked shadow at 6 to 12% ink.

## Shapes

Cards 12px, panels 16px, primary pill 32px, secondary pills 40px, avatars and toggles full round. Actions are never square.

## Components

- **Primary button**: indigo pill, white label, one per view.
- **Secondary buttons**: 10% indigo or 10% grey-violet capsule with ink label.
- **Card**: `surface` fill on light, `night-raised` on dark, 12px radius, 1px hairline at 8% ink.
- **Stat**: a 28px to 60px figure in `display` weight over a small muted caption, tabular numerals.
- **Progress**: 8px rounded track, indigo fill; amber past 85%, red past 100%.
- **Chart**: indigo for primary series, periwinkle for comparison, hairline gridlines, no chart borders.

## Do's and Don'ts

### Do
- Use `primary` once per view for the main action.
- Keep weights between 380 and 520.
- Show the product on the first screen of any marketing page.
- Use the engraved illustration as one idea per page.

### Don't
- Don't put status greens or reds in chrome. They belong to data.
- Don't use heavy shadows or hard outlined buttons.
- Don't claim a real banknote design: the illustrated note says "Finio Reserve Note".
