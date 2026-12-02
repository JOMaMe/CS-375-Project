class Entity {
  constructor({ maxHp, attack, initiative }) {
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.attack = attack;
    this.initiative = initiative;
    this.defending = false;
    this.downed = false;
  }

  rollInitiative() {
    return Math.random() * 100 + this.initiative;
  }
}

module.exports = { Entity };