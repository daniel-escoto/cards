#!/usr/bin/env node
/**
 * All in stages the raise box to max (like ½ pot / Pot); confirm reads "All in N"
 * and a second tap / Enter sends. No immediate emit from the All in preset.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const tableSrc = fs.readFileSync(path.join(__dirname, "../public/app-table.ts"), "utf8");
assert.match(
  tableSrc,
  /All in matches ½ pot \/ Pot: stage the amount|stage the amount; confirm button sends/,
);
assert.doesNotMatch(
  tableSrc,
  /option\.allIn && state\?\.isYourTurn[\s\S]{0,80}?emitWithAck\("game:action"/,
  "All in preset must not emit immediately",
);
assert.match(
  tableSrc,
  /raiseState\.value >= raiseState\.max[\s\S]{0,120}?All in \$\{formatted\}/,
  "confirm button reads All in N at max",
);

console.log("All-in confirm checks passed.");
