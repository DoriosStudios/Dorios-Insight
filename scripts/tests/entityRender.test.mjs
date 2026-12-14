import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { automaticProfile, calibrateEntity, entityProfile } from "../../BP/scripts/core/entities/renderProfile.js";

const ui = JSON.parse(readFileSync(new URL("../../RP/ui/insight_waila.json", import.meta.url)));
const profiles = ui.entity_viewport.controls.map(control => Object.values(control)[0].$model_token);
const cases = [
    [0.4, 0.3, "tiny"], [0.5, 0.7, "mini"], [0.9, 1, "small"], [0.9, 1.4, "medium"],
    [0.7, 1.65, "short"], [0.6, 2, "human"], [0.85, 2.2, "tall"], [0.6, 3, "high"],
    [1, 4, "giant"], [1, 5, "huge"], [1.4, 0.9, "wide"], [4, 1, "giant"]
];
for (const [width, height, name] of cases) {
    assert.equal(automaticProfile({ width, height }), name);
    assert.equal(profiles.filter(token => token === "entity:" + name + ":").length, 1);
}
const mob = { typeId: "utilitycraft:bloomling", getAABB: () => ({ extent: {x: 0.35, z: 0.35, y: 0.825} }) };
const player = { id: "a", sendMessage() {} };
const timers = [];
const set = option => calibrateEntity(player, mob, option, { runTimeout: fn => timers.push(fn) });
assert.equal(entityProfile(mob, player), "short");
assert.equal(entityProfile({typeId: "minecraft:player"}, player), "p2");
assert.equal(entityProfile({typeId: "test:missing"}, player), "human");
set("next");
assert.equal(entityProfile(mob, player), "human");
assert.equal(entityProfile(mob, {id:"b"}), "short");
assert.equal(entityProfile({...mob, typeId:"test:other"}, player), "short");
set("tall");
timers.shift()();
assert.equal(entityProfile(mob, player), "tall");
timers.shift()();
assert.equal(entityProfile(mob, player), "short");
set("prev");
assert.equal(entityProfile(mob, player), "medium");
set("reset");
assert.equal(entityProfile(mob, player), "short");
console.log("Entity profiles, UI tokens, calibration and expiry OK");
