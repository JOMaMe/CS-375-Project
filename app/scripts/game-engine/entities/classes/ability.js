class Ability {
    constructor(name, values, targetCount, effect) {
        this.name = name;
        this.level = 1;
        this.values = values;
        this.targetCount = targetCount;
        this.effect = effect;
    }

    get value() {
        if (this.values.length === 0) return 0;
        return this.values[Math.max(0, Math.min(this.level, this.values.length) - 1)];
    }

    get apCost() {
        return this.item ? 0 : this.level * 10;
    }

    toJSON() {
        return { ...this, value: this.value, apCost: this.apCost };
    }
}

module.exports = { Ability };
