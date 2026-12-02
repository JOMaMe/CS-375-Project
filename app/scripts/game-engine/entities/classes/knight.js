const { Character } = require("../character");

class Knight extends Character {
  static stats = { maxHp: 30, attack: 6, initiative: 10 };
  constructor(playerId, slot) {
    super(playerId, slot, "Knight", Knight.stats);
  }
}

module.exports = { Knight };
