class Ability {
    constructor(name, values, targetCount, type) {
        this.name = name;
        this.level = 1;
        this.values = values;
        this.targetCount = targetCount;
        this.type = type;
    }
}

module.exports = { Ability };