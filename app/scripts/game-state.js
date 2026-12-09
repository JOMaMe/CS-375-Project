const LOG_LIMIT = 10;

class GameState {
  constructor() {
    this.public = {
      phase: "lobby",
      part: 1,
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
      event: null,
      imposterId: null,
      outcome: null
    };
    this.private = {
      dungeon: {},
      imposterId: null
    };
    this.eventSeq = 0;
  }

  addCharacter(character) {
    this.public.characters.push(character);
  }

  addEnemy(enemy) {
    this.public.enemies.push(enemy);
  }

  addLog(message) {
    this.public.log.push(message);
    if (this.public.log.length > LOG_LIMIT) this.public.log.shift();
  }

  setEvent(event) {
    this.eventSeq++;
    this.public.event = { seq: this.eventSeq, ...event };
  }
}

module.exports = { GameState };
