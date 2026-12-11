const { Entity } = require("./entity");
const { Ability } = require("./classes/ability");
const { createItem } = require("./items");

class Character extends Entity {
  static LEVEL_UP_MILESTONES = [1, 2, 3];
  static LEVEL_UP_XP_THRESHOLDS = [100, 200, 400, 800];

  constructor(playerId, slot, className, stats, level = 0, xp = 0) {
    super(stats);
    this.playerId = playerId;
    this.slot = slot;
    this.className = className;
    this.level = level;
    this.xp = xp;
    this.maxAp = 30;
    this.ap = 30;
    this.basicAction = new Ability("Attack", [10], 1, "damage");
    this.basicAction.level = 0;
    this.defendAction = new Ability("Defend", [], 0, "defend");
    this.defendAction.level = 0;
    this.unlockedAbilities = [];
    this.abilities = [];
    this.itemsList = [createItem("Revive Scroll")];
  }

  get label() {
    return `P${this.slot} ${this.className}`;
  }

  get nextLevelXp() {
    return this.constructor.LEVEL_UP_XP_THRESHOLDS[this.level - 1] ?? null;
  }

  levelUp() {
    this.level++;
    if (this.level > 1) {
      this.maxHp += 5;
      this.hp = this.downed ? this.hp : Math.min(this.maxHp, this.hp + 5);
      const apIncrease = Math.round(this.maxAp * 0.2);
      this.maxAp += apIncrease;
      this.ap = Math.min(this.maxAp, this.ap + apIncrease);
      this.attack += 2;
    }
    if (
      this.constructor.LEVEL_UP_MILESTONES.includes(this.level) &&
      this.abilities.length > 0
    ) {
      this.unlockedAbilities.push(this.abilities.pop());
    }
    const tier = Math.max(1, Math.min(3, this.level - 2));
    for (const ability of [...this.unlockedAbilities, ...this.abilities]) {
      ability.level = tier;
    }
  }

  regenerateAp(amount) {
    this.ap = Math.min(this.maxAp, this.ap + amount);
  }

  spendAp(amount) {
    if (this.ap < amount) return false;
    this.ap -= amount;
    return true;
  }

  addXp(value) {
    const startLevel = this.level;
    this.xp += value;
    const thresholds = this.constructor.LEVEL_UP_XP_THRESHOLDS;
    while (
      this.level <= thresholds.length &&
      this.xp >= thresholds[this.level - 1]
    ) {
      this.levelUp();
    }
    return this.level - startLevel;
  }

  toJSON() {
    return { ...this, label: this.label, nextLevelXp: this.nextLevelXp };
  }
}

module.exports = { Character };
