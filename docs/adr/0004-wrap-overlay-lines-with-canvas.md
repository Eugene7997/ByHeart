---
status: accepted
date: 2026-12-22
decision-makers: Eugene
commits: e207a63 (adds lineWrap.ts)
confidence: medium (correct for today's fixed overlay, but it depends on the conditions below)
---

# Wrap overlay lines with canvas, not the browser

## Context and Problem Statement

In hidden mode, the overlay shows the current line and the next line. The reader steps by visual line with shortcuts, so the overlay must know where each line breaks.

The browser already wraps text, but it does not directly tell us where the lines break. So [lineWrap.ts](../../src/ui/hiddenMode/lineWrap.ts) finds the breaks itself, by measuring words with canvas `measureText`. However, is this over-engineered? Should we let the browser wrap instead and simplify the logic?

## Decision Drivers

- Line steps must match what the reader sees
- The current line (22px) and the next line (15px) use different font sizes
- Easy to test

## Considered Options

- **Measure words with canvas in `lineWrap.ts`.** Chosen.
- **Let the browser wrap.** Put the script in a box that shows two lines, with one span per word, and group the words into lines by `offsetTop`. The lines always match the screen, but one box uses one font size ([Overlay.css](../../src/ui/hiddenMode/Overlay.css)), so the next line would show words that belong on the current line. A hidden 22px box for measuring would work, but it is the same amount of work as `lineWrap` and harder to test.

## Decision Outcome

We keep `lineWrap.ts`, because browser wrapping can't handle the two font sizes without extra work, and pure functions are easier to test.

Canvas and the DOM can disagree. In this overlay they do not, because of these conditions:

- The overlay window has a fixed size and `resizable: false` ([hiddenMode.ts](../../src/electron/hiddenMode/hiddenMode.ts)). It never needs to measure again.
- The font is a system font (`--classic`). There is no web font that loads late.
- `.overlay-line` has no padding, so `clientWidth` is the text width.
- `.overlay-line` sets `letter-spacing: 0`, to replace the root value of `0.18px`. Canvas does not apply letter spacing.
- Line word indexes match the main window's `nextWordIndex`. Both split each paragraph with `splitTextIntoWords`.
- React Compiler caches `lines`. Progress updates do not wrap again or subscribe to the shortcut again.

### Consequences

Good:

- The wrapping is pure functions, tested without a DOM.
- The current and next line can use different font sizes.

Bad:

- Canvas copies the browser's layout. If a condition above changes, the lines can be wrong on screen.
- `canvasTextMeasurer` falls back to 16px for each character when canvas is not available. The wrapping is then wrong, but no error shows.

### Confirmation

Unit tests in [lineWrap.test.ts](../../tests/lineWrap.test.ts) cover the wrapping rules. They do not compare canvas with what the browser draws.

## Revisit When

- The overlay becomes resizable, or uses a web font, padding, or letter or word spacing.
- The overlay and the main window split words in different ways.
