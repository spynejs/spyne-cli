// Core app scaffolding. No terminal output — callers pass an optional
// onProgress callback and render however they like.

import fs from 'fs';
import path from 'path';
import {spawn} from 'child_process';
import { simpleGit } from 'simple-git';
import {fetchGeneratedApp, viaFromEnv} from './generate-app.js';

// Template keys mirror the distinguishing suffix of their repo names:
// spynejs/application-starter and spynejs/application-shell.
export const TEMPLATES = {
  shell: {
    value: 'shell',
    label: 'Application Shell',
    description: 'pages, navigation, and UI components built in',
    repo: 'https://github.com/spynejs/application-shell.git',
  },
  starter: {
    value: 'starter',
    label: 'Application Starter',
    description: 'minimal: index.js + a hello-world view',
    repo: 'https://github.com/spynejs/application-starter.git',
  },
};

/**
 * Material Design is the shell template drawn in Material Design 3:
 * the same pages, navigation, and content keys, and the generator builds it
 * from a site description as it builds the shell. So it is a choice within the
 * shell template (`--material`), not a third template, and a site description
 * works with it.
 */
export const MATERIAL = {
  template: 'shell',
  label: 'Material Design 3',
  repo: 'https://github.com/spynejs/application-shell-material.git',
};

/**
 * Carbon-based is the shell template drawn by a theme in the manner of IBM's
 * Carbon Design System: spynejs/application-shell-templates, whose default
 * theme it is. Like Material Design it is a choice within the shell template
 * (`--carbon`), with the same pages, navigation, and content keys, and the
 * generator builds it from a site description. The shell's follow-up question
 * offers it, third in its list of designs.
 */
export const CARBON = {
  template: 'shell',
  label: 'Carbon-based',
  repo: 'https://github.com/spynejs/application-shell-templates.git',
};

/**
 * Bootstrap is the shell template written in Bootstrap's classes, with
 * Bootstrap's own CSS and what its components do rebuilt in SpyneJS:
 * spynejs/application-shell-bootstrap. Like the other two it is a choice
 * within the shell template (`--bootstrap`), fourth in the shell's list of
 * designs, and the generator builds it from a site description.
 */
export const BOOTSTRAP = {
  template: 'shell',
  label: 'Bootstrap 5',
  repo: 'https://github.com/spynejs/application-shell-bootstrap.git',
};

// Accepted silently; only the canonical values are documented.
const TEMPLATE_ALIASES = {
  'app-shell': 'shell',
  'application-shell': 'shell',
  'application-starter': 'starter',
};

export const DEFAULT_TEMPLATE = 'shell';

export const resolveTemplate = (name) => {
  if (!name) return DEFAULT_TEMPLATE;
  const key = String(name).toLowerCase();
  return TEMPLATE_ALIASES[key] || key;
};

/**
 * Clone URL for a template. An env override lets a fork — or this repo before
 * the templates are published — scaffold from somewhere else. Read at call
 * time so it is settable per invocation.
 *
 *   SPYNE_CLI_STARTER_REPO, SPYNE_CLI_SHELL_REPO, SPYNE_CLI_SHELL_MATERIAL_REPO,
 *   SPYNE_CLI_SHELL_CARBON_REPO, SPYNE_CLI_SHELL_BOOTSTRAP_REPO
 *
 * `material` selects the shell template's Material Design repository,
 * `carbon` its Carbon-based one, and `bootstrap` its Bootstrap one.
 */
export const repoFor = (templateKey,
    {material = false, carbon = false, bootstrap = false} = {}) => {
  if (bootstrap && templateKey === BOOTSTRAP.template) {
    return process.env.SPYNE_CLI_SHELL_BOOTSTRAP_REPO || BOOTSTRAP.repo;
  }
  if (material && templateKey === MATERIAL.template) {
    return process.env.SPYNE_CLI_SHELL_MATERIAL_REPO || MATERIAL.repo;
  }
  if (carbon && templateKey === CARBON.template) {
    return process.env.SPYNE_CLI_SHELL_CARBON_REPO || CARBON.repo;
  }
  const envKey = `SPYNE_CLI_${templateKey.toUpperCase().replace(/-/g, '_')}_REPO`;
  return process.env[envKey] || TEMPLATES[templateKey].repo;
};

export const sanitizePackageName = (appName) => String(appName).
    toLowerCase().
    replace(/\s+/g, '-').
    replace(/[^a-z0-9\-_.]/g, '') || 'my-spyne-app';

const run = (command, args, cwd) => new Promise((resolve) => {
  const child = spawn(command, args, {cwd, stdio: 'ignore', shell: false});
  child.on('close', (code) => resolve(code));
  child.on('error', () => resolve(-1));
});

const escapeHtml = (text) => String(text).
    replace(/&/g, '&amp;').
    replace(/</g, '&lt;').
    replace(/>/g, '&gt;');

/**
 * The name a generated site was given, as its model holds it. A generated
 * app's title is that name, not the folder the app was made in: the title is
 * what a browser tab, a search result and a shared link show.
 */
const generatedSiteName = (targetDir) => {
  const modelPath = path.join(
      targetDir, 'src', 'static', 'data', 'app.model.json');
  try {
    const model = JSON.parse(fs.readFileSync(modelPath, 'utf-8'));
    const name = model?.uiProps?.appTitle ?? model?.text?.header;
    return typeof name === 'string' && name.trim() !== '' ? name.trim() : null;
  } catch {
    return null;
  }
};

const updateIndexTitle = (targetDir, title) => {
  const indexFilePath = path.join(targetDir, 'src', 'index.tmpl.html');
  if (!fs.existsSync(indexFilePath)) return;
  const content = fs.readFileSync(indexFilePath, 'utf-8');
  // a function, so that a `$` in a name is not read as a replacement pattern
  fs.writeFileSync(indexFilePath,
      content.replace(/<title>.*<\/title>/,
          () => `<title>${escapeHtml(title)}</title>`),
      'utf-8');
};

const updatePackageName = (targetDir, appName) => {
  const pkgPath = path.join(targetDir, 'package.json');
  if (!fs.existsSync(pkgPath)) return;
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
  pkg.name = sanitizePackageName(appName);
  pkg.version = '0.1.0';
  delete pkg.repository;
  delete pkg.homepage;
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf-8');
};

/**
 * Rebrand a freshly cloned template as the user's app. Exported so the
 * post-clone pipeline is testable without reaching the network.
 */
export const applyProjectIdentity = (
    targetDir, appName, {generated = false} = {}) => {
  const siteName = generated ? generatedSiteName(targetDir) : null;
  updateIndexTitle(targetDir, siteName ?? appName);
  updatePackageName(targetDir, appName);
};

/**
 * Detect whether cwd (or an ancestor) looks like a SpyneJS project.
 * Used to guard `create-app` inside a project and module generation outside one.
 */
export const detectSpyneProject = (startDir = process.cwd()) => {
  let dir = path.resolve(startDir);
  while (true) {
    const pkgPath = path.join(dir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        const deps = {...pkg.dependencies, ...pkg.devDependencies};
        if (deps && deps.spyne) return {isSpyneProject: true, root: dir};
      } catch {
        // unreadable package.json — keep walking up
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) return {isSpyneProject: false, root: null};
    dir = parent;
  }
};

// What a folder may already hold and still count as empty for `create-app .`:
// a git repository of the user's own, the file macOS leaves in folders, and the
// settings folders that agent tools and editors keep in a workspace. No
// template ships any of these, so nothing of the user's is overwritten.
const IGNORED_IN_EMPTY_DIR = new Set(['.git', '.DS_Store',
  '.kiro', '.claude', '.codex', '.cursor', '.vscode', '.idea']);

/**
 * Whether the app name asks for the working directory itself (`.` or `./`),
 * not a new directory inside it.
 */
export const isCurrentDirName = (appName) =>
  path.normalize(String(appName).trim() || 'x').replace(/[\\/]+$/, '') === '.';

/** Entries in a directory that stop an app from being created in it. */
export const blockingEntries = (dir) =>
  fs.readdirSync(dir).filter((entry) => !IGNORED_IN_EMPTY_DIR.has(entry));

// Move everything a staging directory holds up into its parent, then remove it.
const moveContentsUp = (stagingDir, targetDir) => {
  for (const entry of fs.readdirSync(stagingDir)) {
    fs.renameSync(path.join(stagingDir, entry), path.join(targetDir, entry));
  }
  fs.rmdirSync(stagingDir);
};

/**
 * Create a new SpyneJS application.
 *
 * @param {Object} args
 * @param {string} args.appName a new directory's name, or `.` for the working directory, which must be empty
 * @param {string} [args.template] 'starter' | 'shell'
 * @param {boolean} [args.material] shell template in Material Design (default false)
 * @param {boolean} [args.carbon] shell template in the Carbon-based design (default false)
 * @param {boolean} [args.bootstrap] shell template in Bootstrap (default false)
 * @param {boolean} [args.install] install dependencies (default true)
 * @param {boolean} [args.git] initialise a fresh git repo (default true)
 * @param {string} [args.cwd] the directory the app's own is made in (default: the working directory)
 * @param {Function} [args.onProgress] ({step, status, message}) => void
 * @param {string} [args.via] the entry point named to the generator: 'cli' | 'mcp' | 'create-spyne'
 * @returns {Promise<Object>} structured result
 */
export async function createApp(args = {}) {
  const {appName, onProgress = () => {}} = args;
  const install = args.install !== false;
  const initGit = args.git !== false;

  if (!appName) {
    return {
      ok: false,
      error: {code: 'MISSING_APP_NAME', message: 'An app name is required.'},
    };
  }

  const templateKey = resolveTemplate(args.template);
  const template = TEMPLATES[templateKey];

  if (!template) {
    return {
      ok: false,
      error: {
        code: 'UNKNOWN_TEMPLATE',
        message: `Unknown template "${args.template}". Expected one of: ${Object.keys(
            TEMPLATES).join(', ')}.`,
      },
    };
  }

  const baseDir = path.resolve(args.cwd ?? process.cwd());
  // `.` makes the app in the working directory itself, named after it.
  const inPlace = isCurrentDirName(appName);
  const targetDir = inPlace ? baseDir : path.resolve(baseDir, appName);
  const projectName = inPlace ? path.basename(targetDir) : appName;

  if (inPlace) {
    const blocking = fs.existsSync(targetDir) ? blockingEntries(targetDir) : [];
    if (blocking.length) {
      return {
        ok: false,
        error: {
          code: 'DIRECTORY_NOT_EMPTY',
          message: `${targetDir} is not empty (${blocking.slice(0, 3).join(', ')}` +
              `${blocking.length > 3 ? ', ...' : ''}). ` +
              'Empty it, or give a name to create the app in a new directory.',
        },
        path: targetDir,
      };
    }
  } else if (fs.existsSync(targetDir)) {
    return {
      ok: false,
      error: {
        code: 'DIRECTORY_EXISTS',
        message: `${targetDir} already exists.`,
      },
      path: targetDir,
    };
  }

  // A site description routes the shell template through the AI generator
  // instead of a plain clone; everything after acquisition is shared.
  const sitePrompt = args.prompt && String(args.prompt).trim();
  if (sitePrompt && templateKey !== 'shell') {
    return {
      ok: false,
      error: {
        code: 'PROMPT_UNSUPPORTED',
        message: 'A site description generates from the shell template. ' +
            'Use --template shell (or drop --prompt).',
      },
    };
  }

  const material = args.material === true;
  if (material && templateKey !== MATERIAL.template) {
    return {
      ok: false,
      error: {
        code: 'MATERIAL_UNSUPPORTED',
        message: 'Material Design is the shell template in another design. ' +
            'Use --template shell (or drop --material).',
      },
    };
  }

  const carbon = args.carbon === true;
  if (carbon && templateKey !== CARBON.template) {
    return {
      ok: false,
      error: {
        code: 'CARBON_UNSUPPORTED',
        message: 'Carbon-based is the shell template in another design. ' +
            'Use --template shell (or drop --carbon).',
      },
    };
  }
  const bootstrap = args.bootstrap === true;
  if (bootstrap && templateKey !== BOOTSTRAP.template) {
    return {
      ok: false,
      error: {
        code: 'BOOTSTRAP_UNSUPPORTED',
        message: 'Bootstrap is the shell template in another design. ' +
            'Use --template shell (or drop --bootstrap).',
      },
    };
  }
  if ([material, carbon, bootstrap].filter(Boolean).length > 1) {
    return {
      ok: false,
      error: {
        code: 'DESIGN_CONFLICT',
        message: 'Material Design, Carbon-based and Bootstrap are designs ' +
            'of the shell template. Use --material or --carbon or ' +
            '--bootstrap, not more than one.',
      },
    };
  }
  const repo = repoFor(templateKey, {material, carbon, bootstrap});
  let generated;

  if (sitePrompt) {
    generated = await fetchGeneratedApp(
        {sitePrompt, targetDir, onProgress, material, carbon, bootstrap,
          via: args.via ?? viaFromEnv()});
    if (!generated.ok) return generated;
  } else {
    onProgress({step: 'clone', status: 'start', message: 'Cloning template...'});
    // git clones only into a directory that does not exist or is wholly empty,
    // and the working directory may hold a .git of the user's own. So an
    // in-place app is cloned into a staging directory inside it and moved up.
    const cloneDir = inPlace
        ? path.join(targetDir, `.spyne-cli-staging-${process.pid}`)
        : targetDir;
    try {
      if (inPlace) fs.mkdirSync(targetDir, {recursive: true});
      await simpleGit().clone(repo, cloneDir,
          ['--branch=main', '--single-branch', '--depth=1']);
      onProgress({step: 'clone', status: 'success', message: 'Template cloned.'});
    } catch (err) {
      onProgress({step: 'clone', status: 'fail', message: 'Clone failed.'});
      if (inPlace) fs.rmSync(cloneDir, {recursive: true, force: true});
      return {
        ok: false,
        error: {
          code: 'CLONE_FAILED',
          message: `Could not clone ${repo}: ${err.message}`,
        },
      };
    }

    // No .git leakage from the template repo.
    fs.rmSync(path.join(cloneDir, '.git'), {recursive: true, force: true});
    if (inPlace) moveContentsUp(cloneDir, targetDir);
  }

  applyProjectIdentity(targetDir, projectName, {generated: Boolean(generated)});

  let gitInitialized = false;
  if (initGit) {
    onProgress({step: 'git', status: 'start', message: 'Initialising git...'});
    gitInitialized = await run('git', ['init', '--quiet'], targetDir) === 0;
    onProgress({
      step: 'git',
      status: gitInitialized ? 'success' : 'skip',
      message: gitInitialized ? 'Git repository initialised.' : 'Skipped git init.',
    });
  }

  let dependenciesInstalled = false;
  if (install) {
    onProgress({
      step: 'install',
      status: 'start',
      message: 'Installing dependencies...',
    });
    dependenciesInstalled =
        await run('npm', ['install', '--silent'], targetDir) === 0;
    onProgress({
      step: 'install',
      status: dependenciesInstalled ? 'success' : 'fail',
      message: dependenciesInstalled
          ? 'Dependencies installed.'
          : 'Dependency install failed — run npm install manually.',
    });
  }

  return {
    ok: true,
    appName: projectName,
    path: targetDir,
    template: templateKey,
    ...(material ? {design: 'material'} : {}),
    ...(carbon ? {design: 'carbon'} : {}),
    ...(bootstrap ? {design: 'bootstrap'} : {}),
    ...(generated
        ? {
          generated: true,
          appId: generated.appId,
          ...(generated.photos ? {photos: generated.photos} : {}),
        }
        : {templateRepo: repo}),
    gitInitialized,
    dependenciesInstalled,
    nextSteps: [
      ...(inPlace ? [] : [`cd ${appName}`]),
      ...(dependenciesInstalled ? [] : ['npm install']),
      'npm start',
      ...(generated ? ['see GETTING-STARTED.md for the CMS + AI editing'] : []),
    ],
  };
}
