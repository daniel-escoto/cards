/**
 * Static guards for layout stability: reserved slots, showdown hole cards,
 * seat-list auto-scroll, and off-turn action panel height.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const css = fs.readFileSync(path.join(__dirname, "../public/styles.css"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "../public/index.html"), "utf8");
const tableSrc = fs.readFileSync(path.join(__dirname, "../public/app-table.ts"), "utf8");

assert.doesNotMatch(css, /\.hand-review-/);
assert.doesNotMatch(css, /\.trainer-/);
assert.doesNotMatch(html, /hand-review|trainerBtn|trainerView/);

// Between-hands action row shares width evenly (Ready / Show hand).
assert.match(css, /\.control-panel\.is-result > \.game-buttons > button[\s\S]*?flex:\s*1 1 0/);

// Showdown holes: appended feed rows (not an inline seat-row slot); sm cards, row grows.
assert.doesNotMatch(css, /\.seat-shown-hand\s*\{/);
assert.doesNotMatch(css, /grid-template-columns:[^;]*64px/);
assert.doesNotMatch(
  css,
  /\.table-player-row\.shown-hand-card\s*\{[^}]*max-height:/s,
  "revealed-hand row must grow with cards (no locked max-height)",
);
assert.doesNotMatch(
  css,
  /\.shown-hand \.card\s*\{[^}]*width:\s*1[67]px/s,
  "revealed hole cards must not use the tiny compact size from #99",
);
assert.match(
  css,
  /\.shown-hand \.card\s*\{[^}]*width:\s*var\(--card-sm-w\)/s,
  "revealed hole cards use the shared sm card size token",
);
assert.match(
  css,
  /\.table-player-row\.shown-hand-card\s*\{[^}]*align-items:\s*center/s,
  "revealed-hand row vertically centers name and stack",
);
assert.match(
  css,
  /\.table-player-row\s*\{[^}]*flex-shrink:\s*0/s,
  "seat rows must not flex-shrink inside the constrained .players list",
);
assert.match(
  css,
  /\.table-player-row\.shown-hand-card\s*\{[^}]*min-height:\s*auto/s,
  "reveal rows restore content-based min-height so sm cards are not clipped",
);
assert.match(
  css,
  /\.table-player-row\.shown-hand-card\s*\{[^}]*flex-shrink:\s*0/s,
  "reveal rows must not shrink below card height when the seat list is crowded",
);
const tokensCss = fs.readFileSync(path.join(__dirname, "../public/tokens.css"), "utf8");
assert.match(tokensCss, /--card-sm-w:\s*34px/, "sm card width lives in tokens");
const bootSrc = fs.readFileSync(path.join(__dirname, "../public/app-boot.ts"), "utf8");
assert.match(bootSrc, /shown-hand-card/);
assert.match(bootSrc, /seatHoleCardsMayReveal/);
assert.match(bootSrc, /data-player-id=/);

// Seat list auto-scroll: keep acting/winner rows visible inside `#players` only.
assert.match(tableSrc, /function syncPlayersListAutoScroll/);
assert.match(tableSrc, /function scrollPlayersListChildIntoView/);
assert.match(tableSrc, /PLAYERS_LIST_MANUAL_SCROLL_PAUSE_MS\s*=\s*4000/);
assert.match(tableSrc, /prefers-reduced-motion:\s*reduce/);
assert.match(tableSrc, /bindPlayersListScrollGuard/);
const playersAutoScrollFn =
  /function scrollPlayersListChildIntoView\([\s\S]*?\n\}/.exec(tableSrc)?.[0] || "";
assert.match(playersAutoScrollFn, /players\.scrollTo|players\.scrollTop/);
assert.doesNotMatch(
  playersAutoScrollFn,
  /scrollIntoView\(/,
  "auto-scroll must use container scrollTop, not element.scrollIntoView (page jump risk)",
);

// Welcome: centered idle; keyboard-open only via body class (not focus-within jump).
assert.match(css, /\.welcome\s*\{[^}]*align-content:\s*safe center/s);
assert.doesNotMatch(css, /#joinForm:focus-within/);
assert.match(css, /body\.keyboard-open \.welcome/);
assert.doesNotMatch(html, /id="trainerBtn"/);

// Off-turn action panel: keep raise shell (ignoreRaiseOpen) so height matches your-turn.
assert.match(tableSrc, /ignoreRaiseOpen:\s*disabled/);
assert.match(tableSrc, /ignoreRaiseOpen\?:/);
// Check/Fold pre-action: same Fold slot off-turn (enabled toggle).
// Unarmed = danger-outline; armed = solid danger (+ selected).
assert.match(tableSrc, /addCheckFoldToggleButton/);
assert.match(tableSrc, /aria-pressed/);
assert.match(css, /\.game-buttons > button\.danger-outline/);
assert.match(css, /\.game-buttons > button\.danger\.selected/);
assert.doesNotMatch(
  css,
  /\.game-buttons > button\.danger\.secondary/,
  "unarmed Check/Fold must not reuse leave-game pink secondary+danger recipe",
);
// No native title tooltip on hero cards (overlaps ½ pot on short panels).
assert.match(bootSrc, /heroHand\.removeAttribute\("title"\)/);
assert.doesNotMatch(bootSrc, /heroHand\.title\s*=/);

console.log("Layout stability static checks passed.");
