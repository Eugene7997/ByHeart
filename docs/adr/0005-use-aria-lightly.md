---
status: accepted
date: 2026-12-24
decision-makers: Eugene
commits: nil
confidence: medium (not tested with readers who use assistive software)
---

# Use ARIA lightly

## Context and Problem Statement

Full screen reader support takes real effort to build and test. For ByHeart, that effort brings little to no benefit. Since the core feature is reading a script aloud from the screen, a fully blind reader has no use for it, however good the screen reader support is.

Nonetheless, some accessibility work does pay off for readers who can see the script but have low vision, use voice control software, or can't use a mouse. The question becomes how much ARIA is worth adding?

## Decision Drivers

- Don't overspend effort on support that brings no benefit
- Cover low vision, voice control and keyboard use, where a little work helps

## Considered Options

- **Native HTML first, with ARIA only where it does not say enough.** Chosen.
- **Full screen reader support.** Real effort to build and test, for readers the core feature does not serve.
- **No ARIA at all.** Saves very little, and leaves icon buttons without names for voice control and low vision readers.

## Decision Outcome

We use native HTML elements first, and add ARIA only where they do not say enough. This follows the Pareto principle (the 80/20 rule): a few simple rules give most of the benefit, and full screen reader support would cost much more for very little gain.

The few rules we follow:

- Give a control an `aria-label` when it has no visible text or label.
- Use `role="alert"` for errors and `role="status"` for status changes.
- Use `aria-hidden="true"` on decorative icons.

We do not build or test a full screen reader experience. For example, we do not announce the next word as it moves.

### Consequences

Good:

- ARIA stays small and cheap to maintain.

Bad:

- Someone relying only on a screen reader may find gaps. We accept that.

Controls should still have names and work with the keyboard. This decision is not a reason to skip that.

### Confirmation

Nil. No test or lint rule checks these rules yet, and we have not tried ByHeart with assistive software.

## Revisit When

- ByHeart gains a feature that is useful without seeing the script, such as audio cues or braille output.
