const { Character } = require("../character");
const { Ability } = require("./ability");

class Knight extends Character {
  static stats = { maxHp: 30, attack: 6, initiative: 10 };

  constructor(playerId, slot) {
    super(playerId, slot, "Knight", Knight.stats);
    this.abilities = [
      new Ability("Execute", [30, 40, 50], 1, "damage"),
      new Ability("Cleave", [15, 20, 25], 2, "damage"),
      new Ability("Taunting Strike", [12, 16, 20], 1, "damage"),
    ];
    this.levelUp();
  }
}

module.exports = { Knight };
