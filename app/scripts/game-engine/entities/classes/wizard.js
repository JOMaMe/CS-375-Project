const { Character } = require("../character");
const { Ability } = require("./ability");

class Wizard extends Character {
  static stats = { maxHp: 18, attack: 8, initiative: 12 };

  constructor(playerId, slot) {
    super(playerId, slot, "Wizard", Wizard.stats);
    this.abilities = [
      new Ability("Fireball", [20, 26, 32], 1, "damage"),
      new Ability("Haste", [8, 10, 12], 1, "buff"),
      new Ability("Lightning Bolt", [15, 20, 25], 1, "damage"),
    ];
    this.levelUp();
  }
}

module.exports = { Wizard };
