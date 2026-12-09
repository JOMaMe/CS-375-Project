const { Character } = require("../character");
const { Ability } = require("./ability");

class Cleric extends Character {
  static stats = { maxHp: 22, attack: 4, initiative: 8 };

  constructor(playerId, slot) {
    super(playerId, slot, "Cleric", Cleric.stats);
    this.abilities = [
      new Ability("Holy Light", [12, 16, 20], 0, "heal-all-damage"),
      new Ability("Smite", [20, 26, 32], 1, "damage"),
      new Ability("Heal", [12, 16, 20], 1, "heal-revive"),
    ];
    this.levelUp();
  }
}

module.exports = { Cleric };
