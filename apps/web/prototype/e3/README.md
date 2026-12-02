# E3 evidence harness

This page mounts the real v3 components (`PriorityScale`, `SinceLastVisit`, `V3Menu`, `V3Status`, `V3References`, `CaseP13`) over the product tokens, so the wave captures measure the same type scale, palette, density and focus ring as the shipped surface. It is evidence tooling, not a second product screen: it composes fixture cards and a detail panel, and it does not boot the assembled app.

`?case=p13` mounts the P13 case frame with the V3_02 example data instead of the Mesa composition.

## Build and capture

```sh
cd apps/web
corepack pnpm exec vite build --config prototype/e3/vite.config.ts
node prototype/e3/capture.mjs
```

The script serves `dist`, opens the page at 1440 × 900, 1024 × 768 and 390 × 844, both themes, opens the card menu, the last-visit list and the case chain menu, opens the case History tab and the case Drawing, walks the keyboard to the priority trigger, applies 200 % zoom, and writes `docs/scratch/faberloom-daily-work/evidence/W3/captures/`. It fails if the browser logs a console error or if the priority trigger never takes keyboard focus.

## What it does not prove

The capture is not the assembled app with a real board. It proves the components render with the measured line and the product tokens at the required sizes; the full-app capture remains a gap for the browser lane. The P13 route proves the six-zone frame with example data; it does not prove the board projects those fields.
