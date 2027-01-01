import { test, expect } from "@playwright/test";
import {
  VIEWPORTS,
  openOfflineTable,
  forceTableState,
  forceCrowdedShowdown,
  forceCrowdedInHand,
} from "./fixtures";

const LAYOUT_VIEWPORTS = [
  ...VIEWPORTS,
  { name: "390", width: 390, height: 844 },
] as const;

async function panelMetrics(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const panel = document.querySelector(".control-panel");
    const players = document.querySelector("#players");
    const rect = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    return {
      panel: rect(panel),
      players: rect(players),
    };
  });
}

function nearlyEqual(a: number, b: number, tol = 1) {
  return Math.abs(a - b) <= tol;
}

for (const vp of LAYOUT_VIEWPORTS) {
  test.describe(`layout ${vp.name}`, () => {
    test.use({
      colorScheme: "dark",
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 1,
    });

    test("panel height/position stable on-turn vs off-turn vs after fold vs between hands", async ({
      page,
    }) => {
      await openOfflineTable(page);

      await forceTableState(page, "in-hand-on-turn");
      await page.waitForTimeout(100);
      const onTurn = await panelMetrics(page);

      await forceTableState(page, "in-hand-off-turn");
      await page.waitForTimeout(100);
      const offTurn = await panelMetrics(page);

      // Armed Check/Fold must not shift panel geometry vs unarmed off-turn.
      await page.evaluate(() => {
        const w = window as unknown as {
          checkFoldSession?: { armed: boolean; armedToCall: number; handNumber: number | null };
          CheckFold?: { arm: (s: unknown, toCall: unknown, hand: unknown) => void };
          state: Record<string, unknown>;
          render?: () => void;
        };
        if (w.checkFoldSession && w.CheckFold?.arm) {
          w.CheckFold.arm(w.checkFoldSession, w.state?.toCall ?? 20, w.state?.handNumber ?? 1);
        } else if (w.checkFoldSession) {
          w.checkFoldSession.armed = true;
          w.checkFoldSession.armedToCall = Number(w.state?.toCall) || 20;
          w.checkFoldSession.handNumber = Number(w.state?.handNumber) || 1;
        }
        if (typeof w.render === "function") w.render();
      });
      await page.waitForTimeout(100);
      const offTurnArmed = await panelMetrics(page);
      expect(
        nearlyEqual(offTurnArmed.panel!.y, offTurn.panel!.y),
        "armed Check/Fold panel y drifted",
      ).toBe(true);
      expect(
        nearlyEqual(offTurnArmed.panel!.height, offTurn.panel!.height, 2),
        "armed Check/Fold panel height drifted",
      ).toBe(true);
      await page.evaluate(() => {
        const w = window as unknown as {
          checkFoldSession?: { armed: boolean; armedToCall: number; handNumber: number | null };
          CheckFold?: { disarm: (s: unknown) => void };
          render?: () => void;
        };
        if (w.checkFoldSession && w.CheckFold?.disarm) w.CheckFold.disarm(w.checkFoldSession);
        else if (w.checkFoldSession) {
          w.checkFoldSession.armed = false;
          w.checkFoldSession.armedToCall = 0;
          w.checkFoldSession.handNumber = null;
        }
        if (typeof w.render === "function") w.render();
      });
      await page.waitForTimeout(80);

      // Folded hero still in-hand: reuse off-turn fixture with folded flag.
      await page.evaluate(() => {
        const w = window as unknown as { state: Record<string, unknown>; render?: () => void };
        const room = { ...(w.state || {}) } as {
          players: Array<Record<string, unknown>>;
          isYourTurn: boolean;
        };
        room.isYourTurn = false;
        room.players = (room.players || []).map((p) =>
          p.isYou ? { ...p, folded: true, isTurn: false } : p,
        );
        w.state = room;
        if (typeof w.render === "function") w.render();
      });
      await page.waitForTimeout(100);
      const afterFold = await panelMetrics(page);

      await forceTableState(page, "lobby-waiting");
      await page.waitForTimeout(100);
      const betweenHands = await panelMetrics(page);

      expect(onTurn.panel).toBeTruthy();
      expect(offTurn.panel).toBeTruthy();
      expect(afterFold.panel).toBeTruthy();
      expect(betweenHands.panel).toBeTruthy();

      // On/off turn and after fold: same panel y and height (layout-stability contract).
      for (const [label, sample] of [
        ["off-turn", offTurn],
        ["after-fold", afterFold],
      ] as const) {
        expect(
          nearlyEqual(sample.panel!.y, onTurn.panel!.y),
          `${label} panel y drifted`,
        ).toBe(true);
        expect(
          nearlyEqual(sample.panel!.height, onTurn.panel!.height, 2),
          `${label} panel height drifted`,
        ).toBe(true);
        expect(
          nearlyEqual(sample.players!.y, onTurn.players!.y, 2),
          `${label} players y drifted`,
        ).toBe(true);
      }

      // Pre-hand lobby may compact; x origin must stay put.
      expect(
        nearlyEqual(betweenHands.panel!.x, onTurn.panel!.x, 2),
        "between-hands panel x drifted",
      ).toBe(true);
      expect(
        nearlyEqual(betweenHands.players!.x, onTurn.players!.x, 2),
        "between-hands players x drifted",
      ).toBe(true);
    });

    test("panel height/top identical for in-hand and post-hand Ready up", async ({
      page,
    }) => {
      await openOfflineTable(page);

      await forceTableState(page, "in-hand-on-turn");
      await page.waitForTimeout(80);
      const inHand = await panelMetrics(page);

      // Post-hand Ready up keeps last-hand hole cards (full footprint, not compact lobby).
      await page.evaluate(() => {
        const w = window as unknown as { state: Record<string, unknown>; render?: () => void };
        const room = { ...(w.state || {}) } as {
          phase: string;
          pot: number;
          toCall: number;
          currentBet: number;
          isYourTurn: boolean;
          turn: string | null;
          canReady: boolean;
          isReady: boolean;
          winners: unknown[];
          community: unknown[];
          players: Array<Record<string, unknown>>;
        };
        room.phase = "complete";
        room.pot = 0;
        room.toCall = 0;
        room.currentBet = 0;
        room.isYourTurn = false;
        room.turn = null;
        room.canReady = true;
        room.isReady = false;
        room.winners = [
          { playerId: "you", name: "Alex", hand: "Pair of Aces", amount: 120, amountCents: 0 },
        ];
        room.community = [];
        room.players = (room.players || []).map((p) => ({
          ...p,
          bet: 0,
          // Keep hero hole cards; clear everyone else (spectator-empty is a different case).
          cards: p.isYou ? p.cards : [],
          folded: false,
          allIn: false,
          isTurn: false,
          ready: p.isYou ? false : true,
          stack: 1000,
        }));
        w.state = room;
        if (typeof w.render === "function") w.render();
      });
      await page.waitForTimeout(80);
      const postHand = await panelMetrics(page);

      expect(inHand.panel).toBeTruthy();
      expect(
        nearlyEqual(postHand.panel!.height, inHand.panel!.height, 2),
        `post-hand panel height drifted (${postHand.panel!.height} vs ${inHand.panel!.height})`,
      ).toBe(true);
      expect(
        nearlyEqual(postHand.panel!.y, inHand.panel!.y, 2),
        `post-hand panel top drifted (${postHand.panel!.y} vs ${inHand.panel!.y})`,
      ).toBe(true);
      expect(
        nearlyEqual(postHand.players!.y, inHand.players!.y, 2),
        "post-hand players y drifted",
      ).toBe(true);

      // Spectator / no hole cards: panel shrinks (no reserved empty hero band).
      await page.evaluate(() => {
        const w = window as unknown as { state: Record<string, unknown>; render?: () => void };
        const room = { ...(w.state || {}) } as {
          players: Array<Record<string, unknown>>;
        };
        room.players = (room.players || []).map((p) => ({ ...p, cards: [] }));
        w.state = room;
        if (typeof w.render === "function") w.render();
      });
      await page.waitForTimeout(80);
      const noCards = await panelMetrics(page);
      expect(
        noCards.panel!.height + 2 < inHand.panel!.height,
        `empty hero should shrink panel (${noCards.panel!.height} vs ${inHand.panel!.height})`,
      ).toBe(true);
    });

    test("seat columns align and table does not overflow horizontally", async ({ page }) => {
      await openOfflineTable(page, "Alexandrine1");
      await forceTableState(page, "in-hand-on-turn");
      await page.waitForTimeout(100);

      const metrics = await page.evaluate(() => {
        const rows = [...document.querySelectorAll("#players .table-player-row")];
        const col = (row: Element, sel: string) => {
          const el = row.querySelector(sel);
          if (!el) return null;
          const b = el.getBoundingClientRect();
          return { left: b.left, right: b.right };
        };
        const actionLefts = rows.map((r) => col(r, ".player-action")?.left).filter((n) => n != null);
        const stackLefts = rows.map((r) => col(r, ".player-stack")?.left).filter((n) => n != null);
        const spread = (xs: number[]) =>
          xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
        const felt = document.querySelector(".felt")?.getBoundingClientRect();
        const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
        return {
          statusSpread: spread(actionLefts as number[]),
          stackSpread: spread(stackLefts as number[]),
          overflowX,
          feltWidth: felt?.width || 0,
        };
      });

      expect(metrics.statusSpread, "status column drifted across seats").toBeLessThanOrEqual(1);
      expect(metrics.stackSpread, "stack column drifted across seats").toBeLessThanOrEqual(1);
      expect(metrics.overflowX, "page scrolls horizontally").toBe(false);
      expect(metrics.feltWidth).toBeGreaterThan(0);
    });
  });
}

async function revealCardContainment(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const panel = document.querySelector(".control-panel")?.getBoundingClientRect();
    const players = document.querySelector("#players")?.getBoundingClientRect();
    const revealRows = [...document.querySelectorAll("#players .table-player-row.shown-hand-card")];
    const rows = revealRows.map((row) => {
      const rr = row.getBoundingClientRect();
      const cards = [...row.querySelectorAll(".shown-hand .card")].map((card) => {
        const cr = card.getBoundingClientRect();
        return {
          contained:
            cr.top >= rr.top - 0.5 &&
            cr.bottom <= rr.bottom + 0.5 &&
            cr.left >= rr.left - 0.5 &&
            cr.right <= rr.right + 0.5,
          cardH: cr.height,
          rowH: rr.height,
        };
      });
      return {
        rowH: rr.height,
        allContained: cards.length > 0 && cards.every((c) => c.contained),
        cards,
      };
    });
    return {
      panelY: panel?.y ?? null,
      panelH: panel?.height ?? null,
      playersH: players?.height ?? null,
      revealCount: revealRows.length,
      rows,
    };
  });
}

/** Crowded seat lists auto-scroll so the acting row stays inside `#players` bounds. */
for (const vp of [
  { name: "375", width: 375, height: 667 },
  { name: "1280", width: 1280, height: 800 },
] as const) {
  test.describe(`players list auto-scroll ${vp.name}`, () => {
    test.use({
      colorScheme: "dark",
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 1,
    });

    test("9-player table keeps a lower acting seat within #players visible bounds", async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openOfflineTable(page);
      await forceCrowdedInHand(page, {
        playerCount: 9,
        actingIndex: 8,
        offline: true,
      });
      await page.waitForSelector("#players .table-player-row.turn", { timeout: 10000 });
      // Instant scroll with reduced motion; give rAF + sync a beat.
      await page.waitForTimeout(200);
      await page.evaluate(() => {
        const win = window as unknown as {
          syncPlayersListAutoScroll?: (opts?: { forceVisible?: boolean }) => void;
          playersListUserScrollAt?: number;
        };
        win.playersListUserScrollAt = 0;
        win.syncPlayersListAutoScroll?.({ forceVisible: true });
      });
      await page.waitForTimeout(50);

      const measured = await page.evaluate(() => {
        const container = document.querySelector("#players");
        const row = document.querySelector("#players .table-player-row.turn");
        if (!container || !row) return null;
        const c = container.getBoundingClientRect();
        const r = row.getBoundingClientRect();
        return {
          overflows: container.scrollHeight - container.clientHeight > 1,
          scrollTop: container.scrollTop,
          pageScrollY: window.scrollY,
          contained:
            r.top >= c.top - 1 &&
            r.bottom <= c.bottom + 1 &&
            r.left >= c.left - 1 &&
            r.right <= c.right + 1,
          actingName: row.querySelector(".seat-name-text")?.textContent || "",
        };
      });

      expect(measured, "expected acting seat metrics").not.toBeNull();
      if (vp.name === "375") {
        expect(measured!.overflows, "9 seats should overflow the capped list on mobile").toBe(
          true,
        );
      }
      expect(measured!.contained, "acting row must sit inside #players viewport").toBe(true);
      expect(measured!.actingName).toMatch(/Player8/);
      expect(measured!.pageScrollY, "must not scroll the page/window").toBe(0);
    });
  });
}

/** Crowded showdowns must keep sm hole cards inside reveal rows (no flex-shrink squash). */
for (const vp of [
  { name: "375", width: 375, height: 667 },
  { name: "393", width: 393, height: 852 },
] as const) {
  test.describe(`showdown reveal containment ${vp.name}`, () => {
    test.use({
      colorScheme: "dark",
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 1,
    });

    for (const mode of ["online", "offline"] as const) {
      for (const playerCount of [6, 9] as const) {
        test(`${mode} ${playerCount}-player showdown cards stay inside reveal rows`, async ({
          page,
        }) => {
          await openOfflineTable(page);
          await forceTableState(page, "in-hand-on-turn");
          await page.waitForTimeout(80);
          const baseline = await panelMetrics(page);

          const revealCount = playerCount === 6 ? 2 : 3;
          await forceCrowdedShowdown(page, {
            playerCount,
            revealCount,
            offline: mode === "offline",
          });
          await page.waitForSelector("#players .shown-hand .card", { timeout: 10000 });
          await page.waitForTimeout(100);

          const measured = await revealCardContainment(page);
          expect(measured.revealCount, "expected reveal rows").toBe(revealCount);
          for (const [i, row] of measured.rows.entries()) {
            expect(row.allContained, `reveal row ${i} cards overflow row (h=${row.rowH})`).toBe(
              true,
            );
            expect(row.rowH, `reveal row ${i} still locked near seat min-height`).toBeGreaterThan(50);
          }

          // Action panel y/height stay put; crowded seats scroll inside #players.
          const after = await panelMetrics(page);
          expect(nearlyEqual(after.panel!.y, baseline.panel!.y, 2), "panel y drifted").toBe(true);
          expect(
            nearlyEqual(after.panel!.height, baseline.panel!.height, 2),
            "panel height drifted",
          ).toBe(true);
        });
      }
    }
  });
}
