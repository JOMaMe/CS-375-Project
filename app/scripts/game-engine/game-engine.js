const { createDungeon, printDungeon, shuffle } = require("./dungeon");
const { GameState } = require("../game-state");
const { CLASS_NAMES, createCharacter } = require("./entities/classes");
const { createMonster } = require("./entities/monster");
const { createItem, randomLoot } = require("./entities/items");
const RoomState = require("../room-state");

const BATTLE_BACKGROUNDS = ["battle1", "battle2", "battle3"];
const BOSS_BACKGROUNDS = { "Noseferatu Schnoz": "NoseferatuSchnozBg" };
const FINALE_BACKGROUND = "ImposterBoss";
const LOOT_CHANCE = 0.4;
const ROGUE_CRIT_CHANCE = 0.3;

const key = ({ row, column }) => `${row},${column}`;
const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const nameOf = (entity) => entity.label ?? entity.name;
const isOut = (entity) => entity.downed || entity.hp <= 0;

function initializeGame(roomState) {
    roomState.gameState = new GameState();
    generateDungeon(roomState);
    assignCharacters(roomState);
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

function startExploration(roomState) {
    const { public: pub, private: priv } = roomState.gameState;
    pub.phase = "explore";
    pub.map.current = { ...priv.dungeon.startRoom.position };
    pub.turn = {
        order: pub.characters.map((character) => character.playerId),
        index: 0,
        currentId: pub.characters[0]?.playerId ?? null
    };
    regenerateAllCharactersAp(pub, 10);
    roomState.gameState.addLog("The party enters the dungeon. Find the key!");
}

function generateDungeon(roomState) {
    let dungeon = null;
    while (dungeon === null) {
        dungeon = createDungeon();
    }
    printDungeon(dungeon);
    populateDungeon(dungeon);
    const { map } = roomState.gameState.public;
    roomState.gameState.private.dungeon = dungeon;
    map.dimensions = { height: dungeon.grid.length, width: dungeon.grid[0].length };
    map.discovered.push({ ...dungeon.startRoom.position });
    map.frontier.push(...dungeon.startRoom.neighbors.map((neighbor) => ({ ...neighbor.position })));
    map.exits = map.frontier.map((position) => ({ ...position }));
}

function spawnSchnozes(room, count) {
    const monsters = Array.from({ length: count }, (_, i) => {
        const monster = createMonster("Schnoz", `${room.id}-schnoz-${i}`);
        monster.label = count > 1 ? `Schnoz ${i + 1}` : "Schnoz";
        return monster;
    });
    room.addMonsters(monsters);
}

function populateDungeon(dungeon) {
    for (const room of dungeon.partOneRooms) {
        if (room === dungeon.startRoom) continue;
        if (room === dungeon.keyRoom) {
            room.addMonsters([createMonster("Noseferatu Schnoz", `${room.id}-noseferatu`)]);
            continue;
        }
        if (Math.random() < 0.75) spawnSchnozes(room, randomInt(1, 2));
        if (Math.random() < LOOT_CHANCE) room.addRewards([randomLoot()]);
    }
    for (const room of dungeon.partTwoRooms) {
        if (room === dungeon.endRoom) continue;
        if (Math.random() < 0.7) spawnSchnozes(room, randomInt(1, 3));
        if (Math.random() < LOOT_CHANCE) room.addRewards([randomLoot()]);
    }
}

// ---------------------------
// EXPLORATION
// ---------------------------

function currentDungeonRoom(gameState) {
    const { public: pub, private: priv } = gameState;
    return pub.map.current ? priv.dungeon.grid[pub.map.current.row]?.[pub.map.current.column] : null;
}

function revealRoom(gameState, room) {
    const pub = gameState.public;
    const position = { ...room.position };
    pub.map.current = position;

    const discovered = new Set(pub.map.discovered.map(key));
    if (!discovered.has(key(position))) {
        pub.map.discovered.push(position);
        discovered.add(key(position));
    }

    const frontier = pub.map.frontier.filter((p) => !discovered.has(key(p)));
    const frontierKeys = new Set(frontier.map(key));
    for (const neighbor of room.neighbors) {
        if (neighbor.part === 2 && pub.part !== 2) continue;
        const k = key(neighbor.position);
        if (!discovered.has(k) && !frontierKeys.has(k)) {
            frontier.push({ ...neighbor.position });
            frontierKeys.add(k);
        }
    }
    pub.map.frontier = frontier;
    pub.map.exits = frontier.map((p) => ({ ...p }));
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

    const frontierKeys = new Set(pub.map.frontier.map(key));
    if (!frontierKeys.has(key(target))) {
        return { ok: false, error: "That room is not in the party's frontier" };
    }

    const nextRoom = priv.dungeon.grid[target.row]?.[target.column];
    if (!nextRoom) {
        return { ok: false, error: "Invalid room position" };
    }

    revealRoom(gameState, nextRoom);
    advanceTurn(pub);

    if (nextRoom === priv.dungeon.endRoom) {
        startFinale(roomState);
    } else if (nextRoom.monsters.length > 0) {
        startBattle(gameState, nextRoom, playerId);
    } else {
        regenerateAllCharactersAp(pub, 10);
        gameState.addLog("The party enters an empty room.");
        grantRewards(gameState, nextRoom, playerId);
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

function regenerateAllCharactersAp(pub, amount) {
    for (const character of pub.characters) {
        character.regenerateAp(amount);
    }
}

function restoreNavigator(pub) {
    const navigatorId = pub.turn.order[pub.turn.index];
    const navigator = pub.characters.find((character) => character.playerId === navigatorId);
    pub.turn.currentId = navigatorId;
    if (!navigator || navigator.downed) advanceTurn(pub);
    regenerateAllCharactersAp(pub, 10);
}

function grantRewards(gameState, room, playerId) {
    if (!room || room.rewards.length === 0) return;
    const pub = gameState.public;
    const finder = pub.characters.find((character) => character.playerId === playerId && !character.downed)
        ?? pub.characters.find((character) => !character.downed);
    if (!finder) return;
    for (const name of room.rewards) {
        finder.itemsList.push(createItem(name));
        gameState.addLog(`${finder.label} found a ${name}!`);
    }
    room.rewards = [];
}

// ---------------------------
// BATTLE
// ---------------------------

function isBattlePhase(pub) {
    return pub.phase === "battle" || pub.phase === "finale";
}

function findCombatant(pub, ref) {
    if (ref?.type === "character") return pub.characters.find((character) => character.playerId === ref.id);
    if (ref?.type === "enemy") return pub.enemies.find((enemy) => enemy.id === ref.id);
    return undefined;
}

function sideOf(pub, ref) {
    if (ref.type === "enemy") return "foe";
    if (pub.phase === "finale" && ref.id === pub.imposterId) return "foe";
    return "party";
}

function combatantsOnSide(pub, side) {
    const refs = [
        ...pub.characters.map((character) => ({ type: "character", id: character.playerId })),
        ...pub.enemies.map((enemy) => ({ type: "enemy", id: enemy.id }))
    ];
    return refs
        .filter((ref) => sideOf(pub, ref) === side)
        .map((ref) => ({ ref, entity: findCombatant(pub, ref) }));
}

function buildBattleOrder(pub) {
    const entries = [
        ...pub.characters.map((character) => ({
            type: "character", id: character.playerId, name: character.label, roll: character.rollInitiative()
        })),
        ...pub.enemies.map((enemy) => ({
            type: "enemy", id: enemy.id, name: nameOf(enemy), roll: enemy.rollInitiative()
        }))
    ];
    entries.sort((a, b) => b.roll - a.roll);
    pub.battle.order = entries;
    pub.battle.index = -1;
    advanceBattleTurn(pub);
}

function advanceBattleTurn(pub) {
    const { order } = pub.battle;
    for (let step = 1; step <= order.length; step++) {
        const index = (pub.battle.index + step) % order.length;
        const entity = findCombatant(pub, order[index]);
        if (entity && !isOut(entity)) {
            pub.battle.index = index;
            pub.battle.current = { type: order[index].type, id: order[index].id };
            pub.turn.currentId = order[index].id;
            entity.defending = false;
            if (order[index].type === "character") entity.regenerateAp(2);
            return;
        }
    }
    pub.battle.current = null;
    pub.turn.currentId = null;
}

function startBattle(gameState, room, enteredBy) {
    const pub = gameState.public;
    const bossMonster = room.monsters.find((monster) => monster.boss);
    pub.phase = "battle";
    pub.enemies = [...room.monsters];
    pub.battle = {
        roomId: room.id,
        boss: Boolean(bossMonster),
        finale: false,
        enteredBy,
        pendingVictory: false,
        background: bossMonster
            ? BOSS_BACKGROUNDS[bossMonster.name]
            : BATTLE_BACKGROUNDS[Math.floor(Math.random() * BATTLE_BACKGROUNDS.length)],
        order: [],
        index: -1,
        current: null
    };
    const names = room.monsters.map(nameOf).join(", ");
    gameState.addLog(`${names} ${room.monsters.length > 1 ? "attack" : "attacks"}!`);
    buildBattleOrder(pub);
}

function isEnemyTurn(roomState) {
    const pub = roomState.gameState?.public;
    return Boolean(pub && pub.phase === "battle" && pub.battle?.current?.type === "enemy");
}

function validateTarget(pub, actorSide, effect, ref, entity) {
    const side = sideOf(pub, ref);
    if (effect === "damage") {
        if (side === actorSide) return "Attack an opponent, not an ally";
        if (isOut(entity)) return "That target is already down";
    } else if (effect === "heal" || effect === "buff") {
        if (side !== actorSide) return "That can only target an ally";
        if (isOut(entity)) return "That ally is downed; revive them first";
    } else if (effect === "heal-revive") {
        if (side !== actorSide) return "That can only target an ally";
    } else if (effect === "revive") {
        if (side !== actorSide) return "That can only target an ally";
        if (!isOut(entity)) return "That ally is not downed";
    }
    return null;
}

function resolveAction(roomState, playerInput) {
    const gameState = roomState.gameState;
    const pub = gameState.public;
    if (!isBattlePhase(pub)) {
        return { ok: false, error: "Actions can only be used during battle" };
    }

    const { action } = playerInput;
    if (!Array.isArray(playerInput.targets)) {
        return { ok: false, error: "Invalid action targets" };
    }

    const actorRef = { type: "character", id: playerInput.playerId };
    const actor = findCombatant(pub, actorRef);
    if (!actor || isOut(actor)) {
        return { ok: false, error: "You are downed and cannot act" };
    }
    const apCost = action.apCost;
    if (actor.ap < apCost) {
        return { ok: false, error: `Not enough AP: ${action.name} costs ${apCost}` };
    }
    const actorSide = sideOf(pub, actorRef);

    const targetRefs = playerInput.targets.map(({ type, id }) => ({ type, id }));
    const targets = targetRefs.map((ref) => findCombatant(pub, ref));
    if (targets.some((target) => !target)) {
        return { ok: false, error: "That target is not in this battle" };
    }
    for (let i = 0; i < targets.length; i++) {
        const problem = validateTarget(pub, actorSide, action.effect, targetRefs[i], targets[i]);
        if (problem) return { ok: false, error: problem };
    }

    const power = actor.attack + actor.tempAttack;
    const results = [];
    const summary = [];
    const record = (ref, entity, kind, amount, note = "") => {
        results.push({ ...ref, kind, amount });
        const sign = kind === "damage" ? "-" : "+";
        summary.push(`${nameOf(entity)} ${amount > 0 || kind !== "revive" ? `${sign}${amount}` : "revived"}${note}`);
    };

    if (action.effect === "damage") {
        const base = action === actor.basicAction ? action.value + power : action.value + Math.floor(power / 2);
        targetRefs.forEach((ref, i) => {
            const crit = actor.className === "Rogue" && Math.random() < ROGUE_CRIT_CHANCE;
            const blocked = targets[i].defending;
            const dealt = targets[i].takeDamage(crit ? base * 2 : base);
            record(ref, targets[i], "damage", dealt, `${crit ? " (critical!)" : ""}${blocked ? " (blocked)" : ""}`);
        });
    } else if (action.effect === "heal") {
        targetRefs.forEach((ref, i) => record(ref, targets[i], "heal", targets[i].heal(action.value)));
    } else if (action.effect === "heal-revive") {
        targetRefs.forEach((ref, i) => {
            if (isOut(targets[i])) {
                record(ref, targets[i], "revive", targets[i].revive(action.value), " (revived)");
            } else {
                record(ref, targets[i], "heal", targets[i].heal(action.value));
            }
        });
    } else if (action.effect === "revive") {
        targetRefs.forEach((ref, i) => {
            record(ref, targets[i], "revive", targets[i].revive(targets[i].maxHp * action.value / 100), " (revived)");
        });
    } else if (action.effect === "buff") {
        targetRefs.forEach((ref, i) => {
            targets[i].tempAttack += action.value;
            record(ref, targets[i], "buff", action.value, " attack");
        });
    } else if (action.effect === "attack-up") {
        actor.attack += action.value;
        record(actorRef, actor, "buff", action.value, " attack (permanent)");
    } else if (action.effect === "defend") {
        actor.defending = true;
        results.push({ ...actorRef, kind: "defend", amount: 0 });
        summary.push(`${actor.label} braces for impact`);
    } else if (action.effect === "heal-all-damage") {
        for (const { ref, entity } of combatantsOnSide(pub, actorSide)) {
            if (!isOut(entity)) record(ref, entity, "heal", entity.heal(action.value));
        }
        const foeSide = actorSide === "party" ? "foe" : "party";
        for (const { ref, entity } of combatantsOnSide(pub, foeSide)) {
            if (!isOut(entity)) record(ref, entity, "damage", entity.takeDamage(action.value + Math.floor(power / 2)));
        }
    } else {
        return { ok: false, error: `Unknown action effect: ${action.effect}` };
    }

    actor.spendAp(apCost);
    if (action.item) {
        actor.itemsList = actor.itemsList.filter((item) => item.id !== action.id);
    }

    gameState.addLog(`${actor.label} uses ${action.name}: ${summary.join(", ") || "no effect"}.`);
    gameState.setEvent({ actor: actorRef, action: action.name, results });

    if (!checkBattleEnd(roomState)) {
        advanceBattleTurn(pub);
    }
    return { ok: true };
}

function runEnemyTurn(roomState) {
    const gameState = roomState.gameState;
    const pub = gameState.public;
    if (!isEnemyTurn(roomState)) return { ok: false, error: "It is not an enemy's turn" };

    const monsterRef = pub.battle.current;
    const monster = findCombatant(pub, monsterRef);
    if (!monster || isOut(monster)) {
        advanceBattleTurn(pub);
        return { ok: true };
    }

    const candidates = combatantsOnSide(pub, "party").filter(({ entity }) => !isOut(entity));
    if (candidates.length === 0) {
        checkBattleEnd(roomState);
        return { ok: true };
    }

    const { ref, entity: target } = candidates[Math.floor(Math.random() * candidates.length)];
    const blocked = target.defending;
    const dealt = target.takeDamage(monster.attack + randomInt(0, 3));
    let message = `${nameOf(monster)} hits ${target.label} for ${dealt}${blocked ? " (blocked)" : ""}.`;
    if (target.downed) message += ` ${target.label} is down!`;
    gameState.addLog(message);
    gameState.setEvent({ actor: monsterRef, action: "Attack", results: [{ ...ref, kind: "damage", amount: dealt }] });

    if (!checkBattleEnd(roomState)) {
        advanceBattleTurn(pub);
    }
    return { ok: true };
}

function checkBattleEnd(roomState) {
    const gameState = roomState.gameState;
    const pub = gameState.public;
    if (pub.phase === "finale") {
        const imposter = pub.characters.find((character) => character.playerId === pub.imposterId);
        if (!imposter || isOut(imposter)) {
            endGame(roomState, "party", `The imposter ${imposter?.label ?? ""} has been defeated. The party wins!`);
            return true;
        }
        if (combatantsOnSide(pub, "party").every(({ entity }) => isOut(entity))) {
            endGame(roomState, "imposter", `The imposter ${imposter.label} has destroyed the party. The imposter wins!`);
            return true;
        }
        return false;
    }

    if (pub.characters.every(isOut)) {
        endGame(roomState, "none", "The whole party has fallen. Everyone loses.");
        return true;
    }
    if (pub.enemies.length > 0 && pub.enemies.every(isOut)) {
        prepareVictory(roomState);
        pub.battle.pendingVictory = true;
        pub.battle.current = null;
        pub.turn.currentId = null;
        return true;
    }
    return false;
}

function prepareVictory(roomState) {
    const gameState = roomState.gameState;
    const { public: pub } = gameState;
    const room = currentDungeonRoom(gameState);
    const enteredBy = pub.battle.enteredBy;
    const xp = room?.monsters.reduce((total, monster) => total + monster.xp, 0) ?? 0;

    if (room) {
        room.monsters = [];
        gameState.addLog(`Each standing hero earns ${xp} XP.`);
        for (const character of pub.characters) {
            if (character.downed) continue;
            if (character.addXp(xp) > 0) {
                gameState.addLog(`${character.label} reached level ${character.level}!`);
            }
        }
        grantRewards(gameState, room, enteredBy);
    }
}

function completeVictory(roomState) {
    const pub = roomState.gameState.public;
    if (pub.phase !== "battle" || !pub.battle?.pendingVictory) {
        return { ok: false, error: "There is no pending victory" };
    }
    return endBattle(roomState, "victory");
}

function endBattle(roomState, outcome) {
    const gameState = roomState.gameState;
    const { public: pub, private: priv } = gameState;
    if (pub.phase !== "battle") {
        return { ok: false, error: "There is no battle to end" };
    }

    const room = currentDungeonRoom(gameState);
    if (outcome !== "victory") {
        gameState.addLog("The battle ends.");
    }

    for (const character of pub.characters) {
        character.tempAttack = 0;
        character.defending = false;
    }
    pub.phase = "explore";
    pub.enemies = [];
    pub.battle = null;
    restoreNavigator(pub);

    if (outcome === "victory" && room === priv.dungeon.keyRoom && pub.part !== 2) {
        unlockPartTwo(roomState);
    }
    return { ok: true };
}

// ---------------------------
// PART TWO, IMPOSTER, FINALE
// ---------------------------

function unlockPartTwo(roomState) {
    const gameState = roomState.gameState;
    const { public: pub, private: priv } = gameState;
    pub.part = 2;
    revealRoom(gameState, priv.dungeon.keyRoom);
    gameState.addLog("The key is found... but one of you has been turned. Reach the exit!");

    if (pub.characters.length >= 2) {
        const pick = pub.characters[Math.floor(Math.random() * pub.characters.length)];
        priv.imposterId = pick.playerId;
    }
}

function startFinale(roomState) {
    const gameState = roomState.gameState;
    const { public: pub, private: priv } = gameState;
    const imposter = pub.characters.find((character) => character.playerId === priv.imposterId);
    if (!imposter) {
        endGame(roomState, "party", "The party escapes the dungeon together!");
        return;
    }

    for (const character of pub.characters) {
        character.downed = false;
        character.hp = character.maxHp;
        character.defending = false;
        character.tempAttack = 0;
    }
    const opponents = pub.characters.length - 1;
    imposter.maxHp = Math.round(imposter.maxHp * (0.4 + 0.6 * opponents + 0.15 * imposter.level));
    imposter.hp = imposter.maxHp;
    imposter.attack += imposter.level;

    pub.imposterId = imposter.playerId;
    pub.phase = "finale";
    pub.enemies = [];
    pub.battle = {
        roomId: priv.dungeon.endRoom.id,
        boss: true,
        finale: true,
        enteredBy: null,
        background: FINALE_BACKGROUND,
        order: [],
        index: -1,
        current: null
    };
    gameState.addLog(`The exit is sealed! ${imposter.label} reveals themself as the IMPOSTER!`);
    gameState.addLog("Everyone rises for the final battle.");
    buildBattleOrder(pub);
}

function endGame(roomState, winner, text) {
    const gameState = roomState.gameState;
    const { public: pub, private: priv } = gameState;
    pub.phase = "gameover";
    pub.outcome = { winner, text };
    pub.imposterId = priv.imposterId;
    pub.enemies = [];
    pub.turn.currentId = null;
    gameState.addLog(text);
}

function getPrivateView(roomState, playerId) {
    const gameState = roomState.gameState;
    if (!gameState?.private || gameState.private.imposterId !== playerId || !playerId) return null;
    const { dungeon } = gameState.private;
    const rooms = [];
    for (const row of dungeon.grid) {
        for (const room of row) {
            if (!room) continue;
            rooms.push({
                position: { ...room.position },
                part: room.part,
                content: room.monsters.length > 0
                    ? "E"
                    : room.rewards.length > 0
                        ? "L"
                        : "",
                neighbors: room.neighbors.map((neighbor) => ({ ...neighbor.position }))
            });
        }
    }
    return {
        role: "imposter",
        fullMap: {
            rooms,
            keyRoom: { ...dungeon.keyRoom.position },
            endRoom: { ...dungeon.endRoom.position }
        }
    };
}

// ---------------------------
// DEBUG HELPERS
// ---------------------------

function debugEndBattle(roomState) {
    const pub = roomState.gameState.public;
    if (pub.phase === "finale") {
        const imposter = pub.characters.find((character) => character.playerId === pub.imposterId);
        if (imposter) imposter.takeDamage(imposter.hp);
        checkBattleEnd(roomState);
        return { ok: true };
    }
    for (const enemy of pub.enemies) {
        enemy.takeDamage(enemy.hp);
    }
    checkBattleEnd(roomState);
    return { ok: true };
}

function debugSkipToKey(roomState) {
    const gameState = roomState.gameState;
    const { public: pub, private: priv } = gameState;
    if (pub.phase !== "explore" || pub.part !== 1) {
        return { ok: false, error: "You can only skip to the key while exploring part one" };
    }
    const { keyRoom } = priv.dungeon;
    revealRoom(gameState, keyRoom);
    gameState.addLog("(debug) The party is teleported to the key room.");
    startBattle(gameState, keyRoom, pub.turn.currentId);
    return { ok: true };
}

function debugSkipToFinale(roomState) {
    const gameState = roomState.gameState;
    const { public: pub, private: priv } = gameState;
    if (pub.phase !== "explore") {
        return { ok: false, error: "You can only skip to the finale while exploring" };
    }
    if (pub.part !== 2) {
        priv.dungeon.keyRoom.monsters = [];
        unlockPartTwo(roomState);
    }
    revealRoom(gameState, priv.dungeon.endRoom);
    gameState.addLog("(debug) The party is teleported to the exit.");
    startFinale(roomState);
    return { ok: true };
}

if (require.main === module) {
    const room = new RoomState();
    room.players.set(1, { id: "player-a" });
    room.players.set(3, { id: "player-b" });
    initializeGame(room);
    console.log(JSON.stringify(room.gameState.public, null, 2));
    const { dungeon } = room.gameState.private;
    console.log("part one rooms:", dungeon.partOneRooms.length, "part two rooms:", dungeon.partTwoRooms.length);
}

module.exports = {
    initializeGame,
    resolveAction,
    runEnemyTurn,
    isEnemyTurn,
    moveParty,
    endBattle,
    completeVictory,
    getPrivateView,
    debugEndBattle,
    debugSkipToKey,
    debugSkipToFinale
};
