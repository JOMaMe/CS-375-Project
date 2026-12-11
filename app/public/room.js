const roomCode = new URLSearchParams(window.location.search).get("code");
const roomCodeElement = document.getElementById("room-code");
const connectionStatus = document.getElementById("connection-status");
const playersList = document.getElementById("players");
const returnToMenuButton = document.getElementById("return-to-menu");
const startButton = document.getElementById("start");
const waitingRoom = document.getElementById("waiting-room");
const gameWindow = document.querySelector(".game-window");
const banner = document.getElementById("scene-selection");
const gameLog = document.getElementById("game-log");
const heroStats = document.getElementById("hero-stats");
const itemsBar = document.getElementById("items");
const turnOrder = document.getElementById("turn-order");
const roleBanner = document.getElementById("role-banner");
const announcement = document.getElementById("announcement");
const gameOver = document.getElementById("game-over");
const victory = document.getElementById("victory");
const victorySummary = document.getElementById("victory-summary");
const continueAfterVictoryButton = document.getElementById("continue-after-victory");
const debugButtons = {
  endBattle: document.getElementById("debug-end-battle"),
  skipKey: document.getElementById("debug-skip-key"),
  skipFinale: document.getElementById("debug-skip-finale")
};
const actionButtons = [
  document.getElementById("attack"),
  document.getElementById("defend"),
  document.getElementById("ability1"),
  document.getElementById("ability2"),
  document.getElementById("ability3")
];
const EFFECT_DESCRIPTIONS = {
  "damage": (a) => `Deal ${a.value} damage (+ attack bonus)`,
  "heal": (a) => `Heal an ally for ${a.value}`,
  "heal-revive": (a) => `Heal an ally for ${a.value}, or revive a downed ally`,
  "heal-all-damage": (a) => `Heal all allies and damage all foes for ${a.value}`,
  "defend": () => "Halve the next hit you take",
  "revive": (a) => `Revive a downed ally at ${a.value}% HP`,
  "buff": (a) => `Give an ally +${a.value} attack for this battle`,
  "attack-up": (a) => `Permanently gain +${a.value} attack`
};

let id = "";
let hostId = "";
let hasJoinedRoom = false;
let scenePromise;
let mapPromise;
let prevGameState = null;
let privateView = null;
let lastEventSeq = 0;
let announcementTimer = null;
let connectionStatusInterval = null;
let victoryMessages = [];
const music = createMusicPlayer();

const isBattlePhase = (phase) => phase === "battle" || phase === "finale";
const findCharacter = (gameState, playerId) =>
  gameState?.characters?.find((character) => character.playerId === playerId);
const isOut = (entity) => !entity || entity.downed || entity.hp <= 0;

function playRoomMusic(selection) {
  if (!selection?.src) return;
  music.playFile(selection.src, {
    mode: selection.mode,
    fadeOutMs: selection.fadeOutMs,
    onEnd: selection.advanceOnEnd
      ? () => send({ type: "next-music", currentSrc: selection.src })
      : undefined
  });
}

roomCodeElement.textContent = roomCode ? roomCode.toUpperCase() : "";

const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
let socket;
let retryAttempt = 0;

function showConnectionStatus(message) {
  connectionStatus.hidden = false;
  connectionStatus.textContent = message;
  if (connectionStatusInterval) clearInterval(connectionStatusInterval);
  connectionStatusInterval = setInterval(() => {
    connectionStatus.hidden = true;
    clearInterval(connectionStatusInterval);
    connectionStatusInterval = null;
  }, 5000);
}

function send(message) {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    showConnectionStatus("Not connected to the server.");
    return false;
  }
  socket.send(JSON.stringify(message));
  return true;
}

function connect() {
  const connection = new WebSocket(`${protocol}//${window.location.host}`);
  socket = connection;
  let serverError = "";

  connection.addEventListener("open", () => {
    showConnectionStatus("Connected. Checking room...");
    connection.send(JSON.stringify({
      type: "join-room",
      code: roomCode
    }));
  });

  connection.addEventListener("message", (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch (error) {
      console.error("Received an invalid server message:", error);
      showConnectionStatus("Received an invalid response from the server.");
      return;
    }

    if (message.type === "joined") {
      const previousId = id;
      const wasReconnecting = hasJoinedRoom;

      id = message.playerId;
      hostId = message.host;
      retryAttempt = 0;

      const isHost = message.host === id;
      startButton.hidden = !isHost;
      startButton.disabled = false;
      renderPlayers(message.players);

      if (message.resumed) {
        showConnectionStatus(`Reconnected to room ${message.code}.`);
      } else if (wasReconnecting && previousId !== id) {
        showConnectionStatus("Your previous session was not restored. You joined as a new player.");
      } else {
        showConnectionStatus(`Joined room ${message.code} as ${isHost ? "host" : "player"}.`);
      }

      hasJoinedRoom = true;
      if (message.privateView) setPrivateView(message.privateView, false);
      if (message.status === 1) {
        startGame(message.gameState, message.music);
      } else {
        playRoomMusic(message.music);
      }
    } else if (message.type === "players") {
      renderPlayers(message.players);
    } else if (message.type === "game-started") {
      startGame(message.gameState, message.music);
    } else if (message.type === "server-update") {
      if (prevGameState) update(message.gameState, message.music);
      else startGame(message.gameState, message.music);
    } else if (message.type === "music-track") {
      playRoomMusic(message.music);
    } else if (message.type === "private-update") {
      setPrivateView(message.view, true);
    } else if (message.type === "action-received") {
      return;
    } else if (message.type === "error") {
      serverError = message.message;
      showConnectionStatus(serverError);
      if (prevGameState) {
        syncNavigation(prevGameState);
        renderTurn(prevGameState);
      }
      Object.values(debugButtons).forEach((button) => { button.disabled = false; });
      continueAfterVictoryButton.disabled = false;
    }
  });

  connection.addEventListener("close", (event) => {
    startButton.disabled = true;

    if (event.code === 4001) {
      showConnectionStatus("This room was opened in another tab. This tab has been disconnected.");
      return;
    }

    if (event.code === 1008) {
      showConnectionStatus(serverError || "The server rejected the connection.");
      return;
    }

    const baseDelay = Math.min(1000 * (2 ** retryAttempt), 30000);
    const delay = Math.min(30000, baseDelay * (0.8 + Math.random() * 0.4));
    retryAttempt = Math.min(retryAttempt + 1, 5);

    showConnectionStatus(`Disconnected. Retrying in about ${Math.ceil(delay / 1000)} seconds...`);
    setTimeout(connect, delay);
  });

  connection.addEventListener("error", (error) => {
    console.error("WebSocket connection error:", error);
  });
}

connect();

returnToMenuButton.addEventListener("click", () => {
  window.location.href = "/";
});
document.getElementById("game-over-menu").addEventListener("click", () => {
  window.location.href = "/";
});

continueAfterVictoryButton.addEventListener("click", () => {
  if (send({ type: "continue-after-victory" })) {
    continueAfterVictoryButton.disabled = true;
  }
});

function renderPlayers(players) {
  playersList.replaceChildren();

  for (const [slot, playerId] of players) {
    const player = document.createElement("li");
    player.textContent = `Player ${slot}`;

    if (playerId === id) {
      player.textContent += " (You)";
    }

    playersList.append(player);
  }
}

// ---------------------------
// MAP
// ---------------------------

async function updateMap(gameState) {
  const mapState = gameState?.public?.map ?? gameState?.map;
  if (!mapState) {
    throw new Error("Game state does not include public map data.");
  }

  if (!mapPromise) {
    mapPromise = createMapGrid(document.getElementById("map"), mapState, sendMove);
  }
  const mapScene = await mapPromise;
  if (privateView) mapScene.setSecretMap(privateView.fullMap);
  mapScene.updateMap(gameState);
  syncNavigation(gameState);
}

function syncNavigation(gameState) {
  mapPromise
    ?.then((mapScene) => mapScene.setNavigation({
      current: gameState.map?.current,
      frontier: gameState.map?.frontier,
      canSelect: gameState.phase === "explore" && gameState.turn?.currentId === id
    }))
    .catch((error) => {
      console.error("Could not update map navigation:", error);
    });
}

function sendMove(position) {
  if (!send({ type: "move", row: position.row, column: position.column })) {
    if (prevGameState) syncNavigation(prevGameState);
  }
}

function setPrivateView(view, announceRole) {
  const isNew = !privateView;
  privateView = view;
  roleBanner.hidden = !privateView || prevGameState?.phase === "gameover";
  mapPromise
    ?.then((mapScene) => {
      mapScene.setSecretMap(privateView.fullMap);
      if (prevGameState) mapScene.updateMap(prevGameState);
    })
    .catch((error) => console.error("Could not draw the secret map:", error));
  if (isNew && announceRole) {
    setTimeout(() => {
      announce("You have been turned. You are the IMPOSTER! Only you can see the full map. Lead the party astray, then defeat them at the exit.", 6000, "imposter");
    }, 3800);
  }
}

// ---------------------------
// SCENE
// ---------------------------

function sceneEnemies(gameState) {
  if (gameState.phase === "finale") {
    const imposter = findCharacter(gameState, gameState.imposterId);
    if (!imposter) return [];
    return [{
      id: imposter.playerId,
      name: imposter.className,
      className: imposter.className,
      label: `IMPOSTER ${imposter.label ?? imposter.className} Lv${imposter.level}`,
      hp: imposter.hp,
      maxHp: imposter.maxHp,
      ap: imposter.ap,
      maxAp: imposter.maxAp,
      downed: imposter.downed,
      targetType: "character"
    }];
  }
  return (gameState.enemies ?? []).map((enemy) => ({
    id: enemy.id,
    name: enemy.name,
    label: enemy.label ?? enemy.name,
    hp: enemy.hp,
    maxHp: enemy.maxHp,
    downed: enemy.downed,
    targetType: "enemy"
  }));
}

function sceneParty(gameState) {
  if (gameState.phase !== "finale") return gameState.characters ?? [];
  return (gameState.characters ?? []).filter((character) => character.playerId !== gameState.imposterId);
}

function sceneState(gameState) {
  return { ...gameState, enemies: sceneEnemies(gameState) };
}

function withScene(run) {
  scenePromise?.then((scene) => {
    if (scene) run(scene);
  });
}

function startGame(gameState, musicSelection) {
  gameWindow.prepend(connectionStatus);
  waitingRoom.hidden = true;
  gameWindow.hidden = false;
  playRoomMusic(musicSelection);

  const mapElement = document.getElementById("map");
  updateMap(gameState).catch((error) => {
    console.error("Could not update the game map:", error);
    mapElement.textContent = "Could not update the map.";
  });

  if (!scenePromise) {
    const sceneStatus = document.getElementById("scene-status");
    sceneStatus.textContent = "Loading scene...";
    scenePromise = createGameScene(
      document.getElementById("game-scene"),
      sceneStatus,
      banner
    ).catch((error) => {
      console.error("Could not load the game scene:", error);
      banner.textContent = "Could not load the scene. Refresh to try again.";
    });
  }
  if (isBattlePhase(gameState.phase)) {
    withScene((scene) => scene.showBattle(sceneState(gameState)));
  } else if (gameState.phase === "gameover") {
    showGameOver(gameState);
  }
  if (gameState.battle?.pendingVictory) {
    victoryMessages = (gameState.log ?? []).filter(isVictoryRewardMessage);
  }

  lastEventSeq = gameState.event?.seq ?? 0;
  prevGameState = gameState;
  renderAll(gameState);
}

function update(gameState, musicSelection) {
  const previous = prevGameState;
  const previousMap = previous.map;
  const nextMap = gameState.map;
  const positionKey = ({ row, column }) => `${row},${column}`;
  const changedPositions = new Map();
  const previousDiscovered = new Set(previousMap.discovered.map(positionKey));
  const previousFrontier = new Set(previousMap.frontier.map(positionKey));
  const nextFrontier = new Set(nextMap.frontier.map(positionKey));

  for (const position of nextMap.discovered) {
    if (!previousDiscovered.has(positionKey(position))) changedPositions.set(positionKey(position), position);
  }
  for (const position of nextMap.frontier) {
    if (!previousFrontier.has(positionKey(position))) changedPositions.set(positionKey(position), position);
  }
  for (const position of previousMap.frontier) {
    if (!nextFrontier.has(positionKey(position))) changedPositions.set(positionKey(position), position);
  }
  if (changedPositions.size > 0) {
    mapPromise
      ?.then((mapScene) => mapScene.updateMapTiles(gameState, [...changedPositions.values()]))
      .catch((error) => console.error("Could not update the game map:", error));
  }

  prevGameState = gameState;
  playRoomMusic(musicSelection);

  const wasBattle = isBattlePhase(previous.phase);
  const isBattle = isBattlePhase(gameState.phase);
  const victoryStarted = !previous.battle?.pendingVictory && gameState.battle?.pendingVictory;
  if (victoryStarted) {
    victoryMessages = newLogMessages(previous.log, gameState.log);
  } else if (!gameState.battle?.pendingVictory) {
    victoryMessages = [];
  }
  if (!wasBattle && isBattle) {
    withScene((scene) => scene.playBattleTransition(sceneState(gameState)));
    if (gameState.phase === "finale") {
      const imposter = findCharacter(gameState, gameState.imposterId);
      announce(imposter?.playerId === id
        ? "Your moment has come. Destroy the party!"
        : `The imposter is revealed: ${imposter?.label ?? "???"}!`, 4500, "imposter");
    }
  } else if (wasBattle && gameState.phase === "explore") {
    withScene((scene) => scene.playBattleExit());
  }

  if (previous.part !== 2 && gameState.part === 2) {
    setTimeout(() => announce("The key is found... but one of you has been turned. Reach the exit!", 3500), 1500);
  }

  if (gameState.phase === "gameover" && previous.phase !== "gameover") {
    showGameOver(gameState);
  }

  if (gameState.event && gameState.event.seq > lastEventSeq) {
    lastEventSeq = gameState.event.seq;
    const event = gameState.event;
    withScene((scene) => scene.playEvent(event));
  }

  renderAll(gameState);
}

function renderAll(gameState) {
  syncNavigation(gameState);
  renderTurn(gameState);
  renderLog(gameState);
  renderHero(gameState);
  renderTurnOrder(gameState);
  renderDebug(gameState);
  renderVictory(gameState);
  roleBanner.hidden = !privateView || gameState.phase === "gameover";
}

function renderVictory(gameState) {
  const pendingVictory = gameState.phase === "battle" && gameState.battle?.pendingVictory;
  victory.hidden = !pendingVictory;
  victorySummary.replaceChildren(...victoryMessages.map((message) => {
    const item = document.createElement("li");
    item.textContent = message;
    return item;
  }));
  continueAfterVictoryButton.hidden = !pendingVictory || hostId !== id;
  continueAfterVictoryButton.disabled = false;
}

function newLogMessages(previousLog, nextLog) {
  const previous = previousLog ?? [];
  const next = nextLog ?? [];
  let overlap = 0;
  for (let size = Math.min(previous.length, next.length); size > 0; size--) {
    if (previous.slice(-size).every((message, index) => message === next[index])) {
      overlap = size;
      break;
    }
  }
  return next.slice(overlap).filter(isVictoryRewardMessage);
}

function isVictoryRewardMessage(message) {
  return message.includes("Each standing hero earns")
    || message.includes("reached level")
    || message.includes("found a");
}

function renderTurn(gameState) {
  renderActionButtons(gameState);
  banner.hidden = gameState.phase !== "explore";

  withScene((scene) => {
    scene.renderParty(sceneParty(gameState), gameState.turn, id);
    if (isBattlePhase(gameState.phase)) scene.renderEnemies(sceneEnemies(gameState));
  });

  const me = findCharacter(gameState, id);
  const currentId = gameState.turn?.currentId;
  const current = findCharacter(gameState, currentId);

  if (gameState.phase === "gameover") {
    banner.textContent = gameState.outcome?.text ?? "The game is over.";
  } else if (isBattlePhase(gameState.phase) && gameState.battle?.current?.type === "enemy") {
    const enemy = gameState.enemies?.find((entry) => entry.id === currentId);
    banner.textContent = `${enemy?.label ?? enemy?.name ?? "The enemy"} is attacking...`;
  } else if (me && isOut(me) && isBattlePhase(gameState.phase)) {
    banner.textContent = "You are downed. An ally can revive you.";
  } else if (!current) {
    banner.textContent = "Waiting for the next turn.";
  } else if (currentId === id) {
    banner.textContent = gameState.phase === "explore"
      ? "Your turn: choose a highlighted room on the map."
      : "Your turn: choose an action.";
  } else {
    const verb = gameState.phase === "explore" ? "choose the path" : "act";
    banner.textContent = `Waiting for P${current.slot} ${current.className} to ${verb}...`;
  }
}

function canAct(gameState) {
  return isBattlePhase(gameState.phase) && gameState.turn?.currentId === id;
}

function describe(action) {
  const text = EFFECT_DESCRIPTIONS[action.effect]?.(action) ?? action.name;
  return action.targetCount > 1 ? `${text} (up to ${action.targetCount} targets)` : text;
}

function renderActionButtons(gameState) {
  const character = findCharacter(gameState, id);
  const unlocked = character?.unlockedAbilities ?? [];
  const locked = (character?.abilities ?? []).slice().reverse();
  const actions = [character?.basicAction, character?.defendAction, ...unlocked];
  const labels = ["Attack", "Defend"];
  const allowed = canAct(gameState);

  actionButtons.forEach((button, index) => {
    const action = actions[index] ?? null;
    if (action) {
      const apCost = action.apCost ?? 10 * (action.level ?? 1);
      button.textContent = action.name;
      button.title = `${describe(action)} · ${apCost} AP`;
      button.disabled = !allowed || character.ap < apCost;
      button.action = action;
      return;
    }
    const lockedIndex = index - actions.length;
    const lockedAbility = locked[lockedIndex];
    button.textContent = lockedAbility
      ? `${lockedAbility.name} (Lv ${unlocked.length + lockedIndex + 1})`
      : labels[index] ?? "—";
    button.title = lockedAbility ? `Unlocks at level ${unlocked.length + lockedIndex + 1}` : "";
    button.disabled = true;
    button.action = null;
  });
}

function renderHero(gameState) {
  const me = findCharacter(gameState, id);
  if (!me) {
    heroStats.textContent = "";
    itemsBar.replaceChildren();
    return;
  }
  const xpText = me.nextLevelXp ? `XP ${me.xp}/${me.nextLevelXp}` : `XP ${me.xp} (max)`;
  heroStats.textContent =
    `P${me.slot} ${me.className} · Lv ${me.level} · HP ${me.hp}/${me.maxHp} · AP ${me.ap}/${me.maxAp} · ATK ${me.attack + (me.tempAttack ?? 0)} · ${xpText}`;

  const allowed = canAct(gameState);
  const buttons = (me.itemsList ?? []).map((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.name;
    button.title = describe(item);
    button.disabled = !allowed;
    button.addEventListener("click", () => chooseAction(item));
    return button;
  });
  if (buttons.length === 0) {
    const empty = document.createElement("span");
    empty.className = "empty";
    empty.textContent = "No items";
    buttons.push(empty);
  }
  itemsBar.replaceChildren(...buttons);
}

function renderLog(gameState) {
  gameLog.replaceChildren(...(gameState.log ?? []).map((line) => {
    const item = document.createElement("li");
    item.textContent = line;
    return item;
  }));
  gameLog.parentElement.scrollTop = gameLog.parentElement.scrollHeight;
}

function renderTurnOrder(gameState) {
  const order = gameState.battle?.order;
  if (!isBattlePhase(gameState.phase) || !order) {
    turnOrder.hidden = true;
    return;
  }
  turnOrder.hidden = false;
  turnOrder.replaceChildren(...order.map((entry, index) => {
    const item = document.createElement("li");
    const entity = entry.type === "character"
      ? findCharacter(gameState, entry.id)
      : gameState.enemies?.find((enemy) => enemy.id === entry.id);
    const foe = entry.type === "enemy" || (gameState.phase === "finale" && entry.id === gameState.imposterId);
    item.textContent = entry.name + (entry.id === id ? " (You)" : "");
    if (foe) item.classList.add("enemy");
    if (index === gameState.battle.index) item.classList.add("current");
    if (isOut(entity)) item.classList.add("out");
    return item;
  }));
}

function renderDebug(gameState) {
  debugButtons.endBattle.hidden = !isBattlePhase(gameState.phase);
  debugButtons.skipKey.hidden = !(gameState.phase === "explore" && gameState.part !== 2);
  debugButtons.skipFinale.hidden = gameState.phase !== "explore";
  Object.values(debugButtons).forEach((button) => { button.disabled = false; });
}

function announce(text, ms = 3500, variant = "") {
  clearTimeout(announcementTimer);
  announcement.textContent = text;
  announcement.className = variant;
  announcement.hidden = false;
  announcementTimer = setTimeout(() => {
    announcement.hidden = true;
  }, ms);
}

function showGameOver(gameState) {
  const outcome = gameState.outcome ?? { winner: "none", text: "The game is over." };
  const amImposter = gameState.imposterId === id;
  const iWon = (outcome.winner === "party" && !amImposter) || (outcome.winner === "imposter" && amImposter);
  const titles = { party: "The Party Wins!", imposter: "The Imposter Wins!", none: "Everyone Loses" };
  document.getElementById("game-over-title").textContent =
    outcome.winner === "none" ? titles.none : `${titles[outcome.winner]} ${iWon ? "(You win!)" : "(You lose)"}`;
  document.getElementById("game-over-text").textContent = outcome.text;
  const imposter = findCharacter(gameState, gameState.imposterId);
  document.getElementById("game-over-imposter").textContent = imposter
    ? `The imposter was P${imposter.slot} ${imposter.className}${amImposter ? " (you)" : ""}.`
    : "There was no imposter this run.";
  gameOver.hidden = false;
  roleBanner.hidden = true;
}

// ---------------------------
// ACTIONS
// ---------------------------

function sideOf(gameState, entity) {
  if (entity.type === "enemy") return "foe";
  if (gameState.phase === "finale" && entity.id === gameState.imposterId) return "foe";
  return "party";
}

function targetFilter(action, gameState) {
  const mySide = sideOf(gameState, { type: "character", id });
  return (entity) => {
    const target = entity.type === "character"
      ? findCharacter(gameState, entity.id)
      : gameState.enemies?.find((enemy) => enemy.id === entity.id);
    if (!target) return false;
    const ally = sideOf(gameState, entity) === mySide;
    switch (action.effect) {
      case "damage": return !ally && !isOut(target);
      case "heal":
      case "buff": return ally && !isOut(target);
      case "heal-revive": return ally;
      case "revive": return ally && isOut(target);
      default: return true;
    }
  };
}

function chooseAction(action) {
  if (!action || !prevGameState || !canAct(prevGameState)) return;

  const sendAction = (targets) => {
    const message = { type: "action", actionName: action.name, targets };
    if (action.item) message.itemId = action.id;
    if (send(message)) {
      banner.textContent = `Using ${action.name}...`;
    }
  };

  if (action.targetCount === 0) {
    sendAction([]);
    return;
  }

  scenePromise
    ?.then((scene) => {
      if (!scene) throw new Error("The game scene is not available for target selection.");
      scene.selectTargets(action.targetCount, sendAction, targetFilter(action, prevGameState));
    })
    .catch((error) => {
      console.error("Could not select action targets:", error);
      showConnectionStatus(error.message);
    });
}

startButton.addEventListener("click", () => {
  send({ type: "start-game" });
});

actionButtons.forEach((button) => {
  button.addEventListener("click", () => chooseAction(button.action));
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  withScene((scene) => {
    if (scene.cancelTargetSelection() && prevGameState) renderTurn(prevGameState);
  });
});

const debugMessages = [
  [debugButtons.endBattle, "debug-end-battle"],
  [debugButtons.skipKey, "debug-skip-to-key"],
  [debugButtons.skipFinale, "debug-skip-to-finale"]
];
for (const [button, type] of debugMessages) {
  button.addEventListener("click", () => {
    if (send({ type })) button.disabled = true;
  });
}
