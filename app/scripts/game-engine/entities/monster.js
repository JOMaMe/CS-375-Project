const { Entity } = require("./entity");

class Monster extends Entity {
  constructor(id, name, stats, boss = false, xp = 0) {
    super(stats);
    this.id = id;
    this.name = name;
    this.boss = boss;
    this.xp = xp;
  }
}

const MONSTER_TYPES = {
  "Schnoz": { stats: { maxHp: 35, attack: 5, initiative: 6 }, boss: false, xp: 35 },
  "Noseferatu Schnoz": { stats: { maxHp: 180, attack: 10, initiative: 8 }, boss: true, xp: 120 }
};

function createMonster(name, id) {
  const type = MONSTER_TYPES[name];
  if (!type) {
    throw new Error(`Unknown monster type: ${name}`);
  }
  return new Monster(id, name, type.stats, type.boss, type.xp);
}

module.exports = { Monster, MONSTER_TYPES, createMonster };
