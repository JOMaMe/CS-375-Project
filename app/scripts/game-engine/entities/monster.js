const { Entity } = require("./entity");

class Monster extends Entity {
  constructor(id, name, stats, boss = false) {
    super(stats);
    this.id = id;
    this.name = name;
    this.boss = boss;
  }
}

const MONSTER_TYPES = {
  "Schnoz": { stats: { maxHp: 18, attack: 4, initiative: 6 }, boss: false },
  "Noseferatu Schnoz": { stats: { maxHp: 90, attack: 9, initiative: 8 }, boss: true }
};

function createMonster(name, id) {
  const type = MONSTER_TYPES[name];
  if (!type) {
    throw new Error(`Unknown monster type: ${name}`);
  }
  return new Monster(id, name, type.stats, type.boss);
}

module.exports = { Monster, MONSTER_TYPES, createMonster };
