class Entity {
  constructor({ maxHp, attack, initiative }) {
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.attack = attack;
    this.tempAttack = 0;
    this.initiative = initiative;
    this.defending = false;
    this.downed = false;
  }

  rollInitiative() {
    return Math.floor(Math.random() * 20) + 1 + this.initiative;
  }

  changeHealth(amount) {
    this.hp = Math.max(0, Math.min(this.maxHp, this.hp + amount));
    if (this.hp <= 0) this.downed = true;
  }

  takeDamage(amount) {
    const reduced = this.defending ? Math.ceil(amount / 2) : amount;
    const dealt = Math.min(Math.max(0, reduced), this.hp);
    this.hp -= dealt;
    if (this.hp <= 0) {
      this.hp = 0;
      this.downed = true;
    }
    return dealt;
  }

  heal(amount) {
    if (this.downed) return 0;
    const healed = Math.min(Math.max(0, amount), this.maxHp - this.hp);
    this.hp += healed;
    return healed;
  }

  revive(hp) {
    this.downed = false;
    this.hp = Math.max(1, Math.min(this.maxHp, Math.round(hp)));
    return this.hp;
  }
}

module.exports = { Entity };
