import { test, expect, type Page, type Locator } from "@playwright/test";
import {
  VIEWPORTS,
  type Theme,
  gotoFresh,
  openOfflineTable,
  forceTableState,
  openGameMenu,
} from "./fixtures";

/**
 * Lean visual coverage: actionable panels/menus plus a few high-churn
 * surfaces (showdown, off-turn, welcome) at
 * 375/1280 × light/dark. Element-cropped (not full page) to keep
 * total PNG size under ~1.5MB.
 */
const THEMES: Theme[] = ["dark", "light"];

async function stabilize(page: Page) {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        caret-color: transparent !important;
        transition: none !important;
        animation: none !important;
      }
    `,
  });
}

async function shot(target: Locator, name: string) {
  await expect(target).toHaveScreenshot(`${name}.png`, {
    animations: "disabled",
    // Element shots are smaller; allow light AA/subpixel noise.
    maxDiffPixelRatio: 0.02,
  });
}

/** Clip a union of element boxes (e.g. board + seats) without full felt chrome. */
async function shotUnion(page: Page, locators: Locator[], name: string) {
  const boxes = [];
  for (const loc of locators) {
    await loc.waitFor({ state: "visible", timeout: 10000 });
    const box = await loc.boundingBox();
    if (box) boxes.push(box);
  }
  if (!boxes.length) throw new Error(`No bounding boxes for ${name}`);
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  await expect(page).toHaveScreenshot(`${name}.png`, {
    animations: "disabled",
    maxDiffPixelRatio: 0.02,
    clip: {
      x: Math.max(0, Math.floor(x)),
      y: Math.max(0, Math.floor(y)),
      width: Math.ceil(right - x),
      height: Math.ceil(bottom - y),
    },
  });
}


for (const theme of THEMES) {
  for (const vp of VIEWPORTS) {
    test.describe(`${theme} ${vp.name}`, () => {
      test.use({
        colorScheme: theme,
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
      });

      test(`in-hand-on-turn`, async ({ page }) => {
        await openOfflineTable(page);
        await forceTableState(page, "in-hand-on-turn");
        await stabilize(page);
        // Panel + seat strip: the actionable surface (not full-bleed felt).
        await shot(page.locator("#tableView .control-panel"), `${theme}-${vp.name}-in-hand-on-turn`);
      });

      test(`in-hand-off-turn`, async ({ page }) => {
        await openOfflineTable(page);
        await forceTableState(page, "in-hand-off-turn");
        await stabilize(page);
        // Controls rendered but disabled while waiting on another seat.
        await shot(page.locator("#tableView .control-panel"), `${theme}-${vp.name}-in-hand-off-turn`);
      });

      test(`showdown`, async ({ page }) => {
        await openOfflineTable(page);
        await forceTableState(page, "showdown");
        await page.waitForSelector("#tableView #community .card", { timeout: 10000 });
        await page.waitForSelector("#tableView .shown-hand .card", { timeout: 10000 });
        await stabilize(page);
        // Stack board + seats + revealed holes into a dense crop (no empty felt / panel).
        await page.addStyleTag({
          content: `
            #tableView .topbar,
            #tableView .control-panel { display: none !important; }
            #tableView .felt {
              display: flex !important;
              flex-direction: column !important;
              align-items: stretch !important;
              gap: 10px !important;
              padding: 12px !important;
              min-height: 0 !important;
              height: auto !important;
              background: var(--color-bg, #121212) !important;
              background-image: none !important;
            }
            #tableView .community {
              position: static !important;
              top: auto !important;
              left: auto !important;
              transform: none !important;
              align-self: center !important;
            }
            #tableView .players {
              position: static !important;
              inset: auto !important;
              max-height: none !important;
              overflow: visible !important;
            }
            #tableView .players > :first-child { margin-top: 0 !important; }
          `,
        });
        await shotUnion(
          page,
          [page.locator("#tableView #community"), page.locator("#tableView #players")],
          `${theme}-${vp.name}-showdown`,
        );
      });

      // Hand-end panel: offline Ready up vs online Ready + Show hand.
      // 375 only — side-by-side comparison for the post-hand row.
      if (vp.name === "375") {
        test(`hand-end-offline`, async ({ page }) => {
          await openOfflineTable(page);
          await forceTableState(page, "hand-end-offline");
          await page.waitForSelector("#tableView .control-panel.is-result", { timeout: 10000 });
          await page.waitForFunction(() => {
            const buttons = Array.from(
              document.querySelectorAll<HTMLButtonElement>(
                "#tableView .control-panel.is-result .game-buttons > button",
              ),
            );
            return (
              buttons.some((btn) => /Ready up/i.test(btn.textContent || "")) &&
              buttons.every((btn) => !/Review hand/i.test(btn.textContent || ""))
            );
          });
          await stabilize(page);
          await shot(
            page.locator("#tableView .control-panel"),
            `${theme}-${vp.name}-hand-end-offline`,
          );
        });

        test(`hand-end-online`, async ({ page }) => {
          await openOfflineTable(page);
          await forceTableState(page, "hand-end-online");
          await page.waitForSelector("#tableView .control-panel.is-result", { timeout: 10000 });
          await page.waitForFunction(() => {
            const buttons = Array.from(
              document.querySelectorAll<HTMLButtonElement>(
                "#tableView .control-panel.is-result .game-buttons > button",
              ),
            );
            return (
              buttons.some((btn) => /Show hand/i.test(btn.textContent || "")) &&
              buttons.every((btn) => !btn.classList.contains("text-action-link"))
            );
          });
          await stabilize(page);
          await shot(
            page.locator("#tableView .control-panel"),
            `${theme}-${vp.name}-hand-end-online`,
          );
        });
      }

      test(`welcome`, async ({ page }) => {
        await gotoFresh(page, "/");
        await page.waitForSelector("#joinForm.join-panel, #welcome .join-panel");
        await stabilize(page);
        await shot(page.locator("#welcome .join-panel").first(), `${theme}-${vp.name}-welcome`);
      });

      test(`welcome-tournament`, async ({ page }) => {
        await gotoFresh(page, "/");
        await page.waitForSelector("#tournamentModeInput");
        await page.check("#tournamentModeInput");
        await page.waitForFunction(
          () =>
            (document.querySelector("#blindFields") as HTMLElement | null)?.classList.contains(
              "hidden",
            ) === true,
        );
        await stabilize(page);
        await shot(
          page.locator("#welcome .join-panel").first(),
          `${theme}-${vp.name}-welcome-tournament`,
        );
      });

      test(`tournament-level-clock`, async ({ page }) => {
        await openOfflineTable(page);
        await forceTableState(page, "tournament-level-clock");
        await page.waitForSelector("#levelClock:not(.hidden)");
        await stabilize(page);
        await shot(page.locator("#tableView .hand-row"), `${theme}-${vp.name}-tournament-level-clock`);
      });

      test(`tournament-eliminated`, async ({ page }) => {
        await openOfflineTable(page);
        await forceTableState(page, "tournament-eliminated");
        await page.waitForFunction(() =>
          Boolean(document.querySelector("#turnInfo")?.textContent?.includes("eliminated")),
        );
        // Mid-event: level clock must show a live countdown (not "—").
        await page.waitForFunction(() => {
          const clock = document.querySelector("#levelClockValue");
          const text = clock?.textContent?.trim() || "";
          return Boolean(text) && text !== "—" && text !== "Soon";
        });
        await stabilize(page);
        await shot(page.locator("#tableView .control-panel"), `${theme}-${vp.name}-tournament-eliminated`);
      });

      test(`busted`, async ({ page }) => {
        await openOfflineTable(page);
        await forceTableState(page, "busted");
        await page.waitForSelector("#tableView .control-panel.is-busted");
        await stabilize(page);
        await shot(page.locator("#tableView .control-panel"), `${theme}-${vp.name}-busted`);
      });

      test(`tournament-results`, async ({ page }) => {
        await openOfflineTable(page);
        await forceTableState(page, "tournament-results");
        await page.waitForSelector("#scoreView:not(.hidden)");
        await stabilize(page);
        await shot(page.locator("#scoreView .score-panel").first(), `${theme}-${vp.name}-tournament-results`);
      });






      test(`game-menu`, async ({ page }) => {
        await openOfflineTable(page);
        await forceTableState(page, "lobby-waiting");
        await openGameMenu(page);
        await stabilize(page);
        await shot(page.locator("#gameMenuModal .modal-panel"), `${theme}-${vp.name}-game-menu`);
      });

    });
  }
}
