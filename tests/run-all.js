#!/usr/bin/env node
/**
 * Run every tests/*.js file except smoke.js (and this runner).
 *
 * Optional CI sharding (1-based):
 *   TEST_SHARDS=2 TEST_SHARD=1 node tests/run-all.js
 * When unset, every file runs (same as before).
 */
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const testsDir = __dirname;
const skip = new Set(["smoke.js", "run-all.js"]);
const allFiles = fs
  .readdirSync(testsDir)
  .filter((name) => name.endsWith(".js") && !skip.has(name))
  .sort();

const shardTotal = Math.max(1, parseInt(process.env.TEST_SHARDS || "1", 10) || 1);
const shardIndex = Math.max(1, parseInt(process.env.TEST_SHARD || "1", 10) || 1);
if (shardIndex > shardTotal) {
  console.error(`TEST_SHARD=${shardIndex} is greater than TEST_SHARDS=${shardTotal}`);
  process.exit(1);
}

const files =
  shardTotal === 1
    ? allFiles
    : allFiles.filter((_, index) => index % shardTotal === shardIndex - 1);

if (allFiles.length === 0) {
  console.error("No test files found.");
  process.exit(1);
}

if (files.length === 0) {
  console.error(`Shard ${shardIndex}/${shardTotal} has no test files.`);
  process.exit(1);
}

if (shardTotal > 1) {
  console.log(
    `Unit shard ${shardIndex}/${shardTotal}: ${files.length}/${allFiles.length} files`,
  );
}

let failed = 0;
for (const file of files) {
  const fullPath = path.join(testsDir, file);
  console.log(`\n=== ${file} ===`);
  const result = spawnSync(process.execPath, [fullPath], {
    stdio: "inherit",
    // Real CPU think time is 0.5-4s; keep the suite fast unless a test overrides it.
    env: { CPU_ACTION_DELAY_MS: "20", ...process.env },
  });
  if (result.status !== 0) {
    failed += 1;
    console.error(`${file} failed (exit ${result.status ?? "null"})`);
  }
}

console.log(`\n${files.length - failed}/${files.length} test files passed.`);
process.exit(failed === 0 ? 0 : 1);
