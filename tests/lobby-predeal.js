#!/usr/bin/env node
/**
 * Waiting / lobby before any hand: no face-up hole cards.
 * Matches main's pre-deal controls (Ready up as the primary row action).
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const tableSrc = fs.readFileSync(path.join(__dirname, "../public/app-table.ts"), "utf8");
const bootSrc = fs.readFileSync(path.join(__dirname, "../public/app-boot.ts"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "../public/index.html"), "utf8");

assert.match(
  bootSrc,
  /heroHand\.innerHTML = ""/,
  "leaving a table clears stale hole-card DOM",
);

// Hero cards: lobby / gameover never paint faces (and wipe leftover DOM).
assert.match(
  tableSrc,
  /room\.phase !== "lobby" && room\.phase !== "gameover" && Boolean\(hero\?\.cards\?\.length\)/,
);
assert.match(
  tableSrc,
  /if \(!showHeroCards\)[\s\S]*heroHand\.innerHTML = ""/,
  "pre-deal must clear #heroHand even when the signature was already empty",
);

// Ready-up remains the primary between-hands control.
assert.match(tableSrc, /Ready up/);
assert.doesNotMatch(tableSrc, /addReviewHandButton|Review hand/);
assert.doesNotMatch(html, /handReview|trainerBtn|trainerView/);

console.log("Lobby pre-deal hole-card checks passed.");
