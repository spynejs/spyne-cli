// What each MCP tool does, as plain functions: no protocol and no terminal
// output. server.js registers them; the tests call them directly.
//
// Every function here reads and none writes. They read three things: the
// SpyneJS Grammar (the project's installed copy, or the one this CLI depends
// on), and the two files in ./data: a copy of the reference, and each design
// system's components.

import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {
  BOOTSTRAP,
  CARBON,
  MATERIAL,
  TEMPLATES,
} from '../core/create-app.js';

const require = createRequire(import.meta.url);
const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');

const readText = (file) => fs.readFileSync(file, 'utf8');

/** An error whose message is meant for the agent that called the tool. */
export class ToolError extends Error {}

/**
 * The project the server works in. It is given once, when the server starts,
 * and no tool takes a path outside it.
 */
export const resolveRoot = (root = process.cwd()) => {
  const resolved = path.resolve(root);
  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch {
    throw new ToolError(`The project root ${resolved} does not exist.`);
  }
  if (!stat.isDirectory()) {
    throw new ToolError(`The project root ${resolved} is not a directory.`);
  }
  return fs.realpathSync(resolved);
};

// ---------------------------------------------------------------- grammar

const GRAMMAR_PACKAGE = '@spynejs/grammar';

/**
 * Where the Grammar is read from. A project's own installed copy is the one
 * its code was written against, so it comes first; outside a project, or
 * before `npm install`, the copy this CLI depends on is read.
 */
export const locateGrammar = (root) => {
  const installed = path.join(root, 'node_modules', GRAMMAR_PACKAGE);
  if (fs.existsSync(path.join(installed, 'manifest.json'))) {
    return {dir: installed, source: 'project'};
  }
  const bundled = path.dirname(
      require.resolve(`${GRAMMAR_PACKAGE}/manifest.json`));
  return {dir: bundled, source: 'cli'};
};

const loadGrammar = (root) => {
  const {dir, source} = locateGrammar(root);
  const manifest = JSON.parse(readText(path.join(dir, 'manifest.json')));
  return {dir, source, manifest};
};

const GRAMMAR_ENTRY = 'AGENTS.md';

/**
 * With no path: the Grammar's AGENTS.md and the list of its files. With a
 * path: that file. Only a path the Grammar's own manifest lists is read.
 */
export const getGrammar = ({root, path: filePath} = {}) => {
  const {dir, source, manifest} = loadGrammar(root);
  const files = manifest.files ?? [];
  const about = {
    version: manifest.version,
    stackVersion: manifest.generatedFrom?.stackVersion,
    frameworkCompat: manifest.frameworkCompat,
    source,
  };

  if (filePath === undefined || filePath === '') {
    return {
      ...about,
      path: GRAMMAR_ENTRY,
      content: readText(path.join(dir, GRAMMAR_ENTRY)),
      files: files.map(({path: p, kind, topic}) => ({path: p, kind, topic})),
    };
  }

  const known = filePath === GRAMMAR_ENTRY ||
      files.some((file) => file.path === filePath);
  if (!known) {
    throw new ToolError(
        `"${filePath}" is not a file of the Grammar. Call get_grammar with ` +
        'no path for the list of its files.');
  }
  return {
    ...about,
    path: filePath,
    content: readText(path.join(dir, filePath)),
  };
};

// ----------------------------------------------------------------- search

const words = (text) => String(text).toLowerCase().match(/[a-z0-9$_]+/g) ?? [];

const countOf = (haystack, needle) => {
  let count = 0;
  let at = haystack.indexOf(needle);
  while (at !== -1) {
    count += 1;
    at = haystack.indexOf(needle, at + needle.length);
  }
  return count;
};

/**
 * Rank entries against a query. Each entry gives a `title` and a `body`; a
 * word found in the title counts for more than one found in the body, an
 * entry that has every word of the query comes before one that has some, and
 * one whose title has the query whole comes first.
 */
export const rank = (entries, query, limit) => {
  const all = [...new Set(words(query))];
  if (!all.length) throw new ToolError('The query has no words in it.');
  // A one-letter word ("a") is in everything; it counts only when the query
  // has nothing longer.
  const long = all.filter((term) => term.length > 1);
  const terms = long.length ? long : all;
  const phrase = String(query).trim().toLowerCase();
  return entries.
      map((entry) => {
        const title = entry.title.toLowerCase();
        const body = entry.body.toLowerCase();
        const titleWords = new Set(words(title));
        // The query whole, in a title: a name asked for by name.
        let score = title.includes(phrase) ? 200 : 0;
        let matched = 0;
        for (const term of terms) {
          const inTitle = countOf(title, term);
          const inBody = Math.min(countOf(body, term), 5);
          if (inTitle || inBody) matched += 1;
          // A title word that is the term, not one that only holds it:
          // "appendView" asked for is not "appendViewAfter".
          score += inTitle * 10 + inBody + (titleWords.has(term) ? 20 : 0);
        }
        return {entry, score: score + (matched === terms.length ? 100 : 0)};
      }).
      filter(({score}) => score > 0).
      sort((a, b) => b.score - a.score).
      slice(0, limit).
      map(({entry}) => entry);
};

const clampLimit = (limit, fallback = 5) => {
  const n = Number.isInteger(limit) ? limit : fallback;
  return Math.max(1, Math.min(n, 20));
};

// ------------------------------------------------------------------- docs

const SECTION_CHARS = 6000;

/**
 * Cut the reference into sections at its headings of levels 2 to 4: a class,
 * a group of its members, a member. A section is named by the headings above
 * it ("ViewStream > Rendering > ViewStream.appendToDom").
 */
export const parseReference = (markdown) => {
  const sections = [];
  const trail = [];
  let current = null;
  let inFence = false;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('```')) inFence = !inFence;
    const heading = inFence ? null : line.match(/^(#{2,4}) (.+)$/);
    if (!heading) {
      if (current) current.lines.push(line);
      continue;
    }
    const depth = heading[1].length - 2;
    trail.length = depth;
    trail[depth] = heading[2].trim();
    current = {title: trail.filter(Boolean).join(' > '), lines: []};
    sections.push(current);
  }
  return sections.
      map(({title, lines}) => ({
        title,
        body: lines.join('\n').replace(/\n---\s*$/, '').trim(),
      })).
      filter(({title, body}) => body && title !== 'Contents');
};

let referenceSections;
const reference = () => {
  referenceSections ??= parseReference(
      readText(path.join(dataDir, 'reference.md')));
  return referenceSections;
};

/** Sections of the SpyneJS reference that match a query. */
export const searchDocs = ({query, limit} = {}) => {
  const matches = rank(reference(), query, clampLimit(limit));
  return {
    query,
    matches: matches.map(({title, body}) => ({
      section: title,
      text: body.length > SECTION_CHARS
          ? `${body.slice(0, SECTION_CHARS)}\n[cut at ${SECTION_CHARS} characters]`
          : body,
    })),
  };
};

// --------------------------------------------------------------- examples

// A card's example: the "**Example**" line and the fenced code under it.
const EXAMPLE = /^\*\*Example\*\*[^\n]*\n```[^\n]*\n([\s\S]*?)\n```/m;

/**
 * The Grammar's cards and records that match a query, each card with its
 * worked example. A record has no code of its own: it names the cards it is
 * composed of, and those hold the examples.
 */
export const findExamples = ({root, query, limit} = {}) => {
  const {dir, manifest} = loadGrammar(root);
  const entries = (manifest.files ?? []).
      filter(({kind}) => kind === 'card' || kind === 'record').
      map((file) => ({
        file,
        title: `${path.basename(file.path, '.md')} ${file.description ?? ''}`,
        body: readText(path.join(dir, file.path)),
      }));
  const matches = rank(entries, query, clampLimit(limit));
  return {
    query,
    grammarVersion: manifest.version,
    matches: matches.map(({file, body}) => {
      const example = body.match(EXAMPLE);
      return {
        id: path.basename(file.path, '.md'),
        kind: file.kind,
        path: file.path,
        description: file.description,
        ...(example ? {example: example[1]} : {}),
      };
    }),
  };
};

// --------------------------------------------------------- design systems

let designData;
const designs = () => {
  designData ??= JSON.parse(
      readText(path.join(dataDir, 'design-systems.json')));
  return designData;
};

const DESIGNS = [
  {
    id: 'default',
    name: 'Default',
    flag: null,
    repository: TEMPLATES.shell.repo,
  },
  {
    id: 'material',
    name: MATERIAL.label,
    flag: '--material',
    repository: MATERIAL.repo,
  },
  {
    id: 'carbon',
    name: CARBON.label,
    flag: '--carbon',
    repository: CARBON.repo,
  },
  {
    id: 'bootstrap',
    name: BOOTSTRAP.label,
    flag: '--bootstrap',
    repository: BOOTSTRAP.repo,
  },
];

/** The designs `create-app` can make the shell template in. */
export const listDesignSystems = () => ({
  template: 'shell',
  designSystems: DESIGNS.map((design) => ({
    ...design,
    createCommand: ['spyne-cli create-app <app-name>', design.flag].
        filter(Boolean).join(' '),
    hasComponentList: Boolean(designs().components[design.id]),
  })),
});

/** The components of one design, as its template's AGENTS.md lists them. */
export const listComponents = ({designSystem} = {}) => {
  const design = DESIGNS.find(({id}) => id === designSystem);
  if (!design) {
    throw new ToolError(
        `"${designSystem}" is not a design system. Expected one of: ` +
        `${DESIGNS.map(({id}) => id).join(', ')}.`);
  }
  const listed = designs().components[design.id];
  if (!listed) {
    return {
      designSystem: design.id,
      components: [],
      note: `The ${design.name} design has no list of components.`,
    };
  }
  return {
    designSystem: design.id,
    name: design.name,
    components: listed.components,
    detail: `An app created in this design has the full text in its ` +
        `${listed.source.file}, under "${listed.source.heading}".`,
  };
};
