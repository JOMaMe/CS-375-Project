const { Entity } = require("./entity");

class Character extends Entity {
  constructor(playerId, slot, className, stats) {
    super(stats);
    this.playerId = playerId;
    this.slot = slot;
    this.className = className;
    this.abilitiesList = [];
    this.itemsList = [];
  }
}

module.exports = { Character };