#!/usr/bin/env node
/**
 * Game menu / settings sheet pieces stay shared (modal-head, icon-btn,
 * appearance-choices, leave-game-btn quiet-destructive tokens).
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "../public/index.html"), "utf8");
const css = fs.readFileSync(path.join(__dirname, "../public/styles.css"), "utf8");

assert.doesNotMatch(html, /id="trainerMenuModal"/);
assert.doesNotMatch(html, /hand-review-close|hand-review-chrome/);
assert.doesNotMatch(css, /\.hand-review-/);
assert.doesNotMatch(css, /\.trainer-/);

const gameLeave = html.match(/id="backToMenuBtn"[^>]*class="([^"]+)"/);
assert.ok(gameLeave, "Leave button present");
assert.match(gameLeave[1], /leave-game-btn/);

const leaveRule = css.match(/\.leave-game-btn\s*\{[^}]+\}/);
assert.ok(leaveRule, "leave-game-btn rule");
assert.match(
  leaveRule[0],
  /background:\s*var\(--btn-danger-outline-bg\)/,
  "Leave uses shared quiet-destructive surface token",
);
assert.match(
  leaveRule[0],
  /color:\s*var\(--btn-danger-outline-fg\)/,
  "Leave uses shared quiet-destructive danger text token",
);
assert.doesNotMatch(
  leaveRule[0],
  /color-mix\(in srgb, var\(--danger\) 7%, var\(--color-white\)\)/,
  "Leave must not use the pale pink pill recipe",
);
const tokens = fs.readFileSync(path.join(__dirname, "../public/tokens.css"), "utf8");
assert.match(
  tokens,
  /--btn-danger-outline-fg:/,
  "quiet-destructive tokens live in the design system",
);

// Dark-mode appearance-choice: opaque panel-2 + readable text (not muted-on-transparent).
const choiceBlock = css.match(
  /(?:^|\n)\.appearance-choice\s*\{[^}]+background:\s*var\(--panel-2\)[^}]*\}/,
);
assert.ok(choiceBlock, "base appearance-choice rule with opaque panel-2");
assert.doesNotMatch(
  choiceBlock[0],
  /color:\s*var\(--muted\)\s*;/,
  "unselected choice labels must not use washed-out --muted alone",
);
assert.doesNotMatch(
  css,
  /\.appearance-choice\s*\{[^}]*color-mix\(in srgb, var\(--panel\) 72%, transparent\)/,
  "choice tiles must not use translucent panel-over-felt wash",
);

console.log("Shared menu UI checks passed.");
