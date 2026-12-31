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

/** Top pad above first content vs bottom pad below last button (content-sized panel). */
async function measureContentPadding(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector("#tableView .control-panel")!;
    const rootBox = root.getBoundingClientRect();
    const hand = root.querySelector(".hand-row") as HTMLElement | null;
    const handVisible = hand && getComputedStyle(hand).display !== "none";
    const first = handVisible
      ? hand!
      : (root.querySelector(".bust-block") as HTMLElement) ||
        (root.querySelector("#turnInfo") as HTMLElement);
    const buttons = root.querySelectorAll(
      "#gameButtons > button[data-bust-action], .bust-actions > button",
    );
    const lastBtn = buttons[buttons.length - 1] as HTMLElement;
    const turn = root.querySelector("#turnInfo") as HTMLElement | null;
    const turnVisible = turn && getComputedStyle(turn).display !== "none";
    const actions = handVisible
      ? (root.querySelector("#gameButtons") as HTMLElement)
      : (root.querySelector(".bust-actions") as HTMLElement) ||
        (root.querySelector("#gameButtons") as HTMLElement);
    const promptBottom = turnVisible
      ? turn!.getBoundingClientRect().bottom
      : (root.querySelector(".bust-detail") || root.querySelector(".bust-title"))!.getBoundingClientRect()
          .bottom;
    return {
      topPad: first.getBoundingClientRect().top - rootBox.top,
      bottomPad: rootBox.bottom - lastBtn.getBoundingClientRect().bottom,
      textToButton: actions.getBoundingClientRect().top - promptBottom,
      titleLeft:
        (root.querySelector(".bust-title") as HTMLElement).getBoundingClientRect().left -
        rootBox.left,
      chipTop: (root.querySelector("#bustResultChip") as HTMLElement | null)?.getBoundingClientRect()
        .top,
      cardsTop: (root.querySelector("#heroHand") as HTMLElement | null)?.getBoundingClientRect().top,
      resultText: (root.querySelector("#bustResultChip .bust-result-head") as HTMLElement | null)
        ?.textContent,
    };
  });
}

for (const vp of VIEWPORTS) {
  test.describe(`bust panel ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("sizes to content with even top/bottom padding", async ({ page }) => {
      await openOfflineTable(page);
      const panel = page.locator("#tableView .control-panel");
      await forceTableState(page, "in-hand-on-turn");
      // Live prompt → action gap (bust panels must use the same rhythm).
      const inHandTextToButtonGap = await page.evaluate(() => {
        const root = document.querySelector("#tableView .control-panel")!;
        const turn = root.querySelector("#turnInfo")!;
        const buttons = root.querySelector("#gameButtons")!;
        return buttons.getBoundingClientRect().top - turn.getBoundingClientRect().bottom;
      });

      for (const scene of ["busted", "money-buy-in"] as const) {
        await forceTableState(page, scene);
        await expect(panel).toHaveClass(/is-busted/);
        await expect(panel).toHaveClass(/is-busted-hand/);
        await expect(panel).not.toHaveClass(/is-busted-idle/);
        // Last-hand board stays on the table.
        await expect(page.locator("#community .card")).toHaveCount(5);
        await expect(page.locator("#community .card.back")).toHaveCount(0);
        // Hole cards in the usual top-left spot; result chip replaces the pot.
        await expect(page.locator("#tableView #heroHand .card")).toHaveCount(2);
        await expect(
          page.locator("#tableView .hand-row .pot-chip:not(.bust-result-chip)"),
        ).toBeHidden();
        await expect(page.locator("#tableView #bustResultChip")).toBeVisible();
        await expect(page.locator("#tableView #bustResultChip .bust-result-head")).toContainText(
          "won",
        );
        await expect(page.locator("#tableView #bustResultChip .bust-result-how")).toContainText(
          "with Two Pair",
        );
        // Prompt + actions on the normal tracks (not a centered bust-block).
        await expect(page.locator("#tableView .bust-block")).toHaveCount(0);
        await expect(page.locator("#tableView #turnInfo .bust-title")).toHaveText(
          scene === "busted" ? "You’re out" : "Out of chips",
        );
        const buttons = page.locator("#tableView #gameButtons > button[data-bust-action]");
        await expect(buttons).toHaveCount(scene === "busted" ? 2 : 1);

        const layout = await measureContentPadding(page);
        // Content-sized: bottom pad under the last button ≈ top pad above the cards row.
        expect(Math.abs(layout.topPad - layout.bottomPad)).toBeLessThanOrEqual(2);
        // Prompt → buttons gap matches the live in-hand prompt → action gap.
        expect(Math.abs(layout.textToButton - inHandTextToButtonGap)).toBeLessThanOrEqual(2);
        // Left-aligned like the rest of the game's panel text (not centered).
        expect(layout.titleLeft).toBeLessThanOrEqual(24);
        // Result chip top-aligns with the hole cards.
        expect(Math.abs((layout.chipTop || 0) - (layout.cardsTop || 0))).toBeLessThanOrEqual(2);
        // Explicit spaces in "Name won N".
        expect(layout.resultText).toMatch(/\S won /);
      }

      // No last-hand data: content-sized title+actions block.
      await forceTableState(page, "busted");
      await page.evaluate(() => {
        const w = window as unknown as AnyRecord;
        w.state = {
          ...w.state,
          winners: [],
          community: [],
          players: (w.state.players || []).map((player: AnyRecord) => ({
            ...player,
            cards: [],
          })),
        };
        w.render();
      });
      await expect(panel).toHaveClass(/is-busted/);
      await expect(panel).toHaveClass(/is-busted-idle/);
      await expect(panel).not.toHaveClass(/is-busted-hand/);
      await expect(page.locator("#tableView #heroHand .card")).toHaveCount(0);
      await expect(page.locator("#tableView #bustResultChip")).toBeHidden();
      await expect(
        page.locator("#tableView .hand-row .pot-chip:not(.bust-result-chip)"),
      ).toBeHidden();

      const block = page.locator("#tableView .bust-block");
      await expect(block).toBeVisible();
      await expect(page.locator("#tableView .bust-title")).toBeVisible();
      await expect(page.locator("#tableView .bust-actions > button")).toHaveCount(2);

      const idleLayout = await measureContentPadding(page);
      expect(Math.abs(idleLayout.topPad - idleLayout.bottomPad)).toBeLessThanOrEqual(2);
      expect(Math.abs(idleLayout.textToButton - inHandTextToButtonGap)).toBeLessThanOrEqual(2);
      expect(idleLayout.titleLeft).toBeLessThanOrEqual(24);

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
      await expect(page.locator("#tableView #bustResultChip")).toBeVisible();
      await expect(page.locator("#tableView #bustResultChip .bust-result-how")).toHaveText(
        "Everyone folded",
      );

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
      await expect(
        page.locator("#tableView .hand-row .pot-chip:not(.bust-result-chip)"),
      ).toBeVisible();
      await expect(page.locator("#tableView #bustResultChip")).toBeHidden();
      await expect(page.locator("#tableView #turnInfo .bust-title")).toHaveText("Out of chips");
    });

    test("Rebuy and Restart work by click and by shortcut", async ({ page }) => {
      await openBustedPractice(page);
      const panel = page.locator("#tableView .control-panel");
      // Practice bust clears hands → idle fallback; actions still work.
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
