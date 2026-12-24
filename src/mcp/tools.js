// What each MCP tool does, as plain functions: no protocol and no terminal
// output. server.js registers them; the tests call them directly.
//
// The reading tools read three things: the SpyneJS Grammar (the project's
// installed copy, or the one this CLI depends on), and the two files in
// ./data: a copy of the reference, and each design system's components.
// createApp makes a directory under the root, and runChecks runs a project's
// own npm scripts. Nothing here reaches outside the root.

import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {
  BOOTSTRAP,
  CARBON,
  createApp as scaffoldApp,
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

const isInside = (parent, child) =>
  child === parent || child.startsWith(parent + path.sep);

/**
 * A project inside the root: the root itself, or a directory under it, such
 * as an app that create_app has just made. A path that leaves the root, by
 * `..`, by being absolute, or through a link, is refused.
 */
export const resolveProject = (root, project) => {
  if (project === undefined || project === '' || project === '.') return root;
  const resolved = path.resolve(root, String(project));
  if (!isInside(root, resolved)) {
    throw new ToolError(
        `"${project}" is outside the project root. Give a directory inside ` +
        `${root}, relative to it.`);
  }
  let real;
  try {
    real = fs.realpathSync(resolved);
  } catch {
    throw new ToolError(`There is no directory "${project}" in ${root}.`);
  }
  if (!isInside(root, real)) {
    throw new ToolError(
        `"${project}" leads outside the project root, and is not read.`);
  }
  if (!fs.statSync(real).isDirectory()) {
    throw new ToolError(`"${project}" is not a directory.`);
  }
  return real;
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
export const getGrammar = ({root, project, path: filePath} = {}) => {
  const {dir, source, manifest} = loadGrammar(resolveProject(root, project));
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
export const findExamples = ({root, project, query, limit} = {}) => {
  const {dir, manifest} = loadGrammar(resolveProject(root, project));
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

// ------------------------------------------------------------- create app

// One directory name: no path, no leading dot or dash.
const APP_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

/**
 * Make a new application in a directory of its own under the root, or, when
 * the name is `.`, in the root itself, which must be empty. It is
 * `spyne-cli create-app`: without a site description it copies the template;
 * with one it asks the generator, once.
 */
export const createApp = async ({
  root, appName, template, designSystem, prompt, install, git,
} = {}) => {
  // `.` alone is the root itself; every other name is one new directory.
  const inRoot = appName === '.';
  if (!inRoot && (!APP_NAME.test(String(appName ?? '')) ||
      String(appName).includes('..'))) {
    throw new ToolError(
        `"${appName}" cannot be an app's directory. Use letters, digits, ` +
        'dots, dashes and underscores, starting with a letter or a digit, ' +
        'or "." for the root itself.');
  }
  const design = designSystem ?? 'default';
  if (!DESIGNS.some(({id}) => id === design)) {
    throw new ToolError(
        `"${designSystem}" is not a design system. Expected one of: ` +
        `${DESIGNS.map(({id}) => id).join(', ')}.`);
  }
  const sitePrompt = prompt === undefined ? '' : String(prompt).trim();

  const result = await scaffoldApp({
    appName,
    cwd: root,
    template: template ?? (design === 'default' ? undefined : 'shell'),
    material: design === 'material',
    carbon: design === 'carbon',
    bootstrap: design === 'bootstrap',
    ...(sitePrompt ? {prompt: sitePrompt} : {}),
    via: 'mcp',
    install: install !== false,
    git: git !== false,
  });

  if (!result.ok) {
    // The CLI's own error, as it is: a refusal by the generator or a reached
    // quota is not tried again.
    throw new ToolError(`${result.error.code}: ${result.error.message}`);
  }
  const {path: appPath, ...rest} = result;
  return {
    ...rest,
    path: appPath,
    project: path.relative(root, appPath) || '.',
  };
};

// ------------------------------------------------------------- run checks

const OUTPUT_CHARS = 4000;
const STEP_TIMEOUT_MS = 5 * 60 * 1000;

/** The checks, in the order they run, each by the npm script it is. */
export const CHECKS = [
  {id: 'grammar', script: 'test:grammar'},
  {id: 'conformance', script: 'test:conformance'},
  {id: 'lint', script: 'lint'},
  {id: 'build', script: 'build'},
  {id: 'static', script: 'build:static'},
];

const tail = (text) => {
  const trimmed = text.trim();
  return trimmed.length > OUTPUT_CHARS
      ? `[the last ${OUTPUT_CHARS} characters]\n${trimmed.slice(-OUTPUT_CHARS)}`
      : trimmed;
};

// A check is npm, which starts a shell, which starts the script: three
// processes. The check runs as the leader of a process group of its own so
// that stopping it stops all three; signalling npm alone leaves the script
// running with the output pipes open, and the check never ends.
const stopTree = (child, signal) => {
  try {
    if (process.platform === 'win32') child.kill(signal);
    else process.kill(-child.pid, signal);
  } catch {
    // Already gone.
  }
};

const npmRun = (script, cwd, timeoutMs) => new Promise((resolve) => {
  const child = spawn('npm', ['run', '--silent', script], {
    cwd,
    shell: false,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {...process.env, CI: '1', FORCE_COLOR: '0', NO_COLOR: '1'},
  });
  let output = '';
  let timedOut = false;
  let settled = false;
  const collect = (chunk) => { output += chunk; };
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  const timers = [];
  const done = (code, note = '') => {
    if (settled) return;
    settled = true;
    timers.forEach(clearTimeout);
    resolve({code, output: output + note});
  };
  const stopped = () =>
    done(-1, `\nStopped after ${timeoutMs / 1000} seconds.`);
  timers.push(setTimeout(() => {
    timedOut = true;
    stopTree(child, 'SIGTERM');
    // A script that ignores the first signal is killed, and the check ends
    // whether or not its pipes ever close.
    timers.push(setTimeout(() => stopTree(child, 'SIGKILL'), 2000));
    timers.push(setTimeout(stopped, 4000));
  }, timeoutMs));
  child.on('error', (err) => done(-1, `\n${err.message}`));
  child.on('close', (code) => (timedOut ? stopped() : done(code ?? -1)));
});

const readJson = (file) => {
  try {
    return JSON.parse(readText(file));
  } catch {
    return null;
  }
};

/** What the static build wrote, from the report it leaves at the root. */
const staticSummary = (project) => {
  const report = readJson(path.join(project, 'static-report.json'));
  if (!report || !Array.isArray(report.pages)) return {};
  return {
    routes: report.pages.map(({route, complete, gaps}) => ({
      route,
      complete: complete === true,
      ...(Array.isArray(gaps) && gaps.length ? {gaps} : {}),
    })),
  };
};

/**
 * Run a project's own checks and say which passed. Each is one of the
 * project's npm scripts; its output is returned as the script printed it.
 * The static build stands in for a visit to every route: it draws each page
 * and reports the ones it could not. It needs the site's address, and is
 * skipped, with the reason, in a project that has not set one.
 */
export const runChecks = async ({
  root, project, checks, timeoutMs = STEP_TIMEOUT_MS,
} = {}) => {
  const dir = resolveProject(root, project);
  const pkg = readJson(path.join(dir, 'package.json'));
  if (!pkg) {
    throw new ToolError(`${dir} has no package.json: it is not a project.`);
  }
  if (!fs.existsSync(path.join(dir, 'node_modules'))) {
    throw new ToolError(
        `${dir} has no node_modules. Run "npm install" in it first.`);
  }
  const wanted = checks?.length ? checks : CHECKS.map(({id}) => id);
  const unknown = wanted.find((id) => !CHECKS.some((c) => c.id === id));
  if (unknown) {
    throw new ToolError(
        `"${unknown}" is not a check. Expected any of: ` +
        `${CHECKS.map(({id}) => id).join(', ')}.`);
  }

  const model = readJson(
      path.join(dir, 'src', 'static', 'data', 'app.model.json'));
  const hasSiteUrl = Boolean(String(model?.site?.url ?? '').trim());
  // build:static runs the build first, so where both are wanted and the
  // static build can run, the build is not run a second time by itself.
  const staticRuns = wanted.includes('static') && hasSiteUrl &&
      Boolean(pkg.scripts?.['build:static']);

  const results = [];
  for (const check of CHECKS.filter(({id}) => wanted.includes(id))) {
    const skip = (reason) => results.push(
        {check: check.id, script: check.script, status: 'skipped', reason});
    if (!pkg.scripts?.[check.script]) {
      skip(`The project has no "${check.script}" script.`);
      continue;
    }
    if (check.id === 'build' && staticRuns) {
      skip('The static check runs the build.');
      continue;
    }
    if (check.id === 'static' && !hasSiteUrl) {
      skip('site.url is not set in src/static/data/app.model.json, and ' +
          'the static build needs it.');
      continue;
    }
    const {code, output} = await npmRun(check.script, dir, timeoutMs);
    results.push({
      check: check.id,
      script: check.script,
      status: code === 0 ? 'passed' : 'failed',
      ...(check.id === 'static' && code === 0 ? staticSummary(dir) : {}),
      output: tail(output),
    });
  }

  return {
    project: path.relative(root, dir) || '.',
    passed: results.every(({status}) => status !== 'failed') &&
        results.some(({status}) => status === 'passed'),
    checks: results,
  };
};
