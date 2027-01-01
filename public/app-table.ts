/**
 * Undealt board slot after a fold-win: a face-down card the viewer can tap to reveal
 * the rest of the board. Pure placeholder; carries no card data.
 * The first slot shows the same `<kbd>` shortcut badge as Ready/Chart (desktop only).
 */
function rabbitFaceDownTemplate(withHint: boolean) {
  const shortcut = keybindLabel(keybinds.showBoard);
  const label = `Show the rest of the board${shortcut ? ` (${shortcut})` : ""}`;
  let shortcutHint = "";
  if (withHint && shortcut) {
    const badge =
      typeof HoldemUI !== "undefined" && HoldemUI.keyBadgeHtml
        ? HoldemUI.keyBadgeHtml(shortcut)
        : `<kbd aria-hidden="true">${escapeHtml(shortcut)}</kbd>`;
    shortcutHint = `<span class="rabbit-shortcut" aria-hidden="true">${badge}</span>`;
  }
  // role="button" (not <button>) so deck themes keep styling the card back on hover.
  return `<div role="button" tabindex="0" class="card back rabbit-facedown${withHint ? " rabbit-hint" : ""}" data-rabbit-reveal aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"><span></span><span></span>${shortcutHint}</div>`;
}

function render() {
  if (!state) return;
  const room = state;
  const isFirstTableRender = lastCommunitySignature === null;
  showTable(room);
  const offline = isOfflineSession();
  roomCode.textContent = offline ? "Offline" : room.id;
  roomCodeBtn.classList.toggle("offline-practice", offline);
  roomCodeBtn.disabled = offline;
  const roomEyebrow = roomCodeBtn.querySelector(".eyebrow");
  if (roomEyebrow) roomEyebrow.textContent = offline ? "Mode" : "Room";
  menuRoomCode.textContent = offline ? "Offline" : room.id;
  if (menuRoomEyebrow) menuRoomEyebrow.textContent = offline ? "Mode" : "Room";
  potValue.textContent = formatAmount(room.pot, room.potCents);
  if (lastPot !== null && lastPot !== room.pot) {
    replayAnimation(potValue.closest("div"), "value-changed", 480);
  }
  lastPot = room.pot;
  syncBustResultChip(room);
  syncLevelCountdown();
  if (watchingCountEl) {
    const count = Number(room.watchingCount) || 0;
    watchingCountEl.textContent = count > 0 ? `${count} watching` : "";
    watchingCountEl.classList.toggle("hidden", count <= 0);
  }

  // "Would have been" cards (rabbit hunt) fill the empty slots after a fold-win.
  const rabbitCards = room.rabbitCards || [];
  const boardCards = [...room.community, ...rabbitCards];
  const canRevealBoard = Boolean(room.canRabbitHunt) && !isSpectatorView();
  const communitySignature = `${boardCards
    .map((card) => card?.code || `${card?.rank || ""}${card?.suit || ""}`)
    .join("|")}${canRevealBoard ? "|tap" : ""}`;
  const expectedCommunityCards = room.phase === "lobby" ? 0 : 5;
  if (
    communitySignature !== lastCommunitySignature ||
    community.children.length !== expectedCommunityCards
  ) {
    const previousCommunity = lastCommunitySignature ? lastCommunitySignature.split("|") : [];
    const isInitialBoard = community.children.length === 0 && room.phase !== "lobby";
    const newCommunityCardCount = boardCards.filter((card, index) => {
      const cardCode = card?.code || `${card?.rank || ""}${card?.suit || ""}`;
      return Boolean(card && previousCommunity[index] !== cardCode);
    }).length;
    community.innerHTML =
      room.phase === "lobby"
        ? ""
        : Array.from({ length: 5 }, (_, index) => {
            const card = boardCards[index] || null;
            const cardCode = card?.code || `${card?.rank || ""}${card?.suit || ""}`;
            const isNewCard =
              isInitialBoard || Boolean(card && previousCommunity[index] !== cardCode);
            const rabbitIndex = index - room.community.length;
            const rabbitClass =
              card && rabbitIndex >= 0
                ? ` rabbit-card${rabbitIndex === 0 ? " rabbit-first" : ""}`
                : "";
            if (!card && canRevealBoard) {
              return rabbitFaceDownTemplate(index === room.community.length);
            }
            return cardTemplate(card, `${isNewCard ? "card-entering" : ""}${rabbitClass}`.trim());
          }).join("");
    lastCommunitySignature = communitySignature;
    if (!isFirstTableRender && newCommunityCardCount) tableSounds.deal(newCommunityCardCount);
  }
  const feltElement = document.querySelector(".felt") as HTMLElement | null;
  if (lastPhase && lastPhase !== room.phase) replayAnimation(feltElement, "street-change", 650);
  feltElement?.classList.toggle("showdown-wait", room.phase === "showdown");
  lastPhase = room.phase;

  const entries = (room.actionLog || []).filter((entry) => entry.phase !== "lobby");
  const latestEntryId = entries.at(-1)?.id || "";
  const hasNewAction = Boolean(latestEntryId && latestEntryId !== lastActionEntryId);
  const feedScroll = captureActionFeedScroll();
  players.innerHTML = renderActionFeed(hasNewAction ? latestEntryId : "");
  restoreActionFeedScroll(feedScroll);
  if (hasNewAction) replayAnimation(players, "feed-updated", 420);
  if (hasNewAction && !isFirstTableRender) playActionSound(entries.at(-1));
  lastActionEntryId = latestEntryId;
  bindPlayersListScrollGuard();

  const hero = activeHero();
  // Pre-deal / lobby / game-over: never paint hole cards (also clears stale DOM
  // when lastHeroSignature was reset without wiping #heroHand).
  const showHeroCards =
    room.phase !== "lobby" && room.phase !== "gameover" && Boolean(hero?.cards?.length);
  const heroSignature = showHeroCards
    ? hero!.cards.map((card) => card?.code || `${card?.rank || ""}${card?.suit || ""}`).join("|")
    : "";
  if (!showHeroCards) {
    if (lastHeroSignature !== "" || heroHand.children.length > 0) {
      heroCardsHidden = false;
      heroHand.innerHTML = "";
      updateHeroCardVisibility();
      lastHeroSignature = "";
    }
  } else if (heroSignature !== lastHeroSignature) {
    heroCardsHidden = false;
    heroHand.innerHTML = hero!.cards.map((card) => cardTemplate(card)).join("");
    updateHeroCardVisibility();
    replayAnimation(heroHand, "cards-entering", 720);
    if (heroSignature && !document.hidden) tableSounds.deal(hero?.cards?.length || 1);
    lastHeroSignature = heroSignature;
  }
  const winnerMarkup = room.winners
    .map((winner) => {
      const winnerPlayer = room.players.find(
        (player) => player.id === winner.playerId || player.name === winner.name,
      );
      const how = winnerHowText(winner.hand);
      return `
      <div class="result-line" ${playerColorStyle(winnerPlayer)}>
        <span class="result-head"><span class="seat-name">${escapeHtml(winner.name)}</span> wins <span class="result-amount">${formatAmount(winner.amount, winner.amountCents)}</span></span>
        ${how ? `<span class="result-how">${escapeHtml(how)}</span>` : ""}
      </div>
    `;
    })
    .join("");
  if (winnerMarkup !== lastWinnerSignature) {
    winnerList.innerHTML = winnerMarkup;
    if (winnerMarkup) {
      replayAnimation(winnerList, "winner-entering", 800);
      if (!document.hidden) tableSounds.win();
    }
    lastWinnerSignature = winnerMarkup;
  }

  renderControls(hero);
  syncTurnCountdown();
  syncReadyCountdown();
  if (!gameMenuModal.classList.contains("hidden")) {
    renderMenuPlayers();
    addBotBtn.classList.toggle("hidden", !room?.canAddBot || isSpectatorView());
    renderShotClockChoices();
    renderReadyTimerChoices();
    renderRabbitHuntChoices();
    const menuHero = activeHero();
    sitOutBtn.classList.toggle(
      "hidden",
      !menuHero || isSpectatorView() || room?.phase === "gameover",
    );
    if (menuHero) sitOutBtn.textContent = menuHero.sittingOut ? "Sit back in" : "Sit out";
  }
  requestAnimationFrame(() => {
    restoreActionFeedScroll(feedScroll);
    syncPlayersListAutoScroll();
  });
}

/**
 * Optional "Show hand" after a fold-win / muck. Skip in bot-only games
 * (offline practice or every other seated player is a bot) — there is no
 * human left to show to. Multi-human rooms keep the button.
 */
function isHeroVsBotsOnly(room: ClientRoom): boolean {
  if (room.offline) {
    const hero = (room.players || []).find((player) => player.isYou && !player.isBot);
    if (!hero) return Boolean(room.offline);
    return (room.players || []).every((player) => player.isYou || player.isBot);
  }
  const hero = (room.players || []).find((player) => player.isYou && !player.isBot);
  if (!hero) return false;
  const others = (room.players || []).filter((player) => !player.isYou);
  return others.length > 0 && others.every((player) => player.isBot);
}

function showHandButtonAvailable(room: ClientRoom): boolean {
  return Boolean(room.canShowHand) && !isHeroVsBotsOnly(room);
}

/** Pause auto-scroll briefly after the viewer manually pans the seat list. */
const PLAYERS_LIST_MANUAL_SCROLL_PAUSE_MS = 4000;

var playersListScrollGuardBound = false;
var playersListUserScrollAt = 0;
var playersListProgrammaticScroll = false;
var playersListProgrammaticScrollTimer: ReturnType<typeof setTimeout> | null = null;
var lastPlayersListScrollKey: string | null = null;

function captureActionFeedScroll() {
  const maxScrollTop = Math.max(0, players.scrollHeight - players.clientHeight);
  return {
    followBottom: maxScrollTop - players.scrollTop < 28,
    top: players.scrollTop,
  };
}

function restoreActionFeedScroll(snapshot: ActionFeedScrollSnapshot | null) {
  if (!snapshot) return;
  if (!snapshot || players.scrollHeight <= players.clientHeight) return;
  const maxScrollTop = Math.max(0, players.scrollHeight - players.clientHeight);
  beginPlayersListProgrammaticScroll();
  players.scrollTop = snapshot.followBottom ? maxScrollTop : Math.min(snapshot.top ?? 0, maxScrollTop);
}

function scrollActionFeed() {
  requestAnimationFrame(() => syncPlayersListAutoScroll({ forceVisible: true }));
}

function playersListOverflows() {
  return players.scrollHeight - players.clientHeight > 1;
}

function playersListScrollBehavior(): ScrollBehavior {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "auto";
  return "smooth";
}

function playersListManualScrollPaused() {
  return Date.now() - playersListUserScrollAt < PLAYERS_LIST_MANUAL_SCROLL_PAUSE_MS;
}

function beginPlayersListProgrammaticScroll(settleMs = 80) {
  playersListProgrammaticScroll = true;
  if (playersListProgrammaticScrollTimer != null) clearTimeout(playersListProgrammaticScrollTimer);
  // scrollend is not universal; keep the flag through smooth-scroll settle time.
  playersListProgrammaticScrollTimer = setTimeout(() => {
    playersListProgrammaticScroll = false;
    playersListProgrammaticScrollTimer = null;
  }, settleMs);
}

function markPlayersListUserScroll() {
  if (playersListProgrammaticScroll) return;
  playersListUserScrollAt = Date.now();
}

function bindPlayersListScrollGuard() {
  if (playersListScrollGuardBound || !players) return;
  playersListScrollGuardBound = true;
  players.addEventListener("scroll", markPlayersListUserScroll, { passive: true });
  players.addEventListener("wheel", markPlayersListUserScroll, { passive: true });
  players.addEventListener(
    "touchstart",
    () => {
      // Touch pans count as manual even before scroll fires.
      if (!playersListProgrammaticScroll) playersListUserScrollAt = Date.now();
    },
    { passive: true },
  );
}

function playersListRowFullyVisible(row: HTMLElement) {
  const containerRect = players.getBoundingClientRect();
  const rowRect = row.getBoundingClientRect();
  return rowRect.top >= containerRect.top - 0.5 && rowRect.bottom <= containerRect.bottom + 0.5;
}

/**
 * Scroll a seat/reveal row into view inside `#players` only — never the page/window.
 * Uses nearest-edge semantics so already-visible rows do not move.
 */
function scrollPlayersListChildIntoView(row: HTMLElement, behavior: ScrollBehavior) {
  if (!playersListOverflows()) return;
  const containerRect = players.getBoundingClientRect();
  const rowRect = row.getBoundingClientRect();
  let delta = 0;
  if (rowRect.top < containerRect.top) delta = rowRect.top - containerRect.top;
  else if (rowRect.bottom > containerRect.bottom) delta = rowRect.bottom - containerRect.bottom;
  if (Math.abs(delta) < 1) return;
  const maxScrollTop = Math.max(0, players.scrollHeight - players.clientHeight);
  const nextTop = Math.max(0, Math.min(players.scrollTop + delta, maxScrollTop));
  beginPlayersListProgrammaticScroll(behavior === "smooth" ? 450 : 80);
  if (behavior === "smooth" && typeof players.scrollTo === "function") {
    players.scrollTo({ top: nextTop, behavior: "smooth" });
  } else {
    players.scrollTop = nextTop;
  }
}

function playersListScrollTargetKey(room: ClientRoom) {
  const hand = Number(room.handNumber) || 0;
  if (isBettingPhase(room.phase) && room.turn) {
    return `turn:${hand}:${room.turn}`;
  }
  if (room.phase === "showdown" || room.phase === "complete") {
    const winner = (room.winners || [])[0];
    const winnerId = winner?.playerId || winner?.name || "";
    const firstReveal =
      (room.players || []).find(
        (player) =>
          player.showCards && player.cards?.some((card) => card && (card.code || card.rank)),
      )?.id || "";
    return `result:${hand}:${winnerId || firstReveal || "none"}`;
  }
  // New hand / lobby: pin to the top (or first to act once dealing starts).
  return `hand:${hand}:top`;
}

function playersListScrollTargetEl(room: ClientRoom): HTMLElement | null {
  if (isBettingPhase(room.phase) && room.turn) {
    return (
      (players.querySelector(".table-player-row.turn") as HTMLElement | null) ||
      (players.querySelector(
        `.table-player-row[data-player-id="${cssEscapeAttr(room.turn)}"]`,
      ) as HTMLElement | null)
    );
  }
  if (room.phase === "showdown" || room.phase === "complete") {
    const winner = (room.winners || [])[0];
    const winnerId = winner?.playerId || "";
    return (
      (players.querySelector(".table-player-row.shown-hand-card.showdown-winner") as HTMLElement | null) ||
      (players.querySelector(".table-player-row.shown-hand-card") as HTMLElement | null) ||
      (winnerId
        ? (players.querySelector(
            `.table-player-row[data-player-id="${cssEscapeAttr(winnerId)}"]`,
          ) as HTMLElement | null)
        : null) ||
      (winner?.name
        ? (Array.from(players.querySelectorAll(".table-player-row")).find((row) =>
            row.querySelector(".seat-name-text")?.textContent?.startsWith(String(winner.name)),
          ) as HTMLElement | undefined) || null
        : null)
    );
  }
  return (
    (players.querySelector(".table-player-row.turn") as HTMLElement | null) ||
    (players.querySelector(".table-player-row") as HTMLElement | null)
  );
}

function cssEscapeAttr(value: string) {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(value);
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/**
 * Keep the relevant seat (acting / winner / first reveal) visible in the height-capped
 * `#players` list. No-ops when the list does not overflow or the viewer recently scrolled.
 */
function syncPlayersListAutoScroll(options: { forceVisible?: boolean } = {}) {
  if (!players || !state) return;
  if (!playersListOverflows()) {
    lastPlayersListScrollKey = playersListScrollTargetKey(state);
    return;
  }
  if (playersListManualScrollPaused()) return;

  const key = playersListScrollTargetKey(state);
  const keyChanged = key !== lastPlayersListScrollKey;
  lastPlayersListScrollKey = key;

  if (key.endsWith(":top") && !players.querySelector(".table-player-row.turn")) {
    if (players.scrollTop > 1 && (keyChanged || options.forceVisible)) {
      const behavior = keyChanged ? playersListScrollBehavior() : "auto";
      beginPlayersListProgrammaticScroll(behavior === "smooth" ? 450 : 80);
      if (behavior === "smooth" && typeof players.scrollTo === "function") {
        players.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        players.scrollTop = 0;
      }
    }
    return;
  }

  const target = playersListScrollTargetEl(state);
  if (!target) return;
  const needsScroll = keyChanged || options.forceVisible || !playersListRowFullyVisible(target);
  if (!needsScroll) return;
  const behavior = keyChanged ? playersListScrollBehavior() : "auto";
  scrollPlayersListChildIntoView(target, behavior);
}

function renderControls(hero: ClientPlayer | null | undefined) {
  renderControlsContent(hero);
  reserveActionSpace();
}

/**
 * Keep the control panel one height across in-hand, showdown, folded and ready-up so the
 * table never jumps: the bet controls stay laid out (visibility only) and an empty button
 * row holds an invisible placeholder the size of a real button.
 */
function setBetControlsReserved(reserved: boolean) {
  betControls.classList.toggle("is-reserved", reserved);
  betControls.inert = reserved;
  if (reserved) betControls.setAttribute("aria-hidden", "true");
  else betControls.removeAttribute("aria-hidden");
}

function actionPlaceholder(label: string) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "action-placeholder";
  button.textContent = label;
  button.tabIndex = -1;
  button.setAttribute("aria-hidden", "true");
  return button;
}

function reserveActionSpace() {
  if (!gameButtons.children.length) {
    gameButtons.appendChild(actionPlaceholder("Ready up"));
  }
  const reserved = betControls.classList.contains("is-reserved");
  if (reserved && !betPresets.children.length) {
    betPresets.appendChild(actionPlaceholder("All in"));
  }
  // Fill the reserved bet slot instead of leaving it blank: hand results get a centered
  // result block there (prompt + buttons drop below it); other button-less states (showdown,
  // folded, waiting) center their status line in the space.
  const panel = betControls.parentElement;
  if (!panel) return;
  const hasResult = winnerList.children.length > 0;
  const hasButtons = Array.from(gameButtons.children).some(
    (child) =>
      !child.classList.contains("action-placeholder") &&
      !child.classList.contains("action-links") &&
      child.tagName === "BUTTON",
  );
  // Drop the reserved bet row when it would only leave empty space: pre-hand lobby, or
  // Fold/Call-only turns (short all-in / no reopen) where Raise isn't offered.
  // Post-hand (`complete`) keeps the full in-hand footprint so Ready up does not
  // resize the panel or shove the seat list.
  const handLive = Boolean(state && !["lobby", "complete", "gameover"].includes(state.phase));
  const preHandLobby = state?.phase === "lobby";
  // Between-hands busted / buy-back: content-sized panel (not the in-hand footprint).
  const busted = Array.from(gameButtons.children).some((child) =>
    child.hasAttribute("data-bust-action"),
  );
  const bustBetweenHands = busted && !handLive;
  const bustLastHand = bustBetweenHands && hasBustLastHand(state);
  const compact =
    !busted && reserved && !hasResult && (preHandLobby || (handLive && hasButtons));
  panel.classList.toggle("is-busted", busted);
  // Last hand available: hole cards + result chip, then prompt + actions.
  panel.classList.toggle("is-busted-hand", bustLastHand);
  // No last-hand data: title + actions only (content-sized).
  panel.classList.toggle("is-busted-idle", bustBetweenHands && !bustLastHand);
  panel.classList.toggle("is-compact", compact);
  panel.classList.toggle("is-result", reserved && hasResult && !busted);
  panel.classList.toggle(
    "is-idle",
    reserved && !hasResult && !hasButtons && !compact && !busted,
  );
}

/** Hole cards from the hand that busted the hero — fills the top of the busted panel. */
function hasBustLastHand(room: ClientRoom | null | undefined): boolean {
  const hero = activeHero();
  return Boolean(hero?.cards && hero.cards.length >= 2);
}

/**
 * Pot chip vs last-hand result chip for busted / buy-back between hands.
 * Reuses the pot-chip shell and showdown result-line markup.
 */
function syncBustResultChip(room: ClientRoom) {
  const potChip = potValue.closest(".pot-chip") as HTMLElement | null;
  const resultChip = bustResultChip;
  const noHandRunning = ["lobby", "complete", "gameover"].includes(room.phase);
  const bustOrBuyIn =
    Boolean(room.canRebuy) ||
    (!(room.tournamentMode && activeHero()?.finishPlace) &&
      shouldOfferMoneyBuyIn(room, activeHero()));
  const showResult =
    noHandRunning && bustOrBuyIn && hasBustLastHand(room) && (room.winners || []).length > 0;
  if (potChip) {
    // Between hands: hide an empty pot (same as #108 busted panel) so POT 0
    // never leaves a blank chip above the result / Ready up row.
    potChip.hidden = (noHandRunning && !(Number(room.pot) > 0)) || showResult;
  }
  if (!resultChip) return;
  if (!showResult) {
    resultChip.hidden = true;
    resultChip.replaceChildren();
    return;
  }
  const winner = room.winners[0]!;
  const winnerPlayer = room.players.find(
    (player) => player.id === winner.playerId || player.name === winner.name,
  );
  const how = winnerHowText(winner.hand);
  const howLabel =
    how && how !== "Everyone folded" ? `with ${how}` : how || "Result";
  resultChip.hidden = false;
  // Pot-chip shell (label + strong). Explicit spaces so "Name won N" never reads as "Namewon".
  resultChip.replaceChildren();
  const howEl = document.createElement("span");
  howEl.className = "bust-result-how";
  howEl.textContent = howLabel;
  const head = document.createElement("strong");
  head.className = "bust-result-head";
  if (winnerPlayer?.color) head.style.setProperty("--player-color", winnerPlayer.color);
  head.innerHTML = `<span class="seat-name">${escapeHtml(winner.name)}</span> won <span class="result-amount">${escapeHtml(String(formatAmount(winner.amount, winner.amountCents)))}</span>`;
  resultChip.append(howEl, head);
}

/** Second line of a result: "Everyone folded" for fold-wins, otherwise the made hand. */
function winnerHowText(hand: string | null | undefined) {
  const text = String(hand || "").trim();
  if (!text) return "";
  if (/folded/i.test(text)) return "Everyone folded";
  return text;
}

function renderControlsContent(hero: ClientPlayer | null | undefined) {
  if (!state) return;
  const room = state;
  gameButtons.innerHTML = "";
  setBetControlsReserved(true);
  raiseControlsDisabled = false;
  mergePassiveConfirm = false;
  confirmActionBtn = null;
  raiseActionBtn.classList.remove("hidden");
  betControls.querySelector(".raise-row")?.classList.remove("merge-check-bet");
  betPresets.innerHTML = "";
  turnInfo.textContent = "";
  turnInfo.classList.remove("your-turn", "bust-message");

  if (isSpectatorView()) {
    turnInfo.classList.remove("showdown-message");
    if (room.phase === "showdown") {
      turnInfo.textContent = "Showdown";
      turnInfo.classList.add("showdown-message");
    } else if (["lobby", "complete"].includes(room.phase)) {
      const humans = room.players.filter(
        (player) => !player.isBot && !player.sittingOut && player.stack > 0,
      );
      const readyCount = humans.filter((player) => player.ready).length;
      const readyStatus =
        humans.length < 2 &&
        room.players.filter((player) => player.stack > 0 && !player.sittingOut).length < 2
          ? "Watching — need two players"
          : `Watching — ${readyCount} of ${humans.length} ready`;
      turnInfo.textContent = readyStatus;
    } else {
      const currentIndex = findLastIndex(room.players, (player) => player.id === room.turn);
      const current = currentIndex >= 0 ? room.players[currentIndex] : null;
      turnInfo.textContent = current ? `Watching — ${current.name}` : "Watching";
    }
    if (room.canTakeSeat) {
      const button = document.createElement("button");
      button.textContent = moneyJoinButtonLabel(acceptedMoneyTerms);
      button.addEventListener("click", () => takeSeatFromSpectator());
      gameButtons.appendChild(button);
    }
    return;
  }

  if (room.canRebuy) {
    renderBustPanel(room);
    return;
  }
  if (room.tournamentMode && hero?.finishPlace) {
    // Status-only: leave gameButtons empty so reserveActionSpace keeps the full
    // in-hand tracks via is-idle (not is-compact). Same panel height as Ready up /
    // off-turn with raise shell — no layout jump when you bust mid-hand.
    turnInfo.textContent = `${formatFinishPlace(hero.finishPlace)} · eliminated`;
    turnInfo.classList.add("bust-message");
    return;
  }
  // Money mode: busted / zero-stack seat gets a primary Buy in CTA in the action row.
  if (shouldOfferMoneyBuyIn(room, hero)) {
    renderMoneyBuyInCta(room);
    return;
  }
  if (hero?.sittingOut && (!isBettingPhase(room.phase) || !hero.cards.length)) {
    turnInfo.textContent = "Sitting out";
    addButton("Sit back in", "game:sitOut", "", "", { sittingOut: false });
    return;
  }
  if (hero?.waitingForNextHand) {
    turnInfo.textContent = "In next hand";
    return;
  }
  if (room.phase === "showdown") {
    turnInfo.textContent = "Showdown";
    turnInfo.classList.add("showdown-message");
    return;
  }
  turnInfo.classList.remove("showdown-message");

  // Never mix between-hands controls with in-hand actions — even if state is inconsistent.
  const betweenHands = ["lobby", "complete", "gameover"].includes(room.phase);
  const heroToAct =
    Boolean(room.isYourTurn && hero) && isBettingPhase(room.phase) && !betweenHands;

  if (!heroToAct) {
    // Main order: + Add bot (dashed secondary), then Ready up. Max two buttons per row —
    // Show hand (multi-human) can share the row as a secondary button.
    if (room.canAddBot && betweenHands) {
      addButton("+ Add bot", "room:addBot", "secondary lobby-add-bot");
    }
    if (room.canReady && betweenHands) {
      const readyShortcut = room.isReady
        ? keybindLabel(keybinds.ready)
        : [keybinds.ready, keybinds.call].filter(Boolean).map(keybindLabel).join(" / ");
      addButton(
        room.isReady ? "Not ready" : "Ready up",
        "game:ready",
        room.isReady ? "secondary" : "",
        readyShortcut,
      );
    }
    // Show hand is for multi-human tables (muck / reveal). Hide vs bots — no audience.
    if (showHandButtonAvailable(room)) {
      addButton(
        "Show hand",
        "game:showCards",
        "secondary",
        keybindLabel(keybinds.showHand),
      );
    }
  }

  if (!heroToAct) {
    if (betweenHands) {
      const humans = room.players.filter(
        (player) => !player.isBot && !player.sittingOut && player.stack > 0,
      );
      const readyCount = humans.filter((player) => player.ready).length;
      const readyStatus =
        humans.length < 2 &&
        room.players.filter((player) => player.stack > 0 && !player.sittingOut).length < 2
          ? "Need two players to start"
          : `${readyCount} of ${humans.length} ready`;
      const placesLeft =
        room.tournamentMode && room.placesRemaining != null
          ? ` · ${room.placesRemaining} left`
          : "";
      // No ready-up number here or on the button: the seat progress bar is the countdown.
      turnInfo.textContent = `${readyStatus}${placesLeft}`;
      return;
    }
    const currentIndex = findLastIndex(room.players, (player) => player.id === room.turn);
    const current = currentIndex >= 0 ? room.players[currentIndex] : null;
    turnInfo.textContent = current ? `${current.name} to act` : "Waiting for host";
    // Keep Fold/Call + raise shell mounted (disabled) while still in the hand.
    // Folded / all-in use the reserved idle slot instead (same height, no live buttons).
    if (hero && isBettingPhase(room.phase) && !hero.folded && !hero.allIn) {
      renderHeroActionControls(hero, true);
    }
    return;
  }

  // Pot is already in the panel header — keep the prompt short.
  turnInfo.textContent =
    room.toCall > 0
      ? `Call ${formatAmount(room.toCall, room.toCallCents)}`
      : "Check or bet";
  turnInfo.classList.add("your-turn");
  renderHeroActionControls(hero!, false);
}

/** Money table: seated hero with no chips who may cash in for the next deal. */
function shouldOfferMoneyBuyIn(
  room: ClientRoom,
  hero: ClientPlayer | null | undefined,
): boolean {
  if (!room.moneyMode || !hero || hero.isBot) return false;
  if (hero.stack > 0) return false;
  if (typeof room.canCashIn === "boolean") return room.canCashIn;
  return typeof heroCanCashIn === "function" ? heroCanCashIn() : true;
}

function renderMoneyBuyInCta(room: ClientRoom) {
  setBetControlsReserved(true);
  const buyInCents = Math.max(0, Math.round(Number(room.buyInCents) || 0));
  const amount =
    typeof formatMoneyCompact === "function"
      ? formatMoneyCompact(buyInCents)
      : formatMoney(buyInCents);
  const label = `Buy in · ${amount}`;
  const button = document.createElement("button");
  setButtonLabel(button, label, keybindLabel(keybinds.rebuy));
  const allowed = shouldOfferMoneyBuyIn(room, activeHero());
  button.disabled = !allowed;
  button.setAttribute("aria-disabled", allowed ? "false" : "true");
  button.tabIndex = allowed ? 0 : -1;
  button.addEventListener("click", () => {
    if (button.disabled) return;
    emitWithAck("money:cashIn", { amountCents: buyInCents });
  });
  button.setAttribute("data-bust-action", "");
  const betweenHands = ["lobby", "complete", "gameover"].includes(room.phase);
  if (betweenHands && !hasBustLastHand(room)) {
    // No last-hand data: centered fallback block (same as busted idle).
    mountBustBlock(
      makeBustSummary("Out of chips", "Buy back in to play the next hand"),
      [button],
    );
    return;
  }
  // In-hand footprint: prompt + Buy in on the live tracks (last hand fills the top).
  renderBustMessageIntoTurnInfo("Out of chips", "Buy back in to play the next hand");
  gameButtons.appendChild(button);
}

/** Title + detail for the busted / buy-back block (left-aligned, not centered). */
function makeBustSummary(titleText: string, detailText: string) {
  const summary = document.createElement("div");
  summary.className = "bust-summary";
  const title = document.createElement("strong");
  title.className = "bust-title";
  title.textContent = titleText;
  summary.append(title);
  if (detailText) {
    const detail = document.createElement("span");
    detail.className = "bust-detail";
    detail.textContent = detailText;
    summary.append(detail);
  }
  return summary;
}

/**
 * Title plus one supporting line in the turn-info prompt track — mid-hand buy-in only.
 */
function renderBustMessageIntoTurnInfo(titleText: string, detailText: string) {
  turnInfo.replaceChildren();
  turnInfo.classList.remove("showdown-message");
  const summary = makeBustSummary(titleText, detailText);
  // Flatten into turnInfo so bust-message styles apply (same look as the block summary).
  turnInfo.append(...Array.from(summary.childNodes));
  turnInfo.classList.add("bust-message");
}

/**
 * One left-aligned block (title, detail, action row) for between-hands busted / buy-back
 * when no last-hand data exists. CSS vertically centers it in the in-hand footprint.
 */
function mountBustBlock(summary: HTMLElement, actionButtons: HTMLElement[]) {
  turnInfo.replaceChildren();
  turnInfo.classList.remove("bust-message", "showdown-message");
  const block = document.createElement("div");
  block.className = "bust-block";
  block.setAttribute("data-bust-action", "");
  const actions = document.createElement("div");
  actions.className = "bust-actions";
  for (const button of actionButtons) button.setAttribute("data-bust-action", "");
  actions.append(...actionButtons);
  block.append(summary, actions);
  gameButtons.appendChild(block);
}

/** Action button for the busted panel (not yet mounted — caller appends). */
function makeBustActionButton(
  label: string,
  eventName: string,
  className = "",
  shortcut = "",
) {
  const button = document.createElement("button");
  if (className) button.className = className;
  setButtonLabel(button, label, shortcut);
  button.setAttribute("data-bust-action", "");
  button.addEventListener("click", () => emitWithAck(eventName, {}));
  return button;
}

/** Every human is out of chips while CPUs play on: offer Rebuy / Restart instead of a dead table. */
function renderBustPanel(room: ClientRoom) {
  const leader = room.players
    .filter((player) => player.stack > 0)
    .sort((a, b) => b.stack - a.stack)[0];
  const startingStack = typeof HoldemEngine?.STARTING_STACK === "number" ? HoldemEngine.STARTING_STACK : 1000;
  const title = "You’re out";
  const detail = leader
    ? `${leader.name} leads with ${formatAmount(leader.stack, leader.stackCents)}`
    : "";
  const actions = [
    makeBustActionButton(
      `Rebuy ${formatAmount(startingStack, startingStack)}`,
      "game:rebuy",
      "",
      keybindLabel(keybinds.rebuy),
    ),
  ];
  if (room.canRestartGame) {
    const restart = makeBustActionButton(
      "Restart",
      "game:restart",
      "secondary",
      keybindLabel(keybinds.restart),
    );
    restart.setAttribute("data-bust-restart", "");
    actions.push(restart);
  }
  const betweenHands = ["lobby", "complete", "gameover"].includes(room.phase);
  if (betweenHands && hasBustLastHand(room)) {
    // Normal in-hand tracks: hole cards + result chip up top; prompt + actions below.
    renderBustMessageIntoTurnInfo(title, detail);
    gameButtons.append(...actions);
    return;
  }
  mountBustBlock(makeBustSummary(title, detail), actions);
}

/**
 * True when a raise/shove is a legal, meaningful action for the hero.
 * Short all-ins that did not reopen (canRaise/canShove false) must not show Raise.
 * When every live opponent is already all-in, raising builds a dead side pot — Call only.
 *
 * `ignoreRaiseOpen`: off-turn disabled shell — raiseEligible clears after you act, but the
 * raise row must stay mounted so the panel height does not jump between turns.
 */
function heroCanRaiseMeaningfully(
  room: ClientRoom,
  hero: ClientPlayer,
  options: { ignoreRaiseOpen?: boolean } = {},
): boolean {
  const maxRaise = hero.bet + hero.stack;
  if (maxRaise <= room.currentBet) return false;
  if (!options.ignoreRaiseOpen && !(room.canRaise || room.canShove)) return false;
  const liveVillains = (room.players || []).filter(
    (player) => !player.isYou && !player.folded && player.id !== hero.id,
  );
  if (liveVillains.length === 0) return false;
  // Nobody left who can put more chips in behind a raise.
  if (liveVillains.every((player) => player.allIn || player.stack <= 0)) return false;
  return true;
}

function renderHeroActionControls(hero: ClientPlayer, disabled: boolean) {
  if (!state) return;
  const maxRaise = hero.bet + hero.stack;
  const canBetMore = maxRaise > state.currentBet;
  const canRaiseUi = heroCanRaiseMeaningfully(state, hero, {
    ignoreRaiseOpen: disabled,
  });
  // Merge Check/Bet or Call/Raise only when a raise is actually available.
  mergePassiveConfirm = canRaiseUi;

  // Off-turn: Fold chrome becomes an enabled Check/Fold toggle (same slot).
  // On-turn: Fold only when facing a bet — free checks must not offer a fold misclick.
  if (disabled) {
    addCheckFoldToggleButton();
  } else if (state.toCall > 0) {
    addActionButton("Fold", { type: "fold" }, "danger", false);
  }

  if (mergePassiveConfirm) {
    addConfirmPassiveButton(disabled);
  } else {
    addActionButton(
      state.toCall > 0 ? `Call ${formatAmount(state.toCall, state.toCallCents)}` : "Check",
      { type: state.toCall > 0 ? "call" : "check" },
      "",
      disabled,
    );
  }

  // Bet panel only when raise/shove is legal. Facing a short all-in that did not
  // reopen — or when every villain is all-in — Call/Check alone is the UI.
  // Off-turn uses ignoreRaiseOpen so the raise shell stays for layout stability.
  // reserveActionSpace() then collapses the empty raise slot (is-compact) only for
  // true Call-only spots.
  if (canRaiseUi && canBetMore) configureRaiseControls(hero, disabled);
  else setBetControlsReserved(true);
}

function configureRaiseControls(hero: ClientPlayer, disabled = false) {
  if (!state) return;
  const maxRaise = hero.bet + hero.stack;
  if (maxRaise <= state.currentBet) return;
  setBetControlsReserved(false);
  // Full min-raise tools only when the stack can meet minRaiseTo; otherwise jam-only.
  const canFullRaise = maxRaise >= state.minRaiseTo;
  const minRaise = canFullRaise ? Math.min(maxRaise, state.minRaiseTo) : maxRaise;
  const preferredRaise = canFullRaise
    ? Math.max(minRaise, state.currentBet + state.bigBlind)
    : maxRaise;
  raiseLabel.textContent = !canFullRaise ? "All in" : state.currentBet > 0 ? "Raise to" : "Bet";
  raiseControlsDisabled = disabled;
  raiseActionBtn.classList.toggle("hidden", mergePassiveConfirm);
  betControls.querySelector(".raise-row")?.classList.toggle("merge-check-bet", mergePassiveConfirm);
  // Merged Call/Raise: open on Call (or Check when free). First + / arrow / preset
  // snaps to the min legal raise via legalRaiseTo — never open already raising.
  const facingBet = (state.toCall || 0) > 0;
  const initialValue = RaiseSizing.initialRaiseTo({
    facingBet,
    mergePassiveConfirm,
    currentBet: state.currentBet,
    minRaiseTo: minRaise,
    maxRaiseTo: maxRaise,
    preferredRaiseTo: preferredRaise,
  });
  setRaiseState({
    min: minRaise,
    max: maxRaise,
    step: state.bigBlind,
    value: initialValue,
  });
  renderBetPresets(hero, disabled, canFullRaise);
}

function raiseBounds() {
  const facingBet = (state?.toCall || 0) > 0;
  return {
    minRaiseTo: raiseState.min,
    maxRaiseTo: raiseState.max,
    step: raiseState.step || state?.bigBlind || 1,
    currentBet: state?.currentBet || 0,
    mergeCheckBet: mergePassiveConfirm && !facingBet,
    mergeCallRaise: mergePassiveConfirm && facingBet,
  };
}

function atPassiveDetent() {
  return (
    mergePassiveConfirm && RaiseSizing.isPassiveDetent(raiseState.value, state?.currentBet || 0)
  );
}

function renderBetPresets(hero: ClientPlayer, disabled: boolean, canFullRaise = true) {
  if (!state) return;
  const bounds = raiseBounds();
  const options = [];
  if (canFullRaise) {
    for (const preset of [
      { label: "½ pot", fraction: 0.5 },
      { label: "Pot", fraction: 1 },
    ]) {
      const value = RaiseSizing.legalRaiseTo(
        RaiseSizing.potPresetRaiseTo({
          pot: state.pot,
          currentBet: state.currentBet,
          bigBlind: state.bigBlind,
          fraction: preset.fraction,
          toCall: state.toCall || 0,
        }),
        bounds,
      );
      // Never let ½ pot / Pot replace All in when they clamp to the same amount.
      if (value < raiseState.max) options.push({ label: preset.label, value });
    }
  }
  // Always keep a distinct All in control (do not unique-filter it away).
  const allInTo = raiseState.max;
  options.push({ label: "All in", value: allInTo, allIn: true });
  betPresets.innerHTML = "";
  options.forEach((option) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = option.label;
    button.disabled = disabled;
    button.setAttribute("aria-disabled", disabled ? "true" : "false");
    button.tabIndex = disabled ? -1 : 0;
    button.addEventListener("click", () => {
      if (disabled) return;
      // All in matches ½ pot / Pot: stage the amount; confirm button sends on a second tap.
      setRaiseState({ value: option.value });
    });
    betPresets.appendChild(button);
  });
}

function setRaiseState(next: Partial<RaiseState> | RaiseState) {
  if (!state) return;
  raiseState = {
    ...raiseState,
    ...next,
  };
  raiseState.value = clampRaise(raiseState.value);
  // Call/Check detent → muted "Min N" placeholder (not the call-total). Real raise → chips.
  const displayChips = RaiseSizing.displayRaiseAmount({
    facingBet: (state.toCall || 0) > 0,
    atDetent: atPassiveDetent(),
    value: raiseState.value,
  });
  if (displayChips == null) {
    raiseAmount.textContent = RaiseSizing.detentPlaceholderLabel(raiseState.min);
    raiseAmount.classList.add("is-placeholder");
  } else {
    raiseAmount.textContent = formatAmount(
      displayChips,
      Math.round(displayChips * (state?.chipValueCents || 0)),
    );
    raiseAmount.classList.remove("is-placeholder");
  }
  const allInOnly = raiseState.max <= raiseState.min || raiseState.value >= raiseState.max;
  if (!mergePassiveConfirm) {
    setButtonLabel(
      raiseActionBtn,
      allInOnly ? "All in" : state?.currentBet > 0 ? "Raise" : "Bet",
      keybindLabel(keybinds.raise),
    );
  }
  raiseActionBtn.disabled = raiseControlsDisabled;
  raiseActionBtn.setAttribute("aria-disabled", raiseControlsDisabled ? "true" : "false");
  raiseActionBtn.tabIndex = raiseControlsDisabled ? -1 : 0;
  const minusDisabled =
    raiseControlsDisabled ||
    (mergePassiveConfirm ? atPassiveDetent() : raiseState.value <= raiseState.min);
  const plusDisabled = raiseControlsDisabled || raiseState.value >= raiseState.max;
  raiseMinus.disabled = minusDisabled;
  raiseMinus.setAttribute("aria-disabled", minusDisabled ? "true" : "false");
  raiseMinus.tabIndex = minusDisabled ? -1 : 0;
  raisePlus.disabled = plusDisabled;
  raisePlus.setAttribute("aria-disabled", plusDisabled ? "true" : "false");
  raisePlus.tabIndex = plusDisabled ? -1 : 0;
  updateConfirmPassiveButton();
}

function clampRaise(value: unknown) {
  return RaiseSizing.clampRaiseTo(value, raiseBounds());
}

function changeRaise(direction: number) {
  setRaiseState({ value: RaiseSizing.nudgeRaiseTo(raiseState.value, direction, raiseBounds()) });
}

function setButtonLabel(button: HTMLElement | null | undefined, label: string, shortcut = "") {
  if (typeof HoldemUI !== "undefined" && HoldemUI.setButtonLabel) {
    HoldemUI.setButtonLabel(button, label, shortcut);
    return;
  }
  if (!button) return;
  button.innerHTML = `<span>${escapeHtml(label)}</span>${shortcut ? `<kbd aria-hidden="true">${escapeHtml(shortcut)}</kbd>` : ""}`;
  button.classList.toggle("has-shortcut", Boolean(shortcut));
  button.setAttribute("aria-label", shortcut ? `${label} (${shortcut})` : label);
}

function addConfirmPassiveButton(disabled = false) {
  if (!state) return;
  const button = document.createElement("button");
  confirmActionBtn = button;
  button.disabled = disabled;
  button.setAttribute("aria-disabled", disabled ? "true" : "false");
  button.tabIndex = disabled ? -1 : 0;
  button.addEventListener("click", () => {
    if (!state || disabled) return;
    if (atPassiveDetent()) {
      emitWithAck("game:action", { type: state.toCall > 0 ? "call" : "check" });
      return;
    }
    emitWithAck("game:action", { type: "raise", raiseTo: raiseState.value });
  });
  gameButtons.appendChild(button);
  updateConfirmPassiveButton();
}

function updateConfirmPassiveButton() {
  if (!state) return;
  if (!confirmActionBtn || !mergePassiveConfirm) return;
  const shortcut = keybindLabel(keybinds.call);
  if (atPassiveDetent()) {
    if (state.toCall > 0) {
      setButtonLabel(
        confirmActionBtn,
        `Call ${formatAmount(state.toCall, state.toCallCents)}`,
        shortcut,
      );
      return;
    }
    setButtonLabel(confirmActionBtn, "Check", shortcut);
    return;
  }
  const formatted = formatAmount(
    raiseState.value,
    Math.round(raiseState.value * (state?.chipValueCents || 0)),
  );
  // Staged all-in (preset or + to max): confirm reads All in N — second tap / Enter sends.
  if (raiseState.value >= raiseState.max) {
    setButtonLabel(confirmActionBtn, `All in ${formatted}`, shortcut);
    return;
  }
  // Facing a bet: Raise {amount}; free check: Bet {amount}.
  const verb = state.toCall > 0 ? "Raise" : "Bet";
  setButtonLabel(confirmActionBtn, `${verb} ${formatted}`, shortcut);
}

function addButton(label: string, eventName: string, className = "", shortcut = "", payload: Record<string, unknown> = {}) {
  const button = document.createElement("button");
  if (className) button.className = className;
  setButtonLabel(button, label, shortcut);
  button.addEventListener("click", () => emitWithAck(eventName, payload));
  gameButtons.appendChild(button);
  return button;
}

/** Secondary action as a compact text link — never a third button in the row. */
function textActionLink(label: string, onClick: () => void, shortcut = "") {
  if (typeof HoldemUI !== "undefined" && HoldemUI.createButton) {
    return HoldemUI.createButton({
      label,
      shortcut,
      className: "text-action-link",
      onClick: () => onClick(),
    });
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = "text-action-link";
  setButtonLabel(button, label, shortcut);
  button.addEventListener("click", onClick);
  return button;
}

/** Links sit above the buttons by default; `below` keeps them after the primary action. */
function appendActionLinks(links: HTMLElement[], options: { below?: boolean } = {}) {
  if (!links.length) return;
  const row = document.createElement("div");
  row.className = options.below ? "action-links action-links-below" : "action-links";
  row.replaceChildren(...links);
  if (options.below) gameButtons.append(row);
  else gameButtons.prepend(row);
}

function addActionButton(label: string, payload: Record<string, unknown>, className = "", disabled = false) {
  const button = document.createElement("button");
  if (className) button.className = className;
  const shortcut =
    payload.type === "fold"
      ? keybindLabel(keybinds.fold)
      : ["check", "call"].includes(String(payload.type))
        ? keybindLabel(keybinds.call)
        : "";
  setButtonLabel(button, label, shortcut);
  button.disabled = disabled;
  button.setAttribute("aria-disabled", disabled ? "true" : "false");
  button.tabIndex = disabled ? -1 : 0;
  button.addEventListener("click", () => {
    if (disabled) return;
    emitWithAck("game:action", payload);
  });
  gameButtons.appendChild(button);
}

/**
 * Off-turn Fold slot: enabled Check/Fold toggle. Arm/disarm with click or the Fold key.
 * Unarmed = danger-outline (quiet surface + danger ink/ring); armed = solid danger (+ selected).
 */
function addCheckFoldToggleButton() {
  if (!state) return;
  const label =
    typeof CheckFold !== "undefined" && CheckFold.LABEL ? CheckFold.LABEL : "Check/Fold";
  const shortcut = keybindLabel(keybinds.fold);
  const armed = Boolean(checkFoldSession?.armed);
  const variant = armed ? "danger" : "danger-outline";
  const className = armed ? "selected" : "";
  const button =
    typeof HoldemUI !== "undefined" && HoldemUI.createButton
      ? HoldemUI.createButton({
          label,
          variant,
          className,
          shortcut,
          onClick: () => toggleCheckFoldArmed(),
        })
      : document.createElement("button");
  if (!(typeof HoldemUI !== "undefined" && HoldemUI.createButton)) {
    button.type = "button";
    button.className = `${variant} ${className}`.trim();
    setButtonLabel(button, label, shortcut);
    button.addEventListener("click", () => toggleCheckFoldArmed());
  }
  const offerable =
    typeof CheckFold !== "undefined" && CheckFold.shouldOffer
      ? CheckFold.shouldOffer({
          isYourTurn: state.isYourTurn,
          phase: state.phase,
          hero: typeof activeHero === "function" ? activeHero() : null,
        })
      : true;
  button.setAttribute("aria-pressed", armed ? "true" : "false");
  button.classList.toggle("selected", armed);
  button.classList.toggle("danger-outline", !armed);
  button.classList.toggle("danger", armed);
  button.disabled = !offerable;
  button.setAttribute("aria-disabled", offerable ? "false" : "true");
  button.tabIndex = offerable ? 0 : -1;
  gameButtons.appendChild(button);
}

function toggleCheckFoldArmed() {
  if (!state || typeof CheckFold === "undefined" || !CheckFold.toggle) return;
  if (
    !CheckFold.shouldOffer({
      isYourTurn: state.isYourTurn,
      phase: state.phase,
      hero: activeHero(),
    })
  ) {
    return;
  }
  CheckFold.toggle(checkFoldSession, state.toCall, state.handNumber);
  render();
}

function makeHost(playerId: string | undefined) {
  if (!playerId) return;
  emitWithAck("room:makeHost", { playerId });
}

function kickPlayer(playerId: string | undefined) {
  if (!playerId) return;
  emitWithAck("room:kick", { playerId });
}

var copyIconResetTimer: ReturnType<typeof setTimeout> | null = null;

function flashCopyIcon(root: HTMLElement | null = roomCodeBtn) {
  const icon = root?.querySelector(".copy-icon");
  if (!icon) return;
  const copyGlyph = icon.querySelector(".copy-icon-copy");
  const checkGlyph = icon.querySelector(".copy-icon-check");
  if (!copyGlyph || !checkGlyph) return;
  copyGlyph.classList.add("hidden");
  checkGlyph.classList.remove("hidden");
  if (copyIconResetTimer != null) clearTimeout(copyIconResetTimer);
  copyIconResetTimer = setTimeout(() => {
    checkGlyph.classList.add("hidden");
    copyGlyph.classList.remove("hidden");
    copyIconResetTimer = null;
  }, 1200);
}

async function writeClipboardText(text: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback (older browsers / insecure contexts).
    }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.className = "clipboard-scratch";
  document.body.appendChild(area);
  area.focus();
  area.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

async function copyText(text: string, button: HTMLElement) {
  if (!text) return;
  const ok = await writeClipboardText(text);
  if (!ok) {
    showToast("Could not copy");
    return;
  }
  const original = button.textContent;
  button.textContent = "Copied";
  showToast("Copied");
  setTimeout(() => {
    button.textContent = original;
  }, 1200);
}

function showSharePanel() {
  if (typeof showMenuInviteView === "function") {
    showMenuInviteView();
    return;
  }
  const link = inviteUrl();
  if (!link) return;
  shareLink.value = link;
  shareQr.src = `/qr.svg?text=${encodeURIComponent(link)}`;
}

function reportActionFailure(message: string) {
  const text = message || "Action failed.";
  joinError.textContent = text;
  if (typeof showToast === "function") showToast(text);
}

function emitWithAck(eventName: string, payload?: Record<string, unknown>) {
  if (practiceSession) {
    const response = practiceSession.handle(eventName, payload || {});
    if (!response?.ok) {
      reportActionFailure(response?.error || "Action failed.");
    }
    return;
  }
  if (!socket) {
    reportActionFailure("Connecting...");
    return;
  }
  socket.timeout(4000).emit(
    eventName,
    payload,
    ((error: Error | null, response?: OkAck | ErrAck) => {
      if (error) {
        reportActionFailure("Reconnecting to the table...");
        lastAutoRejoinKey = "";
        attemptAutoRejoin();
        return;
      }
      if (!response?.ok) {
        reportActionFailure(response?.error || "Action failed.");
        return;
      }
    }) satisfies SocketTimeoutAck<OkAck | ErrAck>,
  );
}

function startOfflineHost() {
  joinError.textContent = "";
  if (
    typeof PracticeSession?.createPracticeSession !== "function" ||
    typeof HoldemEngine === "undefined"
  ) {
    joinError.textContent = "Offline engine failed to load. Refresh and try again.";
    return;
  }
  const name = nameInput.value.trim();
  if (!name) {
    joinError.textContent = "Enter a display name.";
    return;
  }
  localStorage.setItem("holdem:name", name);
  moneyModeInput.checked = false;
  if (tournamentModeInput) tournamentModeInput.checked = false;
  disposePracticeSession();
  practiceSession = PracticeSession.createPracticeSession({
    name,
    playerId: getDeviceId() || "offline-hero",
    tableSize: typeof HoldemEngine?.MAX_PLAYERS === "number" ? HoldemEngine.MAX_PLAYERS : 9,
    botCount: 0,
    smallBlind: Math.max(1, Math.floor(Number(smallBlindInput?.value) || 10)),
    bigBlind: Math.max(2, Math.floor(Number(bigBlindInput?.value) || 20)),
    onUpdate: applyRoomUpdate,
  });
  clearRoomUrl();
  leavingEndedRoom = false;
  practiceSession.publish();
}

function joinOrCreate(mode: string) {
  joinError.textContent = "";
  if (mode === "create" && hostUsesOfflinePath()) {
    startOfflineHost();
    return;
  }
  if (joinPending) return;
  if (!socket) {
    joinError.textContent = "Online play needs a connection.";
    return;
  }
  if (!socket.connected) {
    joinError.textContent = "Connecting...";
    socket.once("connect", () => joinOrCreate(mode));
    return;
  }
  const name = nameInput.value.trim();
  if (!name) {
    joinError.textContent = "Enter a display name.";
    return;
  }
  localStorage.setItem("holdem:name", name);
  const roomId = roomInput.value.trim().toUpperCase();
  const eventName = mode === "join" ? "room:join" : "room:create";
  const credentials = roomCredentials(roomId);
  const payload: Record<string, unknown> = {
    name,
    roomId,
    deviceId: credentials?.playerId || getDeviceId(),
    reconnectToken: credentials?.reconnectToken,
    acceptedMoneyTerms,
  };
  if (mode !== "join") {
    const tournamentMode = Boolean(tournamentModeInput?.checked);
    payload.tournamentMode = tournamentMode;
    payload.moneyMode = moneyModeInput.checked && !tournamentMode;
    payload.buyInCents = moneyCentsFromInput(buyInInput);
    if (payload.moneyMode) {
      payload.smallBlindCents = Math.round(Number(smallBlindInput.value) * 100);
      payload.bigBlindCents = Math.round(Number(bigBlindInput.value) * 100);
    } else if (!tournamentMode) {
      payload.smallBlind = Math.max(1, Math.floor(Number(smallBlindInput.value) || 10));
      payload.bigBlind = Math.max(2, Math.floor(Number(bigBlindInput.value) || 20));
    }
  }
  joinPending = true;
  watchOfferPending = false;
  tableActionBtn.textContent = mode === "join" ? "Joining..." : "Hosting...";
  updateTableActionLabel();
  socket.timeout(4000).emit(
    eventName,
    payload,
    ((error: Error | null, response?: RoomCreateAck | RoomJoinAck) => {
      joinPending = false;
      updateTableActionLabel();
      if (error) {
        if (!state) showWelcome("Still connecting. Try again.");
        else joinError.textContent = "Still connecting. Try again.";
        return;
      }
      if (!response?.ok) {
        // Refresh rejoin failed (seat gone / bad token) — restore Join screen.
        if (!state && welcome.classList.contains("hidden")) showWelcome();
        if (response && "moneyTerms" in response) {
          acceptedMoneyTerms = response.moneyTerms;
          joinPreview.textContent = moneyJoinSummary(acceptedMoneyTerms);
          joinError.textContent = "";
          updateTableActionLabel();
          return;
        }
        if (response && "canWatch" in response && response.canWatch) {
          watchOfferPending = true;
          joinError.textContent = response.error || "Table is full — you can watch instead.";
          updateTableActionLabel();
          return;
        }
        joinError.textContent = response?.error || "Could not join table.";
        return;
      }
      acceptedMoneyTerms = null;
      watchOfferPending = false;
      lastAutoRejoinKey = `${socket!.id}:${response.roomId || roomId}`;
      saveRoomCredentials(response.roomId || roomId, response);
      setRoomUrl(response.roomId || roomId);
    }) satisfies SocketTimeoutAck<RoomCreateAck | RoomJoinAck>,
  );
}

function watchRoom() {
  joinError.textContent = "";
  if (joinPending) return;
  if (tableMode !== "join") setTableMode("join");
  if (!socket) {
    joinError.textContent = "Online play needs a connection.";
    return;
  }
  if (!socket.connected) {
    joinError.textContent = "Connecting...";
    socket.once("connect", () => watchRoom());
    return;
  }
  const name = nameInput.value.trim();
  if (!name) {
    joinError.textContent = "Enter a display name.";
    return;
  }
  const roomId = roomInput.value.trim().toUpperCase();
  if (!roomId) {
    joinError.textContent = "Enter a room code to watch.";
    return;
  }
  localStorage.setItem("holdem:name", name);
  const credentials = roomCredentials(roomId);
  joinPending = true;
  if (watchBtn) watchBtn.textContent = "Joining...";
  updateTableActionLabel();
  socket.timeout(4000).emit(
    "room:watch",
    {
      name,
      roomId,
      deviceId: credentials?.playerId || getDeviceId(),
      reconnectToken: credentials?.reconnectToken,
    },
    ((error: Error | null, response?: RoomWatchAck) => {
      joinPending = false;
      updateTableActionLabel();
      if (error) {
        if (!state) showWelcome("Still connecting. Try again.");
        else joinError.textContent = "Still connecting. Try again.";
        return;
      }
      if (!response?.ok) {
        if (!state && welcome.classList.contains("hidden")) showWelcome();
        joinError.textContent = response?.error || "Could not watch table.";
        return;
      }
      acceptedMoneyTerms = null;
      watchOfferPending = false;
      lastAutoRejoinKey = `${socket!.id}:${response.roomId || roomId}`;
      saveRoomCredentials(response.roomId || roomId, { ...response, spectator: true });
      setRoomUrl(response.roomId || roomId);
    }) satisfies SocketTimeoutAck<RoomWatchAck>,
  );
}

function takeSeatFromSpectator() {
  if (!state) return;
  if (!state?.isSpectator || !socket) return;
  const credentials = roomCredentials(state.id) || {};
  const payload = {
    name: nameInput.value.trim() || localStorage.getItem("holdem:name") || "Player",
    deviceId: credentials.playerId || getDeviceId(),
    reconnectToken: credentials.reconnectToken,
    acceptedMoneyTerms,
  };
  socket.timeout(4000).emit(
    "room:takeSeat",
    payload,
    ((error: Error | null, response?: RoomTakeSeatAck) => {
      if (error) {
        joinError.textContent = "Reconnecting to the table...";
        lastAutoRejoinKey = "";
        attemptAutoRejoin();
        return;
      }
      if (!response?.ok) {
        if (response && "moneyTerms" in response) {
          acceptedMoneyTerms = response.moneyTerms;
          showToast(moneyJoinSummary(response.moneyTerms));
          if (state) renderControls(activeHero());
          return;
        }
        joinError.textContent = response?.error || "Could not take a seat.";
        showToast(response?.error || "Could not take a seat.");
        return;
      }
      acceptedMoneyTerms = null;
      saveRoomCredentials(response.roomId || state!.id, { ...response, spectator: false });
    }) satisfies SocketTimeoutAck<RoomTakeSeatAck>,
  );
}
