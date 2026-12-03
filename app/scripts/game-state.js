class GameState {
  constructor() {
    this.public = {
      phase: "lobby",
      characters: [],
      turn: { order: [], index: 0, currentId: null },
      enemies: [],
      battle: null,
      map: {
        dimensions: { height: 0, width: 0 },
        discovered: [],
        frontier: [],
        exits: [],
        current: null
      },
      log: [],
      outcome: null
    };
    this.private = {
      dungeon: {},
      imposterId: null
    };
  }

  addCharacter(character) {
    this.public.characters.push(character);
  }

  addEnemy(enemy) {
    this.public.enemies.push(enemy);
  }

  addLog(message) {
    this.public.log.push(message);
    if (this.public.log.length > 8) this.public.log.shift();
  }
}

module.exports = { GameState };
