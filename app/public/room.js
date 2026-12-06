const roomCode = new URLSearchParams(window.location.search).get("code");
const roomCodeElement = document.getElementById("room-code");
const connectionStatus = document.getElementById("connection-status");
const playersList = document.getElementById("players");
const returnToMenuButton = document.getElementById("return-to-menu");
const startButton = document.getElementById("start");
const waitingRoom = document.getElementById("waiting-room");
const gameWindow = document.querySelector(".game-window");
const debugEndBattleButton = document.getElementById("debug-end-battle");
const actionButtons = [
  document.getElementById("attack"),
  document.getElementById("defend"),
  document.getElementById("ability1"),
  document.getElementById("ability2"),
  document.getElementById("ability3")
];
let id = "";
let hasJoinedRoom = false;
let scenePromise;
let mapPromise;
let prevGameState = null;
const music = createMusicPlayer();
const battleIntroMs = 1300;

music.play("title");

function battleMusic(gameState) {
  return gameState.battle?.boss ? "boss" : "battle";
}

function playOverworldMusic() {
  music.play("overworld");
}

roomCodeElement.textContent = roomCode ? roomCode.toUpperCase() : "";

const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
let socket;
let retryAttempt = 0;

function connect() {
  const connection = new WebSocket(`${protocol}//${window.location.host}`);
  socket = connection;
  let serverError = "";

  connection.addEventListener("open", () => {
    connectionStatus.textContent = "Connected. Checking room...";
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
      connectionStatus.textContent = "Received an invalid response from the server.";
      return;
    }

    if (message.type === "joined") {
      const previousId = id;
      const wasReconnecting = hasJoinedRoom;

      id = message.playerId;
      retryAttempt = 0;

      const isHost = message.host === id;
      startButton.hidden = !isHost;
      startButton.disabled = false;
      renderPlayers(message.players);

      if (message.resumed) {
        connectionStatus.textContent = `Reconnected to room ${message.code}.`;
      } else if (wasReconnecting && previousId !== id) {
        connectionStatus.textContent =
          "Your previous session was not restored. You joined as a new player.";
      } else {
        connectionStatus.textContent =
          `Joined room ${message.code} as ${isHost ? "host" : "player"}.`;
      }

      hasJoinedRoom = true;
      if (message.status === 1) {
        startGame(message.gameState);
      }
    } else if (message.type === "players") {
      renderPlayers(message.players);
    } else if (message.type === "game-started") {
      startGame(message.gameState);
    } else if (message.type === "server-update") {
      update(message.gameState);
    } else if (message.type === "action-received") {
      document.getElementById("scene-selection").textContent =
        `Server received ${message.actionName}.`;
    } else if (message.type === "error") {
      serverError = message.message;
      connectionStatus.textContent = serverError;
      if (prevGameState) syncNavigation(prevGameState);
      debugEndBattleButton.disabled = false;
    }
  });

  connection.addEventListener("close", (event) => {
    startButton.disabled = true;

    if (event.code === 4001) {
      connectionStatus.textContent =
        "This room was opened in another tab. This tab has been disconnected.";
      return;
    }

    if (event.code === 1008) {
      connectionStatus.textContent =
        serverError || "The server rejected the connection.";
      return;
    }

    const baseDelay = Math.min(1000 * (2 ** retryAttempt), 30000);
    const delay = Math.min(30000, baseDelay * (0.8 + Math.random() * 0.4));
    retryAttempt = Math.min(retryAttempt + 1, 5);

    connectionStatus.textContent =
      `Disconnected. Retrying in about ${Math.ceil(delay / 1000)} seconds...`;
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

async function updateMap(gameState) {
  const mapState = gameState?.public?.map ?? gameState?.map;
  if (!mapState) {
    throw new Error("Game state does not include public map data.");
  }

  if (!mapPromise) {
    mapPromise = createMapGrid(document.getElementById("map"), mapState, sendMove);
  }
  const mapScene = await mapPromise;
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
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    connectionStatus.textContent = "Not connected to the server.";
    if (prevGameState) syncNavigation(prevGameState);
    return;
  }
  socket.send(JSON.stringify({ type: "move", row: position.row, column: position.column }));
}

function startGame(gameState) {
  gameWindow.prepend(connectionStatus);
  waitingRoom.hidden = true;
  gameWindow.hidden = false;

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
      document.getElementById("scene-selection")
    ).catch((error) => {
      console.error("Could not load the game scene:", error);
      sceneStatus.textContent = "Could not load the scene. Refresh to try again.";
    });
  }
  if (gameState.phase === "battle") {
    scenePromise?.then((scene) => scene?.showBattle(gameState));
    music.play(battleMusic(gameState));
  } else {
    playOverworldMusic();
  }
  renderTurn(gameState);

  prevGameState = gameState;
}

function renderTurn(gameState) {
  debugEndBattleButton.hidden = gameState.phase !== "battle";
  debugEndBattleButton.disabled = false;
  renderActionButtons(gameState);

  scenePromise?.then((scene) => {
    if (!scene) return;
    scene.renderParty(gameState.characters, gameState.turn, id);
  });

  const banner = document.getElementById("scene-selection");
  const currentId = gameState.turn?.currentId;
  const current = gameState.characters?.find((c) => c.playerId === currentId);
  if (!current) {
    banner.textContent = "Waiting for the first turn.";
  } else if (currentId === id) {
    banner.textContent = gameState.phase === "explore"
      ? "Your turn: choose a direction on the map."
      : "Your turn: choose an action.";
  } else {
    banner.textContent = `Waiting for P${current.slot} ${current.className}...`;
  }
}

function renderActionButtons(gameState) {
  const character = gameState.characters?.find((player) => player.playerId === id);
  const abilities = character
    ? [
        ...(character.abilities ?? []),
        ...(character.unlockedAbilities ?? []).slice().reverse()
      ]
    : [];
  const actions = [
    character?.basicAction,
    character?.defendAction,
    ...abilities
  ];
  const labels = ["Attack", "Defend", "Ability 1", "Ability 2", "Ability 3"];
  const canAct = gameState.phase === "battle" && gameState.turn?.currentId === id;

  actionButtons.forEach((button, index) => {
    const action = actions[index] ?? null;
    button.textContent = action?.name ?? labels[index];
    button.disabled = !action || !canAct;
    button.action = action;
  });
}

function chooseAction(action) {
  if (!action || !prevGameState) return;
  if (prevGameState.phase !== "battle" || prevGameState.turn?.currentId !== id) {
    return;
  }
  if (!Number.isInteger(action.targetCount) || action.targetCount < 0) {
    connectionStatus.textContent = `Action ${action.name} has an invalid target count.`;
    return;
  }

  const sendAction = (targets) => {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      connectionStatus.textContent = "Not connected to the server.";
      return;
    }

    socket.send(JSON.stringify({
      type: "action",
      actionName: action.name,
      targets
    }));
    document.getElementById("scene-selection").textContent =
      `Sending ${action.name} to the server...`;
  };

  if (action.targetCount === 0) {
    sendAction([]);
    return;
  }

  scenePromise
    ?.then((scene) => {
      if (!scene) {
        throw new Error("The game scene is not available for target selection.");
      }
      scene.selectTargets(action.targetCount, sendAction);
    })
    .catch((error) => {
      console.error("Could not select action targets:", error);
      connectionStatus.textContent = error.message;
    });
}

function update(gameState) {
  const previousMap = prevGameState.map;
  const nextMap = gameState.map;
  if (nextMap !== previousMap) {
    const positionKey = ({ row, column }) => `${row},${column}`;
    const previousDiscovered = new Set(previousMap.discovered.map(positionKey));
    const previousFrontier = new Set(previousMap.frontier.map(positionKey));
    const nextDiscovered = new Set(nextMap.discovered.map(positionKey));
    const nextFrontier = new Set(nextMap.frontier.map(positionKey));
    const changedPositions = new Map();

    for (const position of nextMap.discovered) {
      if (!previousDiscovered.has(positionKey(position))) {
        changedPositions.set(positionKey(position), position);
      }
    }
    for (const position of nextMap.frontier) {
      if (!previousFrontier.has(positionKey(position))) {
        changedPositions.set(positionKey(position), position);
      }
    }
    for (const position of previousMap.frontier) {
      if (!nextFrontier.has(positionKey(position))) {
        changedPositions.set(positionKey(position), position);
      }
    }

    if (changedPositions.size > 0) {
      mapPromise
        .then((mapScene) => mapScene.updateMapTiles(gameState, [...changedPositions.values()]))
        .catch((error) => {
          console.error("Could not update the game map:", error);
        });
    }
  }

  if (prevGameState.phase !== "battle" && gameState.phase === "battle") {
    scenePromise?.then((scene) => scene?.playBattleTransition(gameState));
    music.play(battleMusic(gameState), { fadeOutMs: battleIntroMs });
  } else if (prevGameState.phase === "battle" && gameState.phase !== "battle") {
    scenePromise?.then((scene) => scene?.playBattleExit());
    music.play("clear", { onEnd: playOverworldMusic });
  }
  syncNavigation(gameState);
  renderTurn(gameState);

  prevGameState = gameState;
}

startButton.addEventListener("click", () => {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    connectionStatus.textContent = "Not connected to the server.";
    return;
  }
  socket.send(JSON.stringify({ type: "start-game" }));
});

actionButtons.forEach((button) => {
  button.addEventListener("click", () => chooseAction(button.action));
});

debugEndBattleButton.addEventListener("click", () => {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    connectionStatus.textContent = "Not connected to the server.";
    return;
  }
  debugEndBattleButton.disabled = true;
  socket.send(JSON.stringify({ type: "debug-end-battle" }));
});