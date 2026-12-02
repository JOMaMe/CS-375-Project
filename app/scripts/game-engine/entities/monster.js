const { Entity } = require("./entity");

class Monster extends Entity {
  constructor(id, name, stats) {
    super(stats);
    this.id = id;
    this.name = name;
  }
}

module.exports = { Monster };