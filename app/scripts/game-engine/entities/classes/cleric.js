const { Character } = require("../character");
const { Ability } = require("./ability");

class Cleric extends Character {
  static stats = { maxHp: 22, attack: 4, initiative: 8 };

  constructor(playerId, slot) {
    super(playerId, slot, "Cleric", Cleric.stats);
    this.abilities = [
      new Ability("Holy Light", [20, 25, 30], 0, "healing-and-damage"),
      new Ability("Smite", [20, 30, 40], 1, "damage"),
      new Ability("Heal", [10, 15, 20], 1, "healing"),
    ];
    this.levelUp();
  }
}

module.exports = { Cleric };
