#!/usr/bin/env node
/**
 * Table-meta chips: display:grid must not keep inert / empty shells in layout.
 * Covers both [hidden] and .hidden (level clock uses the class; bust result uses the attr).
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const css = fs.readFileSync(path.join(__dirname, "../public/styles.css"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "../public/index.html"), "utf8");
const boot = fs.readFileSync(path.join(__dirname, "../public/app-boot.ts"), "utf8");

// display:grid only on live chips — exclude [hidden] and .hidden at the authoring rule.
assert.match(
  css,
  /\.hand-row \.table-meta \.pot-chip:not\(\[hidden\]\):not\(\.hidden\),\s*\.hand-row \.table-meta \.level-chip:not\(\[hidden\]\):not\(\.hidden\),\s*\.hand-row \.table-meta div:not\(\[hidden\]\):not\(\.hidden\)\s*\{[^}]*display:\s*grid/s,
  "table-meta chip display:grid must skip [hidden] and .hidden",
);

// Force-hide both mechanisms (and empty bust shells).
assert.match(
  css,
  /\.hand-row \.table-meta \.pot-chip\[hidden\],\s*\.hand-row \.table-meta \.level-chip\[hidden\],\s*\.hand-row \.table-meta div\[hidden\],\s*\.hand-row \.table-meta \.pot-chip\.hidden,\s*\.hand-row \.table-meta \.level-chip\.hidden,\s*\.hand-row \.table-meta div\.hidden,\s*\.hand-row \.table-meta \.bust-result-chip:empty\s*\{[^}]*display:\s*none\s*!important/s,
  "table-meta must force-hide [hidden], .hidden, and empty bust chips",
);

// Level clock ships with both class and attribute; JS keeps them in sync.
assert.match(
  html,
  /id="levelClock"[^>]*class="[^"]*\bhidden\b[^"]*"[^>]*\bhidden\b|id="levelClock"[^>]*\bhidden\b[^>]*class="[^"]*\bhidden\b/,
);
assert.match(boot, /levelClock\.classList\.add\("hidden"\)[\s\S]*?levelClock\.hidden\s*=\s*true/);
assert.match(boot, /levelClock\.classList\.remove\("hidden"\)[\s\S]*?levelClock\.hidden\s*=\s*false/);

console.log("Table-meta chip hide checks passed.");
