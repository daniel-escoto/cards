import { test, expect, type Page } from "@playwright/test";
import { VIEWPORTS, gotoFresh, openOfflineTable, forceTableState } from "./fixtures";

type AnyRecord = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Real offline practice table, so Rebuy and Restart run through the engine. */
async function openBustedPractice(page: Page) {
  await gotoFresh(page, "/");
  await page.fill("#nameInput", "Alex");
  await page.evaluate(() => {
    const w = window as unknown as AnyRecord;
    w.startOfflineHost();
    for (let i = 0; i < 3; i += 1) w.practiceSession.handle("room:addBot", {});
  });
  await bustHero(page);
}

async function bustHero(page: Page) {
  await page.evaluate(() => {
    const session = (window as unknown as AnyRecord).practiceSession;
    const room = session.getRoom();
    clearTimeout(room.botTimer);
    room.botTimer = null;
    room.phase = "complete";
    room.status = "complete";
    room.turn = null;
    room.community = [];
    room.winners = [];
    room.handNumber = Math.max(room.handNumber, 7);
    let stack = 2000;
    for (const player of room.players) {
      player.hand = [];
      player.bet = 0;
      player.invested = 0;
      player.folded = false;
      player.allIn = false;
      if (player.isBot) {
        player.stack = stack;
        stack -= 500;
      } else {
        player.stack = 0;
        player.ready = false;
      }
    }
    session.publish();
  });
  await page.waitForSelector("#tableView .control-panel.is-busted");
}

function patchState(page: Page, patch: AnyRecord) {
  return page.evaluate((next) => {
    const w = window as unknown as AnyRecord;
    w.state = { ...w.state, ...next };
    w.render();
  }, patch);
}

const card = (code: string) => ({ rank: code[0], suit: "♠", code, color: "black" });

for (const vp of VIEWPORTS) {
  test.describe(`bust panel ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("centers a tight left-aligned block in the in-hand footprint", async ({ page }) => {
      await openOfflineTable(page);
      const panel = page.locator("#tableView .control-panel");
      await forceTableState(page, "in-hand-on-turn");
      const inHand = (await panel.boundingBox())!;
      // Live prompt → action gap (same spacing the bust block must use).
      const inHandTextToButtonGap = await page.evaluate(() => {
        const root = document.querySelector("#tableView .control-panel")!;
        const turn = root.querySelector("#turnInfo")!;
        const buttons = root.querySelector("#gameButtons")!;
        return buttons.getBoundingClientRect().top - turn.getBoundingClientRect().bottom;
      });

      for (const scene of ["busted", "money-buy-in"] as const) {
        await forceTableState(page, scene);
        await expect(panel).toHaveClass(/is-busted/);
        await expect(panel).toHaveClass(/is-busted-idle/);
        // Face-down board slots stay on the table between hands.
        await expect(page.locator("#community .card")).toHaveCount(5);
        await expect(page.locator("#community .card.back")).toHaveCount(5);
        // No pot chip when nothing is in play.
        await expect(page.locator("#tableView .hand-row .pot-chip")).toBeHidden();

        const block = page.locator("#tableView .bust-block");
        await expect(block).toBeVisible();
        await expect(page.locator("#tableView .bust-title")).toBeVisible();
        const buttons = page.locator("#tableView .bust-actions > button");
        await expect(buttons).toHaveCount(scene === "busted" ? 2 : 1);

        const box = (await panel.boundingBox())!;
        expect(Math.abs(box.height - inHand.height)).toBeLessThanOrEqual(2);

        const layout = await page.evaluate(() => {
          const root = document.querySelector("#tableView .control-panel")!;
          const bust = root.querySelector(".bust-block")!;
          const detail =
            root.querySelector(".bust-detail") || root.querySelector(".bust-title")!;
          const actions = root.querySelector(".bust-actions")!;
          const title = root.querySelector(".bust-title")!;
          const rootBox = root.getBoundingClientRect();
          const blockBox = bust.getBoundingClientRect();
          return {
            above: blockBox.top - rootBox.top,
            below: rootBox.bottom - blockBox.bottom,
            textToButton: actions.getBoundingClientRect().top - detail.getBoundingClientRect().bottom,
            titleLeft: title.getBoundingClientRect().left - rootBox.left,
          };
        });
        // Leftover space splits evenly above and below the block.
        expect(Math.abs(layout.above - layout.below)).toBeLessThanOrEqual(4);
        expect(layout.above).toBeGreaterThan(8);
        // Title → buttons gap matches the live in-hand prompt → action gap.
        expect(Math.abs(layout.textToButton - inHandTextToButtonGap)).toBeLessThanOrEqual(2);
        // Left-aligned like the rest of the game's panel text (not centered).
        expect(layout.titleLeft).toBeLessThanOrEqual(24);
      }

      // Leftover winner line stays out of the busted panel; rabbit slots work.
      await forceTableState(page, "busted");
      await patchState(page, {
        community: ["Qs", "Js", "2s"].map(card),
        winners: [{ playerId: "bot1", name: "CPU 1", hand: "Everyone folded", amount: 200 }],
        canRabbitHunt: true,
      });
      await expect(page.locator("#community .card")).toHaveCount(5);
      await expect(page.locator("#community .card.back")).toHaveCount(2);
      await expect(page.locator("#community [data-rabbit-reveal]")).toHaveCount(2);
      await expect(page.locator("#winnerList")).toBeHidden();

      // Every other state keeps its board slots and layout.
      await patchState(page, { canRebuy: false, bustedOut: false, canRabbitHunt: false });
      await expect(panel).not.toHaveClass(/is-busted/);
      await expect(panel).toHaveClass(/is-result/);
      await expect(page.locator("#community .card")).toHaveCount(5);
      await forceTableState(page, "tournament-eliminated");
      await expect(panel).not.toHaveClass(/is-busted/);
      await expect(page.locator("#community .card")).toHaveCount(5);

      // Money buy-in while another hand runs: same panel, live board untouched.
      await forceTableState(page, "money-buy-in");
      await patchState(page, { phase: "preflop", turn: "sam", pot: 60 });
      await expect(panel).toHaveClass(/is-busted/);
      await expect(panel).not.toHaveClass(/is-busted-idle/);
      await expect(page.locator("#community .card")).toHaveCount(5);
      await expect(page.locator("#tableView .hand-row .pot-chip")).toBeVisible();
      await expect(page.locator("#tableView #turnInfo .bust-title")).toHaveText("Out of chips");
    });

    test("Rebuy and Restart work by click and by shortcut", async ({ page }) => {
      await openBustedPractice(page);
      const panel = page.locator("#tableView .control-panel");
      const rebuy = page.locator("#tableView .bust-actions > button").nth(0);
      const restart = page.locator("#tableView .bust-actions > button").nth(1);
      const phase = () => page.evaluate(() => (window as unknown as AnyRecord).state.phase);

      await expect(page.locator("#tableView .bust-title")).toHaveText("You’re out");
      await expect(page.locator("#tableView .bust-detail")).toContainText("leads with 2000");
      const rebuyBox = (await rebuy.boundingBox())!;
      const restartBox = (await restart.boundingBox())!;
      // Side by side in one action row (not a text link under Rebuy).
      expect(Math.abs(restartBox.y - rebuyBox.y)).toBeLessThanOrEqual(2);
      expect(restartBox.x).toBeGreaterThan(rebuyBox.x + rebuyBox.width / 2);
      if (vp.width >= 780) {
        await expect(rebuy.locator("kbd")).toHaveText("Y");
        await expect(restart.locator("kbd")).toBeVisible();
        await expect(restart.locator("kbd")).toHaveText("G");
      } else {
        await expect(restart.locator("kbd")).toBeHidden();
      }

      await rebuy.click();
      await expect(panel).not.toHaveClass(/is-busted/);
      await expect(page.locator("#community .card")).toHaveCount(5);

      await bustHero(page);
      await page.keyboard.press("y");
      await expect(panel).not.toHaveClass(/is-busted/);
      await expect(page.locator("#community .card")).toHaveCount(5);

      await bustHero(page);
      await restart.click();
      await expect.poll(phase).toBe("lobby");

      // G is inert outside the busted panel, in a hand and between normal hands.
      await page.evaluate(() => {
        const w = window as unknown as AnyRecord;
        const room = w.practiceSession.getRoom();
        clearTimeout(room.botTimer);
        room.botTimer = null;
        w.restartCalls = 0;
        const handle = w.practiceSession.handle;
        w.practiceSession.handle = (event: string, payload: unknown) => {
          if (event === "game:restart") w.restartCalls += 1;
          return handle(event, payload);
        };
      });
      const restartCalls = () =>
        page.evaluate(() => (window as unknown as AnyRecord).restartCalls);
      await patchState(page, { canRestartGame: true });
      await page.keyboard.press("g");
      await page.evaluate(() => {
        const session = (window as unknown as AnyRecord).practiceSession;
        const room = session.getRoom();
        room.phase = "complete";
        room.status = "complete";
        room.turn = null;
        session.publish();
      });
      expect(await phase()).toBe("complete");
      expect(
        await page.evaluate(() => (window as unknown as AnyRecord).state.canRestartGame),
      ).toBe(true);
      await page.keyboard.press("g");
      expect(await restartCalls()).toBe(0);
      expect(await phase()).toBe("complete");

      await bustHero(page);
      await restart.evaluate((el: HTMLButtonElement) => (el.disabled = true));
      await page.keyboard.press("g");
      expect(await restartCalls()).toBe(0);
      await restart.evaluate((el: HTMLButtonElement) => (el.disabled = false));
      await page.keyboard.press("g");
      expect(await restartCalls()).toBe(1);
      await expect.poll(phase).toBe("lobby");
      await expect(panel).not.toHaveClass(/is-busted/);
    });
  });
}
