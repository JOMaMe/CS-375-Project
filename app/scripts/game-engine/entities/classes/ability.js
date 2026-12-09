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
        return this.values[Math.min(this.level, this.values.length) - 1];
    }

    toJSON() {
        return { ...this, value: this.value };
    }
}

module.exports = { Ability };
