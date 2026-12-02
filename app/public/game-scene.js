// The main dungeon scene. The party is drawn as a non-interactive turn-order
// strip along the bottom; call app.renderParty(...) with server state to update it.
async function createGameScene(host, statusElement, selectionElement) {
  const { Application, Assets, Container, Sprite, Graphics, Text } = PIXI;
  const gameWindow = host.closest(".game-window");
  if (!gameWindow) {
    throw new Error("The game scene must be inside .game-window.");
  }
  const app = new Application();
  let resizeObserver;

  try {
    await app.init({
      width: Math.max(1, host.clientWidth),
      height: Math.max(1, host.clientHeight),
      backgroundColor: 0x17201c,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2)
    });

    // The four playable classes. PNGs are exported from the .aseprite sources
    // (browsers cannot read .aseprite files directly).
    const playableCharacters = [
      { name: "Knight", url: "assets/Knight.png" },
      { name: "Cleric", url: "assets/Cleric.png" },
      { name: "Rogue", url: "assets/Rogue.png" },
      { name: "Wizard", url: "assets/Wizard.png" }
    ];

    const textures = await Assets.load([
      "assets/background.jpg",
      ...playableCharacters.map(character => character.url)
    ]);

    // Pixel art: use nearest-neighbor sampling so scaling keeps hard edges.
    for (const { url } of playableCharacters) {
      textures[url].source.scaleMode = "nearest";
    }

    // All positions use this logical scene size, regardless of window size.
    const sceneWidth = 800;
    const sceneHeight = 450;
    const world = new Container();
    const backgroundLayer = new Container();
    const characterLayer = new Container();
    const effectsLayer = new Container();
    backgroundLayer.eventMode = "none";
    effectsLayer.eventMode = "none";
    world.addChild(backgroundLayer, characterLayer, effectsLayer);
    app.stage.addChild(world);

    const background = new Sprite(textures["assets/background.jpg"]);
    const coverScale = Math.max(
      sceneWidth / background.texture.width,
      sceneHeight / background.texture.height
    );
    background.scale.set(coverScale);
    background.anchor.set(0.5);
    background.position.set(sceneWidth / 2, sceneHeight / 2);
    backgroundLayer.addChild(background);

    // Clip the cover-sized background to the logical scene rectangle.
    const sceneMask = new Graphics().rect(0, 0, sceneWidth, sceneHeight).fill(0xffffff);
    sceneMask.eventMode = "none";
    world.addChild(sceneMask);
    world.mask = sceneMask;

    // ---- Turn-order party strip ----
    // Party sprites are UI only (not clickable). They sit in a band along the
    // bottom of the scene in turn order; the active player's sprite hovers.
    characterLayer.eventMode = "none";
    const partyBaseY = 420;       // feet of each sprite, in logical scene units
    const hoverHeight = 12;       // how far the active sprite lifts
    const partySprites = new Map(); // playerId -> { root, sprite, label, className }
    let activeId = null;

    function createPartyMember(character) {
      const root = new Container();
      const sprite = new Sprite(textures[`assets/${character.className}.png`]);
      sprite.anchor.set(0.5, 1);
      const label = new Text({
        text: "",
        style: {
          fontFamily: "system-ui, sans-serif",
          fontSize: 14,
          fontWeight: "bold",
          fill: 0xffffff,
          stroke: { color: 0x000000, width: 3 }
        }
      });
      label.anchor.set(0.5, 0);
      label.y = 2;
      root.addChild(sprite, label);
      root.y = partyBaseY;
      characterLayer.addChild(root);
      return { root, sprite, label, className: character.className };
    }

    // characters: gameState.characters, turn: gameState.turn, myId: this player's id.
    app.renderParty = (characters = [], turn = {}, myId = null) => {
      activeId = turn.currentId ?? null;

      // Remove sprites for players who are no longer in the party.
      const ids = new Set(characters.map((character) => character.playerId));
      for (const [playerId, entry] of partySprites) {
        if (!ids.has(playerId)) {
          entry.root.destroy({ children: true });
          partySprites.delete(playerId);
        }
      }

      // Order by turn order (ids there can include enemies; skip those),
      // then append any character not currently in the order (e.g. downed).
      const byId = new Map(characters.map((character) => [character.playerId, character]));
      const ordered = (turn.order ?? []).filter((id) => byId.has(id)).map((id) => byId.get(id));
      for (const character of characters) {
        if (!ordered.includes(character)) ordered.push(character);
      }

      const spacing = sceneWidth / (ordered.length + 1);
      ordered.forEach((character, i) => {
        let entry = partySprites.get(character.playerId);
        if (!entry) {
          entry = createPartyMember(character);
          partySprites.set(character.playerId, entry);
        }
        if (entry.className !== character.className) {
          entry.sprite.texture = textures[`assets/${character.className}.png`];
          entry.className = character.className;
        }

        const isActive = character.playerId === activeId;
        entry.root.x = spacing * (i + 1);
        entry.label.text =
          `P${character.slot} ${character.className}` +
          (character.playerId === myId ? " (You)" : "");
        entry.label.style.fill = isActive ? 0xffcf70 : 0xffffff;
        entry.root.alpha = character.downed ? 0.35 : 1;
      });
    };

    // Active sprite bobs above the line; the others ease back down.
    let elapsed = 0;
    app.ticker.add((ticker) => {
      elapsed += ticker.deltaMS / 1000;
      for (const [playerId, entry] of partySprites) {
        const target = playerId === activeId
          ? -hoverHeight - Math.sin(elapsed * 4) * 4
          : 0;
        entry.sprite.y += (target - entry.sprite.y) * 0.2;
      }
    });

    app.stage.eventMode = "static";
    gameWindow.addEventListener("pointermove", (event) => {
      const bounds = gameWindow.getBoundingClientRect();
      const x = Math.round(event.clientX - bounds.left);
      const y = Math.round(event.clientY - bounds.top);
      statusElement.textContent = `Game pointer: x ${x}, y ${y}`;
    });
    gameWindow.addEventListener("pointerleave", () => {
      statusElement.textContent = "Move the pointer over the game window.";
    });

    function resize() {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      app.renderer.resize(width, height);
      const scale = Math.min(width / sceneWidth, height / sceneHeight);
      world.scale.set(scale);
      world.position.set((width - sceneWidth * scale) / 2, (height - sceneHeight * scale) / 2);
      app.stage.hitArea = app.screen;
    }

    app.canvas.setAttribute("role", "img");
    app.canvas.setAttribute("aria-label", "Dungeon scene. The party is shown in turn order along the bottom; the active player's character is raised.");
    host.append(app.canvas);
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();
    statusElement.textContent = "Move the pointer over the game window.";
    window.gameScene = app;
    return app;
  } catch (error) {
    resizeObserver?.disconnect();
    // Initialization can fail before a renderer exists (for example, no WebGL).
    if (app.renderer) app.destroy(true, { children: true });
    throw error;
  }
}

async function createMapGrid(host, mapState) {
  const { Application, Container, Sprite, Graphics, Texture } = PIXI;
  const columns = mapState?.dimensions?.width;
  const rows = mapState?.dimensions?.height;
  if (!Number.isInteger(columns) || columns < 1 || !Number.isInteger(rows) || rows < 1) {
    throw new Error("Map dimensions must be positive integers.");
  }

  const app = new Application();
  let resizeObserver;

  try {
    await app.init({
      width: Math.max(1, host.clientWidth),
      height: Math.max(1, host.clientHeight),
      backgroundColor: 0x17201c,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2)
    });

    const grid = new Container();
    const tiles = [];
    const tileByPosition = new Map();
    const tileColors = new Map();
    let hoveredTile = null;
    let selectedTile = null;
    const selectionOutline = new Graphics();
    selectionOutline.visible = false;
    selectionOutline.eventMode = "none";

    function updateTileTint(tile) {
      tile.tint = hoveredTile === tile ? 0xffe1a3 : tileColors.get(tile);
    }

    function selectTile(tile) {
      selectedTile = tile;
      selectionOutline.clear();
      selectionOutline
        .rect(tile.x, tile.y, tile.width, tile.height)
        .stroke({ width: 3, color: 0xffcf70 });
      selectionOutline.visible = true;
    }

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const tile = new Sprite(Texture.WHITE);
        tile.tint = 0x000000;
        tileColors.set(tile, 0x000000);
        tileByPosition.set(`${row},${column}`, tile);
        tile.eventMode = "static";
        tile.cursor = "pointer";
        tile.on("pointerover", () => {
          hoveredTile = tile;
          updateTileTint(tile);
        });
        tile.on("pointerout", () => {
          if (hoveredTile === tile) hoveredTile = null;
          updateTileTint(tile);
        });
        tile.on("pointertap", () => selectTile(tile));
        grid.addChild(tile);
        tiles.push({ tile, row, column });
      }
    }
    app.stage.addChild(grid);
    app.stage.addChild(selectionOutline);
    app.stage.eventMode = "static";

    function getMapState(gameState) {
      const map = gameState?.public?.map ?? gameState?.map;
      if (!map || !Array.isArray(map.discovered) || !Array.isArray(map.frontier)) {
        throw new Error("Game state must include public map discovery and frontier data.");
      }
      if (map.dimensions?.width !== columns || map.dimensions?.height !== rows) {
        throw new Error("Game state map dimensions do not match the rendered map.");
      }
      return map;
    }

    function getTile(position) {
      if (!Number.isInteger(position?.row) || !Number.isInteger(position?.column)) {
        throw new Error("Map positions must have integer row and column values.");
      }
      const tile = tileByPosition.get(`${position.row},${position.column}`);
      if (!tile) {
        throw new Error("Map position is outside the rendered map dimensions.");
      }
      return tile;
    }

    function updateMapTiles(gameState, positions) {
      const map = getMapState(gameState);
      const discovered = new Set(
        map.discovered.map((position) => {
          getTile(position);
          return `${position.row},${position.column}`;
        })
      );
      const frontier = new Set(
        map.frontier.map((position) => {
          getTile(position);
          return `${position.row},${position.column}`;
        })
      );

      for (const position of positions) {
        const key = `${position.row},${position.column}`;
        const tile = getTile(position);
        const color = discovered.has(key)
          ? 0x0000ff
          : frontier.has(key)
            ? 0xadd8e6
            : 0x000000;
        tileColors.set(tile, color);
        updateTileTint(tile);
      }
    }

    function updateMap(gameState) {
      updateMapTiles(
        gameState,
        tiles.map(({ row, column }) => ({ row, column }))
      );
    }

    app.updateMap = updateMap;
    app.updateMapTiles = updateMapTiles;

    app.canvas.setAttribute("role", "img");
    app.canvas.setAttribute("aria-label", `Dungeon map with ${rows} rows and ${columns} columns.`);
    host.replaceChildren(app.canvas);

    function resize() {
      const style = window.getComputedStyle(host);
      const horizontalPadding =
        parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const verticalPadding =
        parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const width = Math.max(1, host.clientWidth - horizontalPadding);
      const height = Math.max(1, host.clientHeight - verticalPadding);
      app.renderer.resize(width, height);
      app.stage.hitArea = app.screen;

      const gap = 2;
      const padding = 8;
      const tileSize = Math.max(1, Math.floor(Math.min(
        (width - padding * 2 - gap * (columns - 1)) / columns,
        (height - padding * 2 - gap * (rows - 1)) / rows
      )));
      const gridWidth = columns * tileSize + gap * (columns - 1);
      const gridHeight = rows * tileSize + gap * (rows - 1);
      const left = Math.floor((width - gridWidth) / 2);
      const top = Math.floor((height - gridHeight) / 2);

      for (const { tile, row, column } of tiles) {
        tile.position.set(
          left + column * (tileSize + gap),
          top + row * (tileSize + gap)
        );
        tile.width = tileSize;
        tile.height = tileSize;
      }
      if (selectedTile) selectTile(selectedTile);
    }

    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();
    return app;
  } catch (error) {
    resizeObserver?.disconnect();
    if (app.renderer) app.destroy(true, { children: true });
    throw error;
  }
}
