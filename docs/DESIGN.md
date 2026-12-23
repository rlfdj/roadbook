# Design

## Idea

Road signs are designed to be understood at a glance, by someone moving, in bad light. That is also the problem a running app has. Roadbook borrows their system instead of decorating with it.

| Road | In the app |
|---|---|
| Green direction panel | The one session that matters now. A screen has at most one |
| Yellow lane paint | "Now": today, the selected tab, the main action, progress |
| Route-number plates | Session types: E easy, L long, T tempo, I intervals, H hills, F fartlek, R recovery |
| Dashed centre line | Progress through a workout, one dash per part |
| Elevation profile | The 52-week plan as a landscape of weekly distance |

The typeface is Overpass, drawn from the US Highway Gothic road alphabet. One family, with tabular figures for times and distances.

## Tokens

All in the first lines of `src/styles/app.css`.

| Role | Light | Dark |
|---|---|---|
| Ground, sheet | `#E9EDEA`, `#FBFCFA` | `#101513`, `#1A201D` |
| Ink | `#17201C` | `#EEF2EF` |
| Sign | `#00573F` | `#0A5A44` |
| Lane | `#F5BC00` | `#FFC928` |
| Easy, moderate, hard, strength | `#1C6CB0` `#D27A00` `#A81E3A` `#0B8F78` | `#4490D8` `#D2841A` `#D9485A` `#1FA38A` |

The four effort colours were checked by script for contrast and for separation under colour-vision deficiency, once per theme. They never carry meaning alone: every plate also has a letter or symbol, and every status a shape. Dark values are chosen separately, not inverted.

Spacing is 4, 8, 12, 16, 24, 32. Corners are 4 or 6 px. There are no drop shadows.

## Layout

- **Phone:** full-width ruled sheets, like pages of a logbook. Primary actions sit in the lower half; targets are at least 44 px.
- **During a run:** one very large figure, four supporting ones, three buttons. A lock prevents accidental touches.
- **Desktop:** a side rail and one ruled page in two columns.

## Writing

Plain sentences in sentence case. A button says what it does. Empty screens say what will appear and how to start. Problems say what happened and what to do. No slogans, no exclamation marks, no praise for opening the app.

## Audit

Carried out on 23 December 2026 on the production build with 14 weeks of generated training, in both themes, at 390 × 844 and 1440 × 968, plus overflow checks at 320, 375, 430 and 820 px. It was a self-review by the builder, not by an outside designer.

| Banned in the brief | Result |
|---|---|
| Gradients, glows, glass, purple and blue defaults | None visible. The one gradient function in the stylesheet draws the small arrow on select boxes |
| Nested or floating cards, bento grids | None. The desktop view first used separate rounded panels in two columns and looked like a card dashboard; it is now one ruled page |
| Pills and badges as decoration | None. Plates carry a code and are explained in a legend |
| Hero sections, slogans, marketing text | None |
| Emoji or stock icon sets | None. Icons are drawn for the app on one grid |
| Invented figures, placeholder content | None. With no data, charts are replaced by a sentence |
| Decorative charts | Each has a stated value, axis and caption |

Also changed in the audit:

- Two stacked rows of tabs on Progress: the period is now a select next to the chart it controls.
- The check-in chart was broken into fragments on days without an answer: points are now joined and only answered days have a dot.
- "The dark line" in a chart caption was white in the dark theme: reworded.
- Overlapping date labels on time charts: fixed.
- Backup and install reminders could appear together: now one at a time.
- An indented row inside the workout screen: aligned with the rest.
