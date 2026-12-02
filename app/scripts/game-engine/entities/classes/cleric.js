const { Character } = require("../character");

class Cleric extends Character {
  static stats = { maxHp: 22, attack: 4, initiative: 8 };
  constructor(playerId, slot) {
    super(playerId, slot, "Cleric", Cleric.stats);
  }
}

module.exports = { Cleric };
