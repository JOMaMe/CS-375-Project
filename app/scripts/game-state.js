class GameState {
  constructor() {
    // Sent to every player. Never put the imposter id or the dungeon here.
    this.public = {
      phase: "lobby",
      characters: [],
      turn: { order: [], index: 0, currentId: null },
      enemies: [],
      map: {
        dimensions: { height: 0, width: 0 },
        discovered: [],
        frontier: [],
        current: null
      },
      log: [],
      outcome: null
    };
    // Server-only.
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
