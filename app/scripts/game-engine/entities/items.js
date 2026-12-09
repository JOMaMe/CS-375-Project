const { Ability } = require("./classes/ability");

const ITEM_TYPES = {
  "Potion": { values: [15], targetCount: 1, effect: "heal" },
  "Revive Scroll": { values: [50], targetCount: 1, effect: "revive" },
  "Whetstone": { values: [3], targetCount: 0, effect: "attack-up" }
};
const LOOT_TABLE = ["Potion", "Potion", "Whetstone", "Revive Scroll"];

let nextItemId = 1;

function createItem(name) {
  const type = ITEM_TYPES[name];
  if (!type) {
    throw new Error(`Unknown item type: ${name}`);
  }
  const item = new Ability(name, type.values, type.targetCount, type.effect);
  item.item = true;
  item.id = `item-${nextItemId++}`;
  return item;
}

function randomLoot() {
  return LOOT_TABLE[Math.floor(Math.random() * LOOT_TABLE.length)];
}

module.exports = { ITEM_TYPES, createItem, randomLoot };
