class Ability {
    constructor(name, values, targetCount, isSupport) {
        this.name = name;
        this.level = 1;
        this.values = values;
        this.targetCount = targetCount;
        this.isSupport = isSupport;
    }
}

module.exports = { Ability };