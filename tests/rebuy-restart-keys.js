/**
 * Rebuy (Y) and Restart (G) keybinds: defaults, no clashes, badges, and keydown wiring.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const Keybinds = require("../dist/public/app-keybinds.js");

assert.equal(Keybinds.DEFAULT_KEYBINDS.rebuy, "y");
assert.equal(Keybinds.DEFAULT_KEYBINDS.restart, "g");
assert.equal(Keybinds.DEFAULT_KEYBINDS.showBoard, "b");
assert.equal(Keybinds.DEFAULT_KEYBINDS.raise, "r");

const taken = new Set(Object.values(Keybinds.DEFAULT_KEYBINDS));
assert.equal(taken.size, Object.keys(Keybinds.DEFAULT_KEYBINDS).length, "default keys unique");
assert.ok(!taken.has("n"), "N left free");
assert.ok(!taken.has("t"), "T left free");
assert.ok(!taken.has("v"), "V left free after Review removal");
assert.equal(Keybinds.DEFAULT_KEYBINDS.reviewHand, undefined);

const rebuyDef = Keybinds.KEYBIND_DEFINITIONS.find((item) => item.id === "rebuy");
const restartDef = Keybinds.KEYBIND_DEFINITIONS.find((item) => item.id === "restart");
assert.ok(rebuyDef, "rebuy listed in keybind definitions / help");
assert.ok(restartDef, "restart listed in keybind definitions / help");
assert.match(rebuyDef.label, /rebuy|buy in/i);
assert.match(restartDef.label, /restart/i);

const tableSrc = fs.readFileSync(path.join(__dirname, "../public/app-table.ts"), "utf8");
assert.match(
  tableSrc,
  /makeBustActionButton\(\s*`Rebuy[\s\S]*?keybindLabel\(keybinds\.rebuy\)/,
  "bust-panel Rebuy shows Y badge",
);
assert.match(
  tableSrc,
  /makeBustActionButton\(\s*"Restart",\s*"game:restart",\s*"secondary",\s*keybindLabel\(keybinds\.restart\)/,
  "bust-panel Restart shows G badge",
);
assert.match(
  tableSrc,
  /setButtonLabel\(button,\s*label,\s*keybindLabel\(keybinds\.rebuy\)\)/,
  "money Buy in CTA shows Y badge",
);

const bootSrc = fs.readFileSync(path.join(__dirname, "../public/app-boot.ts"), "utf8");
assert.doesNotMatch(
  bootSrc,
  /setButtonLabel\(restartGameBtn,[^;]*keybinds\.restart/,
  "menu Restart has no G badge: the shortcut only works on the bust panel",
);

// Keydown: only when available; ignore while typing; emit the right events.
{
  const source = fs.readFileSync(require.resolve("../dist/public/app-events.js"), "utf8");
  const listener = source.slice(source.indexOf('document.addEventListener("keydown",'));
  const messages = [];
  let handler;
  // Stand-in for the Restart button on the bust panel (null = not rendered).
  let restartControl = null;
  const makeRestartControl = (overrides = {}) => ({
    disabled: false,
    rects: 1,
    visibility: "visible",
    getAttribute: () => null,
    getClientRects() {
      return { length: this.rects };
    },
    click: () => context.emitWithAck("game:restart", {}),
    ...overrides,
  });
  const context = {
    getComputedStyle: (el) => ({ visibility: el.visibility }),
    document: {
      querySelector: (selector) =>
        selector === "#gameButtons [data-bust-restart]" ? restartControl : null,
      addEventListener: (_name, callback) => {
        handler = callback;
      },
    },
    recordingKeybindAction: "",
    state: {
      canReady: false,
      isReady: false,
      isYourTurn: false,
      canRebuy: false,
      canRestartGame: false,
      phase: "complete",
      buyInCents: 2500,
      moneyMode: false,
    },
    gameMenuModal: { classList: { contains: () => true } },
    matchesKeybind: (event, action) => {
      const map = { rebuy: "y", restart: "g", showBoard: "b" };
      return event.key === map[action];
    },
    emitWithAck: (event, payload = {}) =>
      messages.push({ event, payload: JSON.parse(JSON.stringify(payload)) }),
    activeHero: () => ({ id: "you", stack: 0, isBot: false }),
    shouldOfferMoneyBuyIn: (room, hero) =>
      Boolean(room.moneyMode && hero && hero.stack <= 0),
    revealRabbitBoard: () => {},
  };
  vm.runInNewContext(listener, context);

  const press = (key, target = { matches: () => false }) => {
    let prevented = false;
    handler({
      key,
      repeat: false,
      target,
      preventDefault: () => {
        prevented = true;
      },
    });
    return prevented;
  };

  press("y");
  assert.equal(messages.length, 0, "Y does nothing when rebuy/buy-in unavailable");

  context.state.canRebuy = true;
  assert.equal(press("y"), true);
  assert.equal(messages.pop().event, "game:rebuy");

  context.state.canRebuy = false;
  context.state.moneyMode = true;
  assert.equal(press("y"), true, "Y buys in on money zero-stack");
  assert.deepEqual(messages.pop(), {
    event: "money:cashIn",
    payload: { amountCents: 2500 },
  });
  context.state.moneyMode = false;

  press("y", { matches: (sel) => sel.includes("input") });
  assert.equal(messages.length, 0, "Y ignored while typing");

  press("g");
  assert.equal(messages.length, 0, "G does nothing when restart unavailable");

  context.state.canRestartGame = true;
  context.state.phase = "lobby";
  press("g");
  assert.equal(messages.length, 0, "G ignored in lobby");

  // Host between normal hands or mid-hand: canRestartGame alone never restarts.
  for (const phase of ["complete", "preflop", "flop", "turn", "river", "showdown"]) {
    context.state.phase = phase;
    context.state.isYourTurn = phase === "flop";
    assert.equal(press("g"), false, `G ignored in ${phase}`);
    assert.equal(messages.length, 0, `G does nothing in ${phase}`);
    // Even a stale control in the DOM is not enough without the busted state.
    restartControl = makeRestartControl();
    assert.equal(press("g"), false, `G ignored in ${phase} with a stale control`);
    assert.equal(messages.length, 0, `G does nothing in ${phase} with a stale control`);
    restartControl = null;
  }
  context.state.isYourTurn = false;
  context.state.phase = "complete";

  // Busted, but the control is missing, disabled, or hidden.
  context.state.canRebuy = true;
  for (const control of [
    null,
    makeRestartControl({ disabled: true }),
    makeRestartControl({ getAttribute: () => "true" }),
    makeRestartControl({ rects: 0 }),
    makeRestartControl({ visibility: "hidden" }),
  ]) {
    restartControl = control;
    assert.equal(press("g"), false, "G needs a visible, enabled Restart control");
    assert.equal(messages.length, 0);
  }

  restartControl = makeRestartControl();
  context.state.phase = "lobby";
  assert.equal(press("g"), false, "G ignored in lobby even with the control");
  context.state.phase = "complete";
  assert.equal(press("g"), true);
  assert.equal(messages.pop().event, "game:restart");

  press("g", { matches: () => true });
  assert.equal(messages.length, 0, "G ignored while focused on a control");
}

console.log("Rebuy / Restart keybind checks passed.");
