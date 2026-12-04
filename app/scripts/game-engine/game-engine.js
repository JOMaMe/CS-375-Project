const { createDungeon, printDungeon, shuffle } = require("./dungeon");
const { GameState } = require("../game-state");
const { CLASS_NAMES, createCharacter } = require("./entities/classes");
const { createMonster } = require("./entities/monster");
const RoomState = require("../room-state");

const BATTLE_BACKGROUNDS = ["Battle1", "Battle2", "Battle3"];
const BOSS_BACKGROUNDS = { "Noseferatu Schnoz": "NoseferatuSchnozBg" };

function initializeGame(roomState) {
    roomState.gameState = new GameState();
    generateDungeon(roomState);
    assignCharacters(roomState);
    chooseImposter(roomState);
    startExploration(roomState);
}

function assignCharacters(roomState) {
    const classNames = [...CLASS_NAMES];
    shuffle(classNames);

    const seats = [...roomState.players.entries()].sort(([a], [b]) => a - b);
    seats.forEach(([slot, player], i) => {
        roomState.gameState.addCharacter(createCharacter(classNames[i], player.id, slot));
    });
}

function chooseImposter(roomState) {
    const characters = roomState.gameState.public.characters;
    const pick = characters[Math.floor(Math.random() * characters.length)];
    roomState.gameState.private.imposterId = pick.playerId;
}

function startExploration(roomState) {
    const { public: pub, private: priv } = roomState.gameState;
    pub.phase = "explore";
    pub.map.current = { ...priv.dungeon.startRoom.position };
    pub.turn = {
        order: pub.characters.map((character) => character.playerId),
        index: 0,
        currentId: pub.characters[0]?.playerId ?? null
    };
    roomState.gameState.addLog("The party enters the dungeon.");
}

function generateDungeon(roomState) {
    let dungeon = null;
    while (dungeon === null) {
        dungeon = createDungeon();
    }
    printDungeon(dungeon);
    populateMonsters(dungeon);
    roomState.gameState.private.dungeon = dungeon;
    roomState.gameState.public.map.dimensions = { height: dungeon.grid.length, width: dungeon.grid[0].length };
    roomState.gameState.public.map.discovered.push(dungeon.startRoom.position);
    roomState.gameState.public.map.frontier.push(...dungeon.startRoom.neighbors.map(neighbor => neighbor.position));
    roomState.gameState.public.map.exits = roomState.gameState.public.map.frontier.map(position => ({ ...position }));
}

function populateMonsters(dungeon) {
    for (const room of dungeon.partOneRooms) {
        if (room === dungeon.startRoom) continue;
        if (room === dungeon.keyRoom) {
            room.addMonsters([createMonster("Noseferatu Schnoz", `${room.id}-noseferatu`)]);
        } else {
            room.addMonsters([createMonster("Schnoz", `${room.id}-schnoz-0`)]);
        }
    }
}

function resolveAction(roomState, playerInput) {
    const gameState = roomState.gameState;
    const { public: pub, private: priv } = gameState;
    const position = pub.map.current;
    const currentRoom = position
        ? priv.dungeon.grid[position.row]?.[position.column]
        : null;
    if (!currentRoom) {
        return { ok: false, error: "There is no current dungeon room" };
    }

    const action = playerInput.action;
    if (!Array.isArray(playerInput.targets)) {
        return { ok: false, error: "Invalid action targets" };
    }

    const targets = playerInput.targets.map(({ type, id }) => {
        if (type === "enemy") {
            return currentRoom.monsters.find((monster) => monster.id === id);
        }
        if (type === "character") {
            return pub.characters.find((character) => character.playerId === id);
        }
        return undefined;
    });
    if (targets.some((target) => !target)) {
        return { ok: false, error: "Action target is not in the current room" };
    }

    const actor = pub.characters.find((character) => character.playerId === playerInput.playerId);
    const damage = action.values?.[0] ?? (action.name === "Attack" ? actor?.attack : undefined);
    if (targets.length > 0 && (!Number.isFinite(damage) || damage < 0)) {
        return { ok: false, error: "Action does not have a valid damage value" };
    }

    for (const target of targets) {
        target.changeHealth(-damage);
        if ("downed" in target && target.hp <= 0) {
            target.downed = true;
        }
    }

    if (
        currentRoom.monsters.length > 0 &&
        currentRoom.monsters.every((monster) => monster.hp <= 0)
    ) {
        return endBattle(roomState, "victory");
    } else if (
        currentRoom.characters.every((character) => character.hp <= 0)
    ) {
        return endBattle(roomState, "defeat");
    }

    return { ok: true };
}

function moveParty(roomState, playerId, target) {
    const gameState = roomState.gameState;
    const { public: pub, private: priv } = gameState;

    if (pub.phase !== "explore") {
        return { ok: false, error: "The party can only move while exploring" };
    }
    if (pub.turn.currentId !== playerId) {
        return { ok: false, error: "It is not your turn to choose a room" };
    }
    if (!Number.isInteger(target?.row) || !Number.isInteger(target?.column)) {
        return { ok: false, error: "Invalid room position" };
    }

    const key = ({ row, column }) => `${row},${column}`;
    const { grid } = priv.dungeon;
    const targetKey = key({ row: target.row, column: target.column });
    const frontierKeys = new Set(pub.map.frontier.map(key));
    if (!frontierKeys.has(targetKey)) {
        return { ok: false, error: "That room is not in the party's frontier" };
    }

    const currentRoom = grid[pub.map.current.row]?.[pub.map.current.column];
    const nextRoom = grid[target.row]?.[target.column];
    if (!currentRoom || !nextRoom) {
        return { ok: false, error: "Invalid room position" };
    }

    const position = { ...nextRoom.position };
    pub.map.current = position;

    const discovered = new Set(pub.map.discovered.map(key));
    if (!discovered.has(key(position))) {
        pub.map.discovered.push(position);
        discovered.add(key(position));
    }

    const frontier = pub.map.frontier.filter((p) => !discovered.has(key(p)));
    const nextFrontierKeys = new Set(frontier.map(key));
    for (const neighbor of nextRoom.neighbors) {
        const k = key(neighbor.position);
        if (!discovered.has(k) && !nextFrontierKeys.has(k)) {
            frontier.push({ ...neighbor.position });
            nextFrontierKeys.add(k);
        }
    }
    pub.map.frontier = frontier;
    pub.map.exits = pub.map.frontier.map(position => ({ ...position }));

    advanceTurn(pub);

    if (nextRoom.monsters.length > 0) {
        startBattle(gameState, nextRoom);
    } else {
        gameState.addLog("The party enters an empty room.");
    }

    return { ok: true };
}

function advanceTurn(pub) {
    const { order } = pub.turn;
    if (order.length === 0) return;
    const byId = new Map(pub.characters.map((character) => [character.playerId, character]));
    for (let step = 1; step <= order.length; step++) {
        const index = (pub.turn.index + step) % order.length;
        if (!byId.get(order[index])?.downed) {
            pub.turn.index = index;
            pub.turn.currentId = order[index];
            return;
        }
    }
}

function startBattle(gameState, room) {
    const pub = gameState.public;
    const bossMonster = room.monsters.find((monster) => monster.boss);
    pub.phase = "battle";
    pub.enemies = [...room.monsters];
    pub.battle = {
        roomId: room.id,
        boss: Boolean(bossMonster),
        background: bossMonster
            ? BOSS_BACKGROUNDS[bossMonster.name]
            : BATTLE_BACKGROUNDS[Math.floor(Math.random() * BATTLE_BACKGROUNDS.length)]
    };
    const names = room.monsters.map((monster) => monster.name).join(", ");
    gameState.addLog(`${names} ${room.monsters.length > 1 ? "attack" : "attacks"}!`);
}

function endBattle(roomState, outcome) {
    const gameState = roomState.gameState;
    const { public: pub, private: priv } = gameState;
    if (pub.phase !== "battle") {
        return { ok: false, error: "There is no battle to end" };
    }

    const room = priv.dungeon.grid[pub.map.current.row]?.[pub.map.current.column];
    if (outcome === "victory" && room) {
        room.monsters = [];
    }

    pub.phase = "explore";
    pub.enemies = [];
    pub.battle = null;
    gameState.addLog(outcome === "victory" ? "The party wins the battle." : "The battle ends.");
    return { ok: true };
}

if (require.main === module) {
    const room = new RoomState();
    room.players.set(1, { id: "player-a" });
    room.players.set(3, { id: "player-b" });
    initializeGame(room);
    console.log(JSON.stringify(room.gameState.public, null, 2));
    console.log("imposter (private):", room.gameState.private.imposterId);
}

module.exports = { initializeGame, resolveAction, moveParty, endBattle };
