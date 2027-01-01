# Design system (holdem.nyc)

Read this before any UI change. Prefer shared helpers in `public/ui.ts` and shared CSS classes over one-offs.

## Controls

- **Never more than 2 buttons in a row.** Extra secondary actions go in `.action-links` as small text links (`text-action-link` / `textActionLinkHtml`).
- **One clear primary button** per row (default `<button>` with no variant class).
- **Fold is red** — use the `danger` variant. Quiet destructive (Leave, Check/Fold unarmed) uses `--btn-danger-outline-*` tokens via `danger-outline` / `leave-game-btn` (secondary surface fill, AA danger text, subtle danger ring) — never a pale pink slab.
- **Key badges** use the same markup everywhere: `setButtonLabel` / `keyBadgeHtml` (`<span>` + optional `<kbd>` + `has-shortcut`).

## Icons & copy

- **No emoji glyphs in UI chrome.** Use inline SVG with `currentColor` (`iconCloseSvg`, nav chevrons). Card suit letters ♠♥♦♣ on card faces are allowed content.
- Prefer `HoldemUI` helpers over duplicating SVG or button markup.

## Layout stability

- **No layout shift** when text or state changes.
- Keep controls **rendered but disabled** when it is not the hero’s turn (do not unmount the row).
- Reserve **fixed-width slots** for labels that change (amounts, Ready / Not ready, Call / Raise).
- **Control panel height stays constant** across on-turn, off-turn, fold, and post-hand Ready up (375 / 390 / 1280). Do not grow or shrink the panel when chrome appears.
- **Busted (Rebuy / Buy in):** Between hands, `.control-panel.is-busted` sizes to content (no reserved raise track) with equal top/bottom padding (`--cp-pad`). With last-hand data (`.is-busted-hand`): hole cards + pot-slot result chip, then prompt + side-by-side Rebuy+Restart (or Buy in). No last-hand data → `.is-busted-idle` shows that same title+actions block. Panel stays bottom-anchored on desktop. No pot chip when nothing is in play. G only fires while the bust Restart button is visible and enabled. Board cards from the last hand stay (rabbit hunt after a fold-win).
- Next-to-act uses a quiet `.next-to-act` row tint (no ▲/▼ glyphs, no extra badges).
- **Merged Call/Raise (and Check/Bet):** main button defaults to Call/Check. While the raise box is on that detent, show a muted `Min N` placeholder (min legal raise) — never the call-total. First `+` / Up (or typing) jumps to min raise and the button becomes Raise; stepping back down returns to placeholder + Call. Same box size (no layout shift). Live table shares this.

## Visual regression

- Anything not intentionally changed must **match prior approved screenshots**.
- Playwright baselines live in `tests/visual/baselines` (element/region shots, not full-page). Diffs fail CI.
- After intentional UI changes: run `npm run test:visual:update`, **commit the updated baselines**, and explain why in the PR.

## Tokens & reuse

- **Reuse shared components** (`public/ui.ts` + shared CSS classes). No one-off button skins.
- Design tokens live in `public/tokens.css`. **No raw hex/rgb** or spacing/font-size **px** outside `tokens.css` (styles reference `var(--…)` only).
