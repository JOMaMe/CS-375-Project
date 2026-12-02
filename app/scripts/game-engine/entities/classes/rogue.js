const { Character } = require("../character");

class Rogue extends Character {
  static stats = { maxHp: 20, attack: 7, initiative: 20 };
  constructor(playerId, slot) {
    super(playerId, slot, "Rogue", Rogue.stats);
  }
}

module.exports = { Rogue };
