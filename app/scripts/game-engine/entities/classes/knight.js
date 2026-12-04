const { Character } = require("../character");
const { Ability } = require("./ability");

class Knight extends Character {
  static stats = { maxHp: 30, attack: 6, initiative: 10 };

  constructor(playerId, slot) {
    super(playerId, slot, "Knight", Knight.stats);
    this.abilities = [
      new Ability("Execute", [40, 50, 60], 1, false),
      new Ability("Cleave", [15, 30, 45], 2, false),
      new Ability("Taunting Strike", [20, 25, 30], 1, "damage"),
    ];
    this.levelUp();
  }
}

module.exports = { Knight };
