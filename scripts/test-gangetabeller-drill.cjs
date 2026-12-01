#!/usr/bin/env node
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const drill = require("../gangetabeller-drill.js");

function sequence(values) {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

// buildRound
for (let table = 1; table <= 10; table++) {
  const round = drill.buildRound(table, () => 0);
  assert.strictEqual(round.length, 10, "round size");
  const factors = round.map((item) => item.b).sort((a, b) => a - b);
  assert.deepStrictEqual(factors, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  round.forEach((item) => {
    assert.strictEqual(item.a, table);
    assert.strictEqual(item.product, item.a * item.b);
  });
}
assert.throws(() => drill.buildRound(0), /Ugyldig tabel/);
assert.throws(() => drill.buildRound(11), /Ugyldig tabel/);
assert.throws(() => drill.buildRound(3.5), /Ugyldig tabel/);

const unshuffled = drill.buildRound(4, () => 0);
const shuffled = drill.buildRound(4, sequence([0.9, 0.2, 0.7, 0.1, 0.5, 0.3, 0.8, 0.4, 0.6, 0]));
assert.notDeepStrictEqual(
  shuffled.map((item) => item.b),
  unshuffled.map((item) => item.b),
  "shuffle should change order"
);

assert.strictEqual(drill.parseAnswer(" 56 "), 56);
assert.strictEqual(drill.parseAnswer("56"), 56);
assert.strictEqual(drill.parseAnswer(""), null);
assert.strictEqual(drill.parseAnswer("abc"), null);
assert.strictEqual(drill.parseAnswer("7.5"), null);
assert.strictEqual(drill.parseAnswer(null), null);
assert.strictEqual(drill.check(56, 56), true);
assert.strictEqual(drill.check("56", 56), true);
assert.strictEqual(drill.check(55, 56), false);

const html = fs.readFileSync(path.join(__dirname, "../gangetabeller/index.html"), "utf8");
assert.match(html, /<div id="lp-drill-app">/);
assert.match(html, /data-print-table/);
assert.match(html, /FAQPage/);
assert.match(html, /Hvordan lærer man den lille tabel hurtigt\?/);
assert.match(html, /Kan jeg printe gangetabellen\?/);
assert.match(html, /caption>Gangetabellen 1–10/);
assert.match(html, /href="\/\?start=multiplication"/);
assert.doesNotMatch(html, /ANGLES_PROFILE_IDS|INCOMING_PUBLIC|QUEST_PROFILE_IDS/);

console.log("PASS gangetabeller-drill: rundens 10 stykker, shuffle, svar-tjek, side-markup og FAQ.");
