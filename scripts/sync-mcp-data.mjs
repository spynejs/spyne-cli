#!/usr/bin/env node
// Rebuilds src/mcp/data/design-systems.json: each design's components, from
// the table in its template's AGENTS.md. The templates are public
// repositories; give this a checkout of each.
//
//   node scripts/sync-mcp-data.mjs \
//     --carbon <checkout of application-shell-templates> \
//     --material <checkout of application-shell-material> \
//     --bootstrap <checkout of application-shell-bootstrap>
//
// A design left out stays as it is. Commit the result.
//
// src/mcp/data/reference.md is not this script's business. It is a copy of
// the SpyneJS reference, replaced by hand when the reference changes. Nothing
// in this repository fetches it, and nothing here reads from a repository
// that is not public.

import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const dataDir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)), '../src/mcp/data');

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) {
  if (!argv[i].startsWith('--') || argv[i + 1] === undefined) {
    console.error(`Expected "--name <path>", got "${argv[i]}".`);
    process.exit(2);
  }
  args[argv[i].slice(2)] = path.resolve(argv[i + 1]);
}

// The heading each template's AGENTS.md gives its table of components.
const TABLES = {
  carbon: 'What the app has',
  material: 'What the template has',
  bootstrap: 'What behaves, and where it is made',
};

// What a row's cells are called in the data, by design. A column not named
// here (where a component's source is, in the template) is left out.
const COLUMNS = {
  carbon: ['name', 'use'],
  material: ['name', 'use'],
  bootstrap: ['name', 'markup', 'channelRequests'],
};

const unknown = Object.keys(args).filter((name) => !(name in TABLES));
if (unknown.length) {
  console.error(`Unknown option "--${unknown[0]}". ` +
      `Expected: ${Object.keys(TABLES).map((n) => `--${n}`).join(', ')}.`);
  process.exit(2);
}

const commitOf = (dir) => {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'],
        {cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).
        trim();
  } catch {
    return null;
  }
};

const splitRow = (line) => line.trim().
    replace(/^\|/, '').
    replace(/\|$/, '').
    split(/(?<!\\)\|/).
    map((cell) => cell.trim().replace(/\\\|/g, '|'));

const readTable = (agentsPath, heading) => {
  const lines = fs.readFileSync(agentsPath, 'utf8').split('\n');
  const start = lines.findIndex((line) => line.trim() === `### ${heading}`);
  if (start < 0) throw new Error(`No "### ${heading}" in ${agentsPath}`);
  const rows = [];
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,6} /.test(line)) break;
    if (line.trim().startsWith('|')) rows.push(splitRow(line));
    else if (rows.length) break;
  }
  // rows[0] is the header and rows[1] the rule under it.
  return rows.slice(2);
};

const designsPath = path.join(dataDir, 'design-systems.json');
const designs = fs.existsSync(designsPath)
    ? JSON.parse(fs.readFileSync(designsPath, 'utf8'))
    : {components: {}};

for (const design of Object.keys(TABLES)) {
  if (!args[design]) continue;
  const rows = readTable(path.join(args[design], 'AGENTS.md'), TABLES[design]);
  const columns = COLUMNS[design];
  designs.components[design] = {
    source: {
      file: 'AGENTS.md',
      heading: TABLES[design],
      commit: commitOf(args[design]),
    },
    components: rows.map((cells) => Object.fromEntries(
        columns.map((column, index) => [column, cells[index] ?? '']))),
  };
  console.log(`${design}: ${rows.length} components`);
}

fs.writeFileSync(designsPath, `${JSON.stringify(designs, null, 2)}\n`);
