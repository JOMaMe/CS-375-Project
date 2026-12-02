const { Character } = require("../character");

class Wizard extends Character {
  static stats = { maxHp: 18, attack: 8, initiative: 12 };
  constructor(playerId, slot) {
    super(playerId, slot, "Wizard", Wizard.stats);
  }
}

module.exports = { Wizard };
