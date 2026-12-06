async function createGameScene(host, statusElement, selectionElement) {
  const { Application, Assets, Container, Sprite, AnimatedSprite, Graphics, Text, Texture, Rectangle } = PIXI;
  const gameWindow = host.closest(".game-window");
  const battleBackground = host.querySelector("#battle-bg");
  const fade = host.querySelector("#scene-fade");
  if (!gameWindow || !battleBackground || !fade) {
    throw new Error("The game scene must be inside .game-window with #battle-bg and #scene-fade.");
  }
  const app = new Application();
  let resizeObserver;

  try {
    await app.init({
      width: Math.max(1, host.clientWidth),
      height: Math.max(1, host.clientHeight),
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      roundPixels: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2)
    });

    const characterUrl = (className) => `assets/Characters/${className}.png`;
    const characterUrls = ["Knight", "Cleric", "Rogue", "Wizard"].map(characterUrl);
    const enemyUrls = {
      "Schnoz": "assets/Characters/Enemies/Schnoz.png",
      "Noseferatu Schnoz": "assets/Characters/Enemies/Noseferatu Schnoz.png"
    };
    const pixelArtUrls = [...characterUrls, ...Object.values(enemyUrls)];

    const textures = await Assets.load(["assets/background.jpg", ...pixelArtUrls]);

    for (const url of pixelArtUrls) {
      textures[url].source.scaleMode = "nearest";
    }

    function sliceSheet(texture, frameSize) {
      const frames = [];
      const columns = Math.floor(texture.width / frameSize);
      const rows = Math.floor(texture.height / frameSize);
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          frames.push(new Texture({
            source: texture.source,
            frame: new Rectangle(column * frameSize, row * frameSize, frameSize, frameSize)
          }));
        }
      }
      return frames;
    }

    const enemyFrames = {
      "Schnoz": [textures[enemyUrls["Schnoz"]]],
      "Noseferatu Schnoz": sliceSheet(textures[enemyUrls["Noseferatu Schnoz"]], 96)
    };

    const sceneWidth = 800;
    const sceneHeight = 450;
    const world = new Container();
    const backgroundLayer = new Container();
    const enemyLayer = new Container();
    const characterLayer = new Container();
    const effectsLayer = new Container();
    backgroundLayer.eventMode = "none";
    enemyLayer.eventMode = "passive";
    effectsLayer.eventMode = "none";
    world.addChild(backgroundLayer, enemyLayer, characterLayer, effectsLayer);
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

    const sceneMask = new Graphics().rect(0, 0, sceneWidth, sceneHeight).fill(0xffffff);
    sceneMask.eventMode = "none";
    world.addChild(sceneMask);
    world.mask = sceneMask;

    characterLayer.eventMode = "passive";
    const partyBaseY = 425;
    const exploreScale = 2;
    const battlePartyScale = 1.5;
    let partyScale = exploreScale;
    const hoverHeight = 16;
    const partySprites = new Map();
    const targetSprites = new Map();
    let targetSelection = null;
    let activeId = null;

    function clearTargetSelection() {
      if (!targetSelection) return;
      for (const { sprite } of targetSelection.selected) {
        sprite.tint = 0xffffff;
      }
      targetSelection = null;
      for (const { sprite } of targetSprites.values()) {
        sprite.cursor = "default";
      }
    }

    function handleTargetTap(entity, sprite) {
      if (!targetSelection) return;
      const key = `${entity.type}:${entity.id}`;
      if (targetSelection.selectedIds.has(key)) return;

      targetSelection.selectedIds.add(key);
      targetSelection.selected.push({ entity, sprite });
      sprite.tint = 0xffcf70;

      if (targetSelection.selected.length === targetSelection.targetCount) {
        const { onComplete, selected } = targetSelection;
        const targets = selected.map(({ entity: selectedEntity }) => selectedEntity);
        clearTargetSelection();
        onComplete(targets);
      }
    }

    function registerTargetSprite(type, id, sprite) {
      const entity = { type, id };
      sprite.eventMode = "static";
      sprite.cursor = targetSelection ? "pointer" : "default";
      sprite.on("pointertap", () => handleTargetTap(entity, sprite));
      targetSprites.set(`${type}:${id}`, { entity, sprite });
    }

    function createPartyMember(character) {
      const root = new Container();
      const sprite = new Sprite(textures[characterUrl(character.className)]);
      sprite.anchor.set(0.5, 1);
      sprite.scale.set(partyScale);
      registerTargetSprite("character", character.playerId, sprite);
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

    app.renderParty = (characters = [], turn = {}, myId = null) => {
      activeId = turn.currentId ?? null;

      const ids = new Set(characters.map((character) => character.playerId));
      for (const [playerId, entry] of partySprites) {
        if (!ids.has(playerId)) {
          entry.root.destroy({ children: true });
          partySprites.delete(playerId);
          targetSprites.delete(`character:${playerId}`);
        }
      }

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
          entry.sprite.texture = textures[characterUrl(character.className)];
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

    app.selectTargets = (targetCount, onComplete) => {
      if (!Number.isInteger(targetCount) || targetCount < 0 || typeof onComplete !== "function") {
        throw new Error("Target selection requires a non-negative count and a completion callback.");
      }

      clearTargetSelection();
      if (targetCount === 0) {
        onComplete([]);
        return true;
      }
      if (targetSprites.size < targetCount) {
        selectionElement.textContent = `There are not enough targets for this action.`;
        return false;
      }

      targetSelection = {
        targetCount,
        onComplete,
        selected: [],
        selectedIds: new Set()
      };
      for (const { sprite } of targetSprites.values()) {
        sprite.cursor = "pointer";
      }
      selectionElement.textContent =
        `Choose ${targetCount} ${targetCount === 1 ? "target" : "targets"} by clicking sprites.`;
      return true;
    };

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

    const battleTiming = {
      zoomMs: 900,
      zoomScale: 3,
      fadeOutMs: 400,
      holdMs: 600,
      fadeInMs: 800
    };
    const enemyBaseY = 285;
    const enemyScales = { "Schnoz": 2.5, "Noseferatu Schnoz": 2.75 };
    const enemyFps = 10;
    let battleActive = false;

    const linear = (t) => t;
    const easeIn = (t) => t * t * t;
    const easeOut = (t) => 1 - (1 - t) ** 3;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    function tween(duration, ease, onUpdate) {
      return new Promise((resolve) => {
        let time = 0;
        const step = (ticker) => {
          time += ticker.deltaMS;
          const t = Math.min(1, time / duration);
          onUpdate(ease(t));
          if (t >= 1) {
            app.ticker.remove(step);
            resolve();
          }
        };
        app.ticker.add(step);
      });
    }

    function setPartyScale(scale) {
      partyScale = scale;
      for (const entry of partySprites.values()) {
        entry.sprite.scale.set(scale);
      }
    }

    function loadBattleBackground(name) {
      if (!name) return Promise.resolve();
      battleBackground.src = `assets/${name}.gif`;
      return battleBackground.decode().catch((error) => {
        console.error(`Could not load battle background ${name}:`, error);
      });
    }

    function spawnEnemies(enemies = []) {
      for (const [key, target] of targetSprites) {
        if (target.entity.type === "enemy") targetSprites.delete(key);
      }
      enemyLayer.removeChildren().forEach((child) => child.destroy());
      const spacing = sceneWidth / (enemies.length + 1);
      enemies.forEach((enemy, i) => {
        const frames = enemyFrames[enemy.name];
        if (!frames) {
          console.error(`No sprite for enemy ${enemy.name}`);
          return;
        }
        let sprite;
        if (frames.length > 1) {
          sprite = new AnimatedSprite(frames);
          sprite.animationSpeed = enemyFps / 60;
          sprite.play();
        } else {
          sprite = new Sprite(frames[0]);
        }
        sprite.anchor.set(0.5, 1);
        sprite.scale.set(enemyScales[enemy.name] ?? 2.5);
        sprite.position.set(spacing * (i + 1), enemyBaseY);
        registerTargetSprite("enemy", enemy.id, sprite);
        enemyLayer.addChild(sprite);
      });
    }

    function enterBattleLayout(gameState) {
      background.visible = false;
      battleBackground.hidden = false;
      spawnEnemies(gameState.enemies);
      setPartyScale(battlePartyScale);
    }

    let sceneQueue = Promise.resolve();
    function queueScene(run) {
      sceneQueue = sceneQueue.then(run).catch((error) => {
        console.error("Scene transition failed:", error);
      });
      return sceneQueue;
    }

    function exitBattleLayout() {
      battleBackground.hidden = true;
      battleBackground.removeAttribute("src");
      enemyLayer.removeChildren().forEach((child) => child.destroy());
      background.scale.set(coverScale);
      background.visible = true;
      setPartyScale(exploreScale);
    }

    app.playBattleTransition = (gameState) => queueScene(() => enterBattle(gameState));
    app.showBattle = (gameState) => queueScene(() => showBattleNow(gameState));
    app.playBattleExit = () => queueScene(exitBattle);

    async function exitBattle() {
      if (!battleActive) return;
      await tween(battleTiming.fadeOutMs, linear, (t) => {
        fade.style.opacity = t;
      });
      exitBattleLayout();
      await wait(battleTiming.holdMs);
      await tween(battleTiming.fadeInMs, easeOut, (t) => {
        fade.style.opacity = 1 - t;
      });
      battleActive = false;
    }

    async function enterBattle(gameState) {
      if (battleActive) return;
      battleActive = true;
      const backgroundReady = loadBattleBackground(gameState.battle?.background);

      await tween(battleTiming.zoomMs, easeIn, (t) => {
        background.scale.set(coverScale * (1 + (battleTiming.zoomScale - 1) * t));
        characterLayer.alpha = 1 - t;
      });
      await tween(battleTiming.fadeOutMs, linear, (t) => {
        fade.style.opacity = t;
      });

      enterBattleLayout(gameState);
      await Promise.all([
        wait(battleTiming.holdMs),
        backgroundReady
      ]);

      await tween(battleTiming.fadeInMs, easeOut, (t) => {
        fade.style.opacity = 1 - t;
        characterLayer.alpha = t;
      });
    }

    function showBattleNow(gameState) {
      if (battleActive) return;
      battleActive = true;
      loadBattleBackground(gameState.battle?.background);
      enterBattleLayout(gameState);
      fade.style.opacity = 0;
      characterLayer.alpha = 1;
    }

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
    if (app.renderer) app.destroy(true, { children: true });
    throw error;
  }
}

async function createMapGrid(host, mapState, onSelectRoom = () => {}) {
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
    const keyByTile = new Map();
    let hoveredTile = null;
    let selectedTile = null;
    const selectionOutline = new Graphics();
    selectionOutline.visible = false;
    selectionOutline.eventMode = "none";
    const navigationMarks = new Graphics();
    navigationMarks.eventMode = "none";
    let currentKey = null;
    let frontierKeys = new Set();
    let canSelect = false;

    function isSelectable(tile) {
      return canSelect && frontierKeys.has(keyByTile.get(tile));
    }

    function updateTileTint(tile) {
      tile.tint = hoveredTile === tile && isSelectable(tile) ? 0xffe1a3 : tileColors.get(tile);
    }

    function drawNavigation() {
      navigationMarks.clear();
      if (canSelect) {
        for (const key of frontierKeys) {
          const tile = tileByPosition.get(key);
          if (!tile) continue;
          navigationMarks
            .rect(tile.x + 1, tile.y + 1, tile.width - 2, tile.height - 2)
            .stroke({ width: 2, color: 0xffffff, alpha: 0.8 });
        }
      }
      const currentTile = tileByPosition.get(currentKey);
      if (currentTile) {
        const inset = currentTile.width * 0.3;
        navigationMarks
          .rect(
            currentTile.x + inset,
            currentTile.y + inset,
            currentTile.width - inset * 2,
            currentTile.height - inset * 2
          )
          .fill(0xffcf70);
      }
    }

    function refreshNavigation() {
      for (const { tile } of tiles) {
        tile.cursor = isSelectable(tile) ? "pointer" : "default";
        updateTileTint(tile);
      }
      drawNavigation();
    }

    function setNavigation({ current, frontier, canSelect: selectable }) {
      currentKey = current ? `${current.row},${current.column}` : null;
      frontierKeys = new Set((frontier ?? []).map(({ row, column }) => `${row},${column}`));
      canSelect = Boolean(selectable);
      selectedTile = null;
      selectionOutline.visible = false;
      refreshNavigation();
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
        keyByTile.set(tile, `${row},${column}`);
        tile.eventMode = "static";
        tile.cursor = "default";
        tile.on("pointerover", () => {
          hoveredTile = tile;
          updateTileTint(tile);
        });
        tile.on("pointerout", () => {
          if (hoveredTile === tile) hoveredTile = null;
          updateTileTint(tile);
        });
        tile.on("pointertap", () => {
          if (!isSelectable(tile)) return;
          selectTile(tile);
          canSelect = false;
          refreshNavigation();
          onSelectRoom({ row, column });
        });
        grid.addChild(tile);
        tiles.push({ tile, row, column });
      }
    }
    app.stage.addChild(grid);
    app.stage.addChild(navigationMarks);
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
    app.setNavigation = setNavigation;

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
      drawNavigation();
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
