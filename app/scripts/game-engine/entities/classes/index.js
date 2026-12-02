const { Knight } = require("./knight");
const { Cleric } = require("./cleric");
const { Rogue } = require("./rogue");
const { Wizard } = require("./wizard");

const CLASSES = { Knight, Cleric, Rogue, Wizard };
const CLASS_NAMES = Object.keys(CLASSES);

function createCharacter(className, playerId, slot) {
  return new CLASSES[className](playerId, slot);
}

module.exports = { CLASS_NAMES, createCharacter };
