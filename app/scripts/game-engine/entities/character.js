const { Entity } = require("./entity");
const { Ability } = require("./classes/ability");

class Character extends Entity {
  static LEVEL_UP_MILESTONES = [1,3,5];
  static LEVEL_UP_XP_THRESHOLDS = [100, 200, 400, 800];

  constructor(playerId, slot, className, stats, level = 0, xp = 0) {
    super(stats);
    this.playerId = playerId;
    this.slot = slot;
    this.className = className;
    this.level = level;
    this.xp = xp;
    this.basicAction = new Ability("Attack", [20], 1, "damage-hp");
    this.defendAction = new Ability("Defend", [], 0, true);
    this.unlockedAbilities = [];
    this.abilities = [];
    this.itemsList = [];
  }

  levelUp() {
    this.level++;
    if (
      this.constructor.LEVEL_UP_MILESTONES.includes(this.level) &&
      this.abilities.length > 0
    ) {
      this.unlockedAbilities.push(this.abilities.pop());
    }
  }

  addXp(value) {
    this.xp += value;
    const thresholds = this.constructor.LEVEL_UP_XP_THRESHOLDS;
    while (
      this.level <= thresholds.length &&
      this.xp >= thresholds[this.level - 1]
    ) {
      this.levelUp();
    }
  }
}

module.exports = { Character };