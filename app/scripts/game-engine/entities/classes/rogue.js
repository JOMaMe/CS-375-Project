const { Character } = require("../character");
const { Ability } = require("./ability");

class Rogue extends Character {
  static stats = { maxHp: 20, attack: 7, initiative: 20 };

  constructor(playerId, slot) {
    super(playerId, slot, "Rogue", Rogue.stats);
    this.abilities = [
      new Ability("Stun", [18, 24, 30], 1, "damage"),
      new Ability("Distract", [14, 18, 22], 2, "damage"),
      new Ability("Sneak Attack", [15, 20, 25], 1, "damage"),
    ];
    this.levelUp();
  }
}

module.exports = { Rogue };
