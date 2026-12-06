const { Character } = require("../character");
const { Ability } = require("./ability");

class Rogue extends Character {
  static stats = { maxHp: 20, attack: 7, initiative: 20 };

  constructor(playerId, slot) {
    super(playerId, slot, "Rogue", Rogue.stats);
    this.abilities = [
      new Ability("Stun", [40, 50, 60], 1, false),
      new Ability("Distract", [40, 50, 60], 1, false),
      new Ability("Sneak Attack", [15, 20, 25], 1, false),
    ];
    this.levelUp();
  }
}

module.exports = { Rogue };
