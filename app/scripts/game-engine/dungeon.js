const dungeonWidth = 5;
const dungeonHeight = 10;

class DungeonRoom {
    constructor(roomId, coords, parent) {
        this.id = roomId;
        this.position = coords;
        this.neighbors = (parent == null) ? [] : [parent];
        this.monsters = [];
        this.rewards = [];
        this.part = 1;
    }

    addAdjacentRoom(room) {
        this.neighbors.push(room);
    }

    addMonsters(newMonsters) {
        this.monsters.push(...newMonsters);
    }

    addRewards(items) {
        this.rewards.push(...items);
    }

}

function createDungeon() {
    let grid = Array.from({ length: dungeonHeight }, () => Array(dungeonWidth).fill(null));
    let partOneRooms = [];
    let partTwoRooms = [];

    const bottomRow = dungeonHeight - 1;
    let startColumn = Math.floor(dungeonWidth/2) //Math.floor(Math.random() * dungeonWidth);
    grid[bottomRow][startColumn] = new DungeonRoom("start", { row: bottomRow, column: startColumn }, null);
    const startRoom = grid[bottomRow][startColumn];

    const topRow = 0;
    const endColumn = Math.floor(Math.random() * dungeonWidth);
    grid[topRow][endColumn] = new DungeonRoom("end", { row: topRow, column: endColumn }, null);
    const endRoom = grid[topRow][endColumn];

    const middleRow = Math.floor(dungeonHeight / 2);
    const keyColumn = Math.floor(Math.random() * dungeonWidth);
    grid[middleRow][keyColumn] = new DungeonRoom("key", { row: middleRow, column: keyColumn }, null);
    const keyRoom = grid[middleRow][keyColumn];
    endRoom.part = 2;
    const partOneBounds = { minRow: middleRow, maxRow: dungeonHeight - 1 };
    const partTwoBounds = { minRow: 0, maxRow: middleRow - 1 };


    const reservedPositions = new Set([positionKey(endRoom.position)]);
    const minColumn = Math.min(startRoom.position.column, keyRoom.position.column);
    const maxColumn = Math.max(startRoom.position.column, keyRoom.position.column);
    const waypoints = [];

    for (let row = keyRoom.position.row; row < grid.length; row++) {
        for (let column = 0; column < grid[row].length; column++) {
            const outsideDirectRoute = column < minColumn || column > maxColumn;
            if (outsideDirectRoute && grid[row][column] === null) {
                waypoints.push({ row, column });
            }
        }
    }
    shuffle(waypoints);

    let paths = null;
    for (const firstWaypoint of waypoints) {
        const firstPath = findPathThroughWaypoint(
            grid,
            startRoom.position,
            keyRoom.position,
            firstWaypoint,
            reservedPositions,
            partOneBounds
        );
        if (firstPath === null) {
            continue;
        }

        const blockedPositions = new Set([
            ...reservedPositions,
            ...firstPath.slice(1, -1).map(positionKey),
        ]);
        for (const secondWaypoint of waypoints) {
            if (positionKey(secondWaypoint) === positionKey(firstWaypoint)) {
                continue;
            }

            const secondPath = findPathThroughWaypoint(
                grid,
                startRoom.position,
                keyRoom.position,
                secondWaypoint,
                blockedPositions,
                partOneBounds
            );
            if (secondPath !== null) {
                paths = [firstPath, secondPath];
                break;
            }
        }
        if (paths !== null) {
            break;
        }
    }

    if (paths === null) {
        return null;
    }

    let nextRoomId = 0;
    const partOneRoomSet = new Set();
    for (const path of paths) {
        const pathRooms = path.map(position => {
            let room = grid[position.row][position.column];
            if (room === null) {
                room = new DungeonRoom(`part-one-${nextRoomId++}`, position, null);
                grid[position.row][position.column] = room;
            }

            if (!partOneRoomSet.has(room)) {
                partOneRoomSet.add(room);
                partOneRooms.push(room);
            }

            return room;
        });

        for (let index = 1; index < pathRooms.length; index++) {
            connectRooms(pathRooms[index - 1], pathRooms[index]);
        }
    }

    const partTwoPath = findPartTwoPath(grid, keyRoom.position, endRoom.position, partTwoBounds);
    if (partTwoPath === null) {
        return null;
    }

    const partTwoPathRooms = partTwoPath.map(position => {
        let room = grid[position.row][position.column];
        if (room === null) {
            room = new DungeonRoom(`part-two-${nextRoomId++}`, position, null);
            room.part = 2;
            grid[position.row][position.column] = room;
            partTwoRooms.push(room);
        }
        return room;
    });
    for (let index = 1; index < partTwoPathRooms.length; index++) {
        connectRooms(partTwoPathRooms[index - 1], partTwoPathRooms[index]);
    }

    addDeadEndComponents(grid, partOneRooms, partOneBounds, 1, () => `part-one-${nextRoomId++}`);
    addDeadEndComponents(grid, partTwoRooms, partTwoBounds, 2, () => `part-two-${nextRoomId++}`);
    partTwoRooms.push(endRoom);

    return { grid, partOneRooms, partTwoRooms, startRoom, keyRoom, endRoom };
}

function findPartTwoPath(grid, startPosition, endPosition, bounds) {
    const blockedPositions = new Set();
    for (const row of grid) {
        for (const room of row) {
            if (room !== null && positionKey(room.position) !== positionKey(endPosition)) {
                blockedPositions.add(positionKey(room.position));
            }
        }
    }

    const waypoints = [];
    for (let row = bounds.minRow + 1; row <= bounds.maxRow; row++) {
        for (let column = 0; column < grid[row].length; column++) {
            if (grid[row][column] === null && column !== endPosition.column) {
                waypoints.push({ row, column });
            }
        }
    }
    shuffle(waypoints);

    for (const waypoint of waypoints) {
        const path = findPathThroughWaypoint(grid, startPosition, endPosition, waypoint, blockedPositions, bounds);
        if (path !== null) {
            return path;
        }
    }
    return findPath(grid, startPosition, endPosition, blockedPositions, bounds);
}

function addDeadEndComponents(grid, rooms, bounds, part, createRoomId) {
    for (const room of [...rooms]) {
        addDeadEndChain(grid, room, rooms, bounds, part, createRoomId);
    }
}

function addDeadEndChain(grid, room, rooms, bounds, part, createRoomId) {
    let currentRoom = room;

    while (true) {
        const emptyNeighbors = getGridNeighbors(grid, currentRoom.position)
            .filter(position =>
                position.row >= bounds.minRow &&
                position.row <= bounds.maxRow &&
                grid[position.row][position.column] === null
            );

        if (emptyNeighbors.length === 0 || Math.random() < 0.5) {
            return;
        }

        shuffle(emptyNeighbors);
        const position = emptyNeighbors[0];
        const deadEndRoom = new DungeonRoom(createRoomId(), position, null);
        deadEndRoom.part = part;
        grid[position.row][position.column] = deadEndRoom;
        connectRooms(currentRoom, deadEndRoom);
        rooms.push(deadEndRoom);
        currentRoom = deadEndRoom;
    }
}

function getGridNeighbors(grid, position) {
    const neighbors = [
        { row: position.row - 1, column: position.column },
        { row: position.row + 1, column: position.column },
        { row: position.row, column: position.column - 1 },
        { row: position.row, column: position.column + 1 }
    ];

    return neighbors.filter(({ row, column }) =>
        row >= 0 &&
        row < grid.length &&
        column >= 0 &&
        column < grid[row].length
    );
}

function getNeighbors(position, map, bounds) {
    const { row, column } = position;
    const adjacentPositions = [
        { row: row - 1, column },
        { row: row + 1, column },
        { row, column: column - 1 },
        { row, column: column + 1 },
    ];

    return adjacentPositions
        .filter(position =>
            position.row >= bounds.minRow &&
            position.row <= bounds.maxRow &&
            position.row < map.length &&
            position.column >= 0 &&
            position.column < map[position.row].length
        );
}

function findPath(map, startPosition, endPosition, blockedPositions, bounds) {
    const endKey = positionKey(endPosition);
    const queue = [startPosition];
    const previousPositions = new Map([[positionKey(startPosition), null]]);

    for (let index = 0; index < queue.length; index++) {
        const position = queue[index];
        if (positionKey(position) === endKey) {
            break;
        }

        const neighbors = getNeighbors(position, map, bounds);
        shuffle(neighbors);
        for (const neighbor of neighbors) {
            const neighborKey = positionKey(neighbor);
            if (previousPositions.has(neighborKey) || blockedPositions.has(neighborKey)) {
                continue;
            }

            previousPositions.set(neighborKey, position);
            queue.push(neighbor);
        }
    }

    if (!previousPositions.has(endKey)) {
        return null;
    }

    const path = [];
    for (let position = endPosition; position !== null; position = previousPositions.get(positionKey(position))) {
        path.unshift(position);
    }
    return path;
}

function findPathThroughWaypoint(map, startPosition, endPosition, waypoint, blockedPositions, bounds) {
    const waypointKey = positionKey(waypoint);
    if (blockedPositions.has(waypointKey)) {
        return null;
    }

    const firstLegBlocked = new Set([...blockedPositions, positionKey(endPosition)]);
    const firstLeg = findPath(map, startPosition, waypoint, firstLegBlocked, bounds);
    if (firstLeg === null) {
        return null;
    }

    const secondLegBlocked = new Set([
        ...blockedPositions,
        positionKey(startPosition),
        ...firstLeg.slice(1, -1).map(positionKey),
    ]);
    const secondLeg = findPath(map, waypoint, endPosition, secondLegBlocked, bounds);
    if (secondLeg === null) {
        return null;
    }

    return [...firstLeg, ...secondLeg.slice(1)];
}

function shuffle(items) {
    for (let index = items.length - 1; index > 0; index--) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [items[index], items[randomIndex]] = [items[randomIndex], items[index]];
    }
}

function positionKey({ row, column }) {
    return `${row},${column}`;
}

function connectRooms(firstRoom, secondRoom) {
    if (!firstRoom.neighbors.includes(secondRoom)) {
        firstRoom.addAdjacentRoom(secondRoom);
    }
    if (!secondRoom.neighbors.includes(firstRoom)) {
        secondRoom.addAdjacentRoom(firstRoom);
    }
}

function printDungeon(dungeon) {
    for (let row = 0; row < dungeon.grid.length; row++) {
        const tileValues = [];
        for (let column = 0; column < dungeon.grid[row].length; column++) {
            const room = dungeon.grid[row][column];
            if (room === null) tileValues.push("0");
            else if (room.id === "start") tileValues.push("s");
            else if (room.id === "key") tileValues.push("k");
            else if (room.id === "end") tileValues.push("e");
            else tileValues.push("1")
        }
        console.log(tileValues.join(" "));
    }
}

module.exports = {
    DungeonRoom,
    createDungeon,
    printDungeon,
    shuffle
};