import { test, expect, type Page } from "@playwright/test";
import { VIEWPORTS, openOfflineTable, forceTableState, preparePage, type Theme } from "./fixtures";

async function forceFoldWinRabbit(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { state: Record<string, unknown>; render?: () => void };
    const room = { ...(w.state || {}) } as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const players = (room.players || []).map((p: Record<string, unknown>) =>
      p.isYou
        ? {
            ...p,
            bet: 0,
            folded: false,
            isTurn: false,
            cards: [
              { rank: "A", suit: "♠", code: "As", color: "black" },
              { rank: "K", suit: "♠", code: "Ks", color: "black" },
            ],
          }
        : { ...p, bet: 0, folded: true, isTurn: false, cards: [] },
    );
    w.state = {
      ...room,
      phase: "complete",
      pot: 0,
      toCall: 0,
      currentBet: 0,
      isYourTurn: false,
      turn: null,
      canReady: true,
      isReady: false,
      canRabbitHunt: true,
      rabbitCards: [],
      winners: [{ playerId: "you", name: "Alex", hand: "Everyone folded", amount: 80 }],
      community: [
        { rank: "Q", suit: "♥", code: "Qh", color: "red" },
        { rank: "J", suit: "♥", code: "Jh", color: "red" },
        { rank: "2", suit: "♣", code: "2c", color: "black" },
      ],
      players,
      tournamentMode: false,
    };
    if (typeof w.render === "function") w.render();
  });
}

async function visibleTableMetaKids(page: Page) {
  return page.evaluate(() => {
    const meta = document.querySelector("#tableView .hand-row .table-meta");
    if (!meta) return [];
    return [...meta.children]
      .map((el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const visible =
          cs.display !== "none" &&
          cs.visibility !== "hidden" &&
          Number(cs.opacity) > 0.01 &&
          r.width > 0.5 &&
          r.height > 0.5;
        return {
          id: el.id || null,
          className: el.className,
          visible,
          text: (el.textContent || "").replace(/\s+/g, " ").trim(),
          width: r.width,
          height: r.height,
        };
      })
      .filter((kid) => kid.visible);
  });
}

for (const theme of ["dark", "light"] as Theme[]) {
  for (const viewport of VIEWPORTS) {
    test.describe(`table-meta + rabbit (${theme} ${viewport.name})`, () => {
      test.use({
        viewport: { width: viewport.width, height: viewport.height },
        colorScheme: theme,
      });

      test("mid-hand: only pot chip is visible in table-meta (no empty shells)", async ({
        page,
      }) => {
        await preparePage(page, theme);
        await openOfflineTable(page);
        await forceTableState(page, "in-hand-on-turn");
        await page.evaluate(() => {
          const w = window as unknown as { state: Record<string, unknown>; render?: () => void };
          w.state = { ...w.state, pot: 80, tournamentMode: false };
          if (typeof w.render === "function") w.render();
        });
        await page.waitForTimeout(80);

        const visible = await visibleTableMetaKids(page);
        expect(visible.length, `visible table-meta kids: ${JSON.stringify(visible)}`).toBe(1);
        expect(visible[0]?.text).toMatch(/Pot\s*80/i);
        expect(visible[0]?.className).toMatch(/\bpot-chip\b/);
        expect(visible[0]?.className).not.toMatch(/bust-result|level-chip/);

        // Close button stays out of the meta strip during a normal hand.
        await expect(page.locator("#handReviewCloseBtn")).toBeHidden();
        await expect(page.locator("#bustResultChip")).toBeHidden();
        await expect(page.locator("#levelClock")).toBeHidden();
      });

      test("fold-win rabbit hunt: B badge visible at ≥780px", async ({ page }) => {
        await preparePage(page, theme);
        await openOfflineTable(page);
        await forceFoldWinRabbit(page);
        // Attached even when CSS hides it at ≤779px (same rule as Ready/Chart).
        await page.waitForSelector("#community .card.rabbit-hint .rabbit-shortcut", {
          state: "attached",
        });

        const shortcut = page.locator("#community .card.rabbit-hint .rabbit-shortcut");
        const kbd = shortcut.locator("kbd");
        await expect(kbd).toHaveText(/B/i);

        if (viewport.width >= 780) {
          await expect(shortcut).toBeVisible();
          await expect(kbd).toBeVisible();
          const box = await kbd.boundingBox();
          expect(box, "B badge should have a laid-out box").toBeTruthy();
          expect(box!.width).toBeGreaterThan(8);
          expect(box!.height).toBeGreaterThan(8);

          // Not covered by the control panel / "would have been" label.
          const clear = await page.evaluate(() => {
            const badge = document.querySelector(
              "#community .card.rabbit-hint .rabbit-shortcut kbd",
            ) as HTMLElement | null;
            if (!badge) return { ok: false, reason: "no badge" };
            const hint = badge.closest(".rabbit-hint");
            const revealedFirst = document.querySelector("#community .card.rabbit-first");
            const r = badge.getBoundingClientRect();
            const parent = badge.parentElement as HTMLElement;
            const prevPointer = parent.style.pointerEvents;
            parent.style.pointerEvents = "auto";
            badge.style.pointerEvents = "auto";
            const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            parent.style.pointerEvents = prevPointer;
            badge.style.pointerEvents = "";
            const hitBadge = Boolean(
              top &&
                (top === badge || badge.contains(top) || top === parent || parent.contains(top)),
            );
            return {
              ok: hitBadge && Boolean(hint) && !revealedFirst,
              hit: top?.className || top?.tagName || null,
            };
          });
          expect(clear.ok, `B badge obscured (${JSON.stringify(clear)})`).toBe(true);
        } else {
          // Same ≤779px rule as Ready/Chart — intentionally hidden on phones.
          await expect(shortcut).toBeHidden();
        }
      });
    });
  }
}
