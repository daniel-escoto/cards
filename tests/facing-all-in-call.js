#!/usr/bin/env node
/**
 * Facing short all-ins / every villain all-in:
 * - UI must not offer an illegal Raise (Call is the main button)
 * - Rejected actions must surface a toast/error (never silent)
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const tableSrc = fs.readFileSync(path.join(__dirname, "../public/app-table.ts"), "utf8");
const bootSrc = fs.readFileSync(path.join(__dirname, "../public/app-boot.ts"), "utf8");

assert.match(tableSrc, /function heroCanRaiseMeaningfully/);
assert.match(tableSrc, /heroCanRaiseMeaningfully\(state,\s*hero,/);
assert.match(
  tableSrc,
  /liveVillains\.every\(\(player\) => player\.allIn \|\| player\.stack <= 0\)/,
  "raise UI must disable when every live opponent is all-in",
);
assert.match(
  tableSrc,
  /!options\.ignoreRaiseOpen && !\(room\.canRaise \|\| room\.canShove\)/,
  "raise UI must respect raise-not-reopened on your turn",
);
assert.match(
  tableSrc,
  /ignoreRaiseOpen:\s*disabled/,
  "off-turn disabled shell ignores raiseEligible so the panel does not collapse",
);
assert.match(
  tableSrc,
  /mergePassiveConfirm = canRaiseUi/,
  "Call/Raise merge only when raise is meaningful",
);
assert.match(tableSrc, /function reportActionFailure/);
assert.match(
  tableSrc,
  /reportActionFailure\(response\?\.error/,
  "rejected actions must not be swallowed",
);
assert.match(tableSrc, /showToast\(text\)/);

// Main-style appended shown-hand feed cards, gated until betting is closed.
assert.match(bootSrc, /function renderShownHandCard/);
assert.match(bootSrc, /shownHands/);
assert.match(bootSrc, /shown-hand-card/);
assert.doesNotMatch(bootSrc, /function seatShownHandMarkup|seat-shown-hand/);

console.log("Facing all-in Call / rejected-action checks passed.");
