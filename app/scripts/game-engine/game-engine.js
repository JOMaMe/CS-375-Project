const { createDungeon, printDungeon, shuffle } = require("./dungeon");
const { GameState } = require("../game-state");
const { CLASS_NAMES, createCharacter } = require("./entities/classes");
const RoomState = require("../room-state");

function initializeGame(roomState) {
    roomState.gameState = new GameState();
    generateDungeon(roomState);
    assignCharacters(roomState);
    chooseImposter(roomState);
    startExploration(roomState);
}

// Shuffle the four classes and hand them out in slot order (slots can have gaps).
function assignCharacters(roomState) {
    const classNames = [...CLASS_NAMES];
    shuffle(classNames);

    const seats = [...roomState.players.entries()].sort(([a], [b]) => a - b);
    seats.forEach(([slot, player], i) => {
        roomState.gameState.addCharacter(createCharacter(classNames[i], player.id, slot));
    });
}

// The imposter id lives ONLY in private state; it must never reach clients.
function chooseImposter(roomState) {
    const characters = roomState.gameState.public.characters;
    const pick = characters[Math.floor(Math.random() * characters.length)];
    roomState.gameState.private.imposterId = pick.playerId;
}

function startExploration(roomState) {
    const { public: pub, private: priv } = roomState.gameState;
    pub.phase = "explore";
    // Copy the position: sharing the dungeon's object would let a later mutation change both.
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
    roomState.gameState.private.dungeon = dungeon;
    roomState.gameState.public.map.dimensions = { height: dungeon.grid.length, width: dungeon.grid[0].length };
    roomState.gameState.public.map.discovered.push(dungeon.startRoom.position);
    roomState.gameState.public.map.frontier.push(...dungeon.startRoom.neighbors.map(neighbor => neighbor.position));
}

// Self-test: node app/scripts/game-engine/game-engine.js
if (require.main === module) {
    const room = new RoomState();
    room.players.set(1, { id: "player-a" });
    room.players.set(3, { id: "player-b" }); // gap on purpose
    initializeGame(room);
    console.log(JSON.stringify(room.gameState.public, null, 2));
    console.log("imposter (private):", room.gameState.private.imposterId);
}

module.exports = { initializeGame };
