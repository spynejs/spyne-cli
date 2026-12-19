#!/usr/bin/env node
// Rebuilds the two data files the MCP server reads from src/mcp/data/:
//
//   reference.md          the SpyneJS reference, as markdown
//   design-systems.json   each design's components, from its template's AGENTS.md
//
// Both are copies. Run this when a source changes, and commit the result.
//
//   node scripts/sync-mcp-data.mjs \
//     --reference <path to REFERENCE.md> \
//     --carbon <checkout of application-shell-templates> \
//     --material <checkout of application-shell-material> \
//     --bootstrap <checkout of application-shell-bootstrap>
//
// An argument left out leaves that part of the data as it is.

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

if (args.reference) {
  const source = fs.readFileSync(args.reference, 'utf8');
  // The reference opens with an introduction to the framework, which is not
  // reference material. It goes, with its line in the contents.
  const withoutIntro = source.
      replace(/^## documentation\n[\s\S]*?(?=^## )/m, '').
      replace(/^- \[documentation\]\(#documentation\)\n/m, '');
  fs.writeFileSync(path.join(dataDir, 'reference.md'), withoutIntro);
  console.log(`reference.md: ${withoutIntro.split('\n').length} lines`);
}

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
