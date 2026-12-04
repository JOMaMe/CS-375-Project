const { Character } = require("../character");
const { Ability } = require("./ability");

class Wizard extends Character {
  static stats = { maxHp: 18, attack: 8, initiative: 12 };

  constructor(playerId, slot) {
    super(playerId, slot, "Wizard", Wizard.stats);
    this.abilities = [
      new Ability("Fireball", [30, 40, 50], 1, false),
      new Ability("Haste", [40, 50, 60], 1, false),
      new Ability("Lightning Bolt", [15, 20, 25], 1, false),
    ];
    this.levelUp();
  }
}

module.exports = { Wizard };
