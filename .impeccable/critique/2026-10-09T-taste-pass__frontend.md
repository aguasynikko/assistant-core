# Critique: frontend after the taste pass (2026-10-09)

DEGRADED: single-context (run by an agent without a free sub-agent budget; Assessment A done first from the screenshots in `docs/design/taste/`, then the detector).

Baseline: 29/40 (`2026-10-08T18-23-57Z__frontend.md`). This run: **32/40 (Good, upper band)**.

## Assessment B: detector
`impeccable detect --json frontend/app frontend/components` returned `[]` (clean).

## Assessment A: design review
Verdict: authored for this product. The home page now has a real visual (the bank's own rice-stalk mark, tone-on-tone, cropped by the band), one primary action, and three different section compositions (hero, level two-column list, asymmetric group tiles) instead of three bordered boxes. Every page type opens with the same green band, so the site reads as one system.

Heuristics (0-4): visibility of status 3, match with real world 3, user control 3, consistency 4 (one band, one Ask-button treatment, PHP everywhere), error prevention 3, recognition over recall 3, flexibility 3, aesthetic and minimal 3, error recovery 3, help 4 = 32. Previously consistency 3, aesthetic 2.

Strengths: Personal lead tile with a large key figure; Tasks and Announcements end level; online banking leads with the figure and shows PHP as a small code; no lime stripes left (accent only in the active tab underline and the logo).

## Remaining findings
- P1: No photography anywhere. The biggest lever left; the pass cannot invent it (no image tool, no stock). Suggested placements: home hero (right half, in place of the mark), Agri group page header (farm/harvest), branch/help band.
- P2: The header "Log in" menu and the hero "Log in to online banking" button share one intent (the menu offers the channel choice, the hero goes straight to Personal online banking).
- P2: The cropped mark reads as an abstract leaf at 1440; it is only recognisable as the logo next to the header wordmark. Acceptable, but a photograph would carry more.
- P2: Long key figures ("PHP 500,000 to PHP 20,000,000", "80% of the vehicle price") wrap to two lines in the product rows.
- P3: Footer left column holds only the bank name; the "Apply for ..." tasks still open documents; "PHP" vs "₱" is now consistent in the UI.
