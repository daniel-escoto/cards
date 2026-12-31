# Design system (holdem.nyc)

Read this before any UI change. Prefer shared helpers in `public/ui.ts` and shared CSS classes over one-offs.

## Controls

- **Never more than 2 buttons in a row.** Extra secondary actions go in `.action-links` as small text links (`text-action-link` / `textActionLinkHtml`).
- **One clear primary button** per row (default `<button>` with no variant class).
- **Trainer / Hand Review controls** must match the live game table (same classes, labels, key badges, Fold/Confirm patterns).
- **Fold is red** — use the `danger` variant. Quiet destructive (Leave, Check/Fold unarmed) uses `--btn-danger-outline-*` tokens via `danger-outline` / `leave-game-btn` (secondary surface fill, AA danger text, subtle danger ring) — never a pale pink slab.
- **Key badges** use the same markup everywhere: `setButtonLabel` / `keyBadgeHtml` (`<span>` + optional `<kbd>` + `has-shortcut`).

## Icons & copy

- **No emoji glyphs in UI chrome.** Use inline SVG with `currentColor` (`iconCloseSvg`, `verdictIconSvg`, nav chevrons). Card suit letters ♠♥♦♣ on card faces are allowed content.
- Prefer `HoldemUI` helpers over duplicating SVG or button markup.

## Layout stability

- **No layout shift** when text or state changes.
- Keep controls **rendered but disabled** when it is not the hero’s turn (do not unmount the row).
- Reserve **fixed-width slots** for labels that change (amounts, Ready / Not ready, Call / Raise).
- **Control panel height stays constant** across on-turn, off-turn, fold, post-hand Ready up, and Hand Review step/retry/result (375 / 390 / 1280). Do not grow or shrink the panel when chrome appears; Hand Review chrome fills the reserved prompt+controls tracks without expanding them.
- **Busted (Rebuy / Buy in):** `.control-panel.is-busted` keeps the in-hand footprint with the normal left-aligned prompt (`You’re out` / `Out of chips`) and a side-by-side action row (Rebuy primary + Restart secondary, or Buy in). No pot chip when no hand is running; between hands `.is-busted-idle` keeps the hole-card band’s height but parks the title at the top of that band so there is no blank gap above it. The Restart shortcut (G) only fires while the bust-panel Restart button is visible and enabled. Face-down board slots stay on the table (rabbit hunt still works after a fold-win).
- Next-to-act uses a quiet `.next-to-act` row tint (no ▲/▼ glyphs, no extra badges).
- **Merged Call/Raise (and Check/Bet):** main button defaults to Call/Check. While the raise box is on that detent, show a muted `Min N` placeholder (min legal raise) — never the call-total. First `+` / Up (or typing) jumps to min raise and the button becomes Raise; stepping back down returns to placeholder + Call. Same box size (no layout shift). Live, Trainer, and Hand Review retry share this.
- **Hand Review close** lives in the hand-row with the pot, not floating over content.

## Hand Review

- Hand Review **stops only on the hero’s decisions** (and the final result frame).
- **One obvious primary action** per step: Mistake → Try again (+ Show answer secondary); Best/Fine → Next; last step / Result → Done; after a retry answer → Continue (primary).
- **Continue** advances to the next landable step (do not re-call paint with the same index — that early-returns).
- Retry must not overlap the HAND REVIEW header (`turnInfo` stays empty/hidden while retrying). Retry prompt reads `Retry · …` (not “Your turn”).
- Header is one quiet line (`HAND REVIEW · 1 mistake` or `Solid hand`); the **verdict mark is the first thing you read**. Step label is plain (`1 of 2 · Preflop · You fold`); on phones it is one full-width line under the nav, with no ellipsis. Verdict why-copy is one short line (ideally ≤8 words, ≤12 max); never paint under Try again — clamp/ellipsis inside the verdict track if needed. Try again / Show answer share Fold/Call horizontal insets and even flex.

## Visual regression

- Anything not intentionally changed must **match prior approved screenshots**.
- Playwright baselines live in `tests/visual/baselines` (element/region shots, not full-page). Diffs fail CI.
- After intentional UI changes: run `npm run test:visual:update`, **commit the updated baselines**, and explain why in the PR.

## Tokens & reuse

- **Reuse shared components** (`public/ui.ts` + shared CSS classes). No one-off button skins.
- Design tokens live in `public/tokens.css`. **No raw hex/rgb** or spacing/font-size **px** outside `tokens.css` (styles reference `var(--…)` only).
