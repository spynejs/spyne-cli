import {expect} from 'chai';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {execFileSync} from 'child_process';

import {
  applyProjectIdentity,
  createApp,
  detectSpyneProject,
  isCurrentDirName,
  BOOTSTRAP,
  CARBON,
  MATERIAL,
  repoFor,
  sanitizePackageName,
  TEMPLATES,
} from '../src/core/create-app.js';
import {
  designUnavailable,
  generatorRequestBody,
  clientName,
  viaFromEnv,
  GENERATOR_WAIT_MS,
  errorFor,
  summarizePhotos,
} from '../src/core/generate-app.js';
import {parseArgs} from '../src/cli/args.js';
import {
  designChoices,
  designFlags,
  designPrompt,
  renderAppResult,
  renderCommandHelp,
  renderPhotoCredit,
  selectSizing,
  templateChoices,
} from '../src/cli/render.js';
import {getCommand} from '../src/registry.js';

const makeTempTemplate = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spyne-cli-test-'));
  fs.mkdirSync(path.join(dir, 'src'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
    name: 'spyne-base-app',
    version: '1.0.0',
    repository: {type: 'git', url: 'https://github.com/spynejs/application-starter'},
    homepage: 'https://spynejs.com',
    dependencies: {spyne: '^0.26.6'},
  }, null, 2));
  fs.writeFileSync(path.join(dir, 'src', 'index.tmpl.html'),
      '<html><head><title>SpyneJS Starter</title></head><body></body></html>');
  return dir;
};

describe('package name sanitising', () => {

  it('should lowercase and dash-separate', () => {
    expect(sanitizePackageName('My Cool App')).to.equal('my-cool-app');
  });

  it('should strip characters npm will not accept', () => {
    expect(sanitizePackageName('My App!!! (v2)')).to.equal('my-app-v2');
  });

  it('should fall back when nothing usable remains', () => {
    expect(sanitizePackageName('!!!')).to.equal('my-spyne-app');
  });

});

describe('post-clone project identity', () => {

  let templateDir;

  beforeEach(() => { templateDir = makeTempTemplate(); });
  afterEach(() => fs.rmSync(templateDir, {recursive: true, force: true}));

  it('should rename the package and reset its version', () => {
    applyProjectIdentity(templateDir, 'My Shop');
    const pkg = JSON.parse(
        fs.readFileSync(path.join(templateDir, 'package.json'), 'utf-8'));

    expect(pkg.name).to.equal('my-shop');
    expect(pkg.version).to.equal('0.1.0');
  });

  it('should drop template repository metadata from the new app', () => {
    applyProjectIdentity(templateDir, 'my-shop');
    const pkg = JSON.parse(
        fs.readFileSync(path.join(templateDir, 'package.json'), 'utf-8'));

    expect(pkg.repository).to.equal(undefined);
    expect(pkg.homepage).to.equal(undefined);
  });

  it('should retitle index.tmpl.html', () => {
    applyProjectIdentity(templateDir, 'My Shop');
    const html = fs.readFileSync(
        path.join(templateDir, 'src', 'index.tmpl.html'), 'utf-8');

    expect(html).to.contain('<title>My Shop</title>');
    expect(html).to.not.contain('SpyneJS Starter');
  });

  it('should title a generated app with its site\'s name', () => {
    const dataDir = path.join(templateDir, 'src', 'static', 'data');
    fs.mkdirSync(dataDir, {recursive: true});
    fs.writeFileSync(path.join(dataDir, 'app.model.json'),
        JSON.stringify({uiProps: {appTitle: 'Spoke & Wrench'}}));
    applyProjectIdentity(templateDir, 'bike-shop', {generated: true});
    const html = fs.readFileSync(
        path.join(templateDir, 'src', 'index.tmpl.html'), 'utf-8');
    const pkg = JSON.parse(
        fs.readFileSync(path.join(templateDir, 'package.json'), 'utf-8'));

    expect(html).to.contain('<title>Spoke &amp; Wrench</title>');
    expect(pkg.name).to.equal('bike-shop');
  });

  it('should title a generated app by its folder when its model names no site', () => {
    applyProjectIdentity(templateDir, 'bike-shop', {generated: true});
    const html = fs.readFileSync(
        path.join(templateDir, 'src', 'index.tmpl.html'), 'utf-8');

    expect(html).to.contain('<title>bike-shop</title>');
  });

  it('should keep a cloned template\'s title the app\'s name', () => {
    const dataDir = path.join(templateDir, 'src', 'static', 'data');
    fs.mkdirSync(dataDir, {recursive: true});
    fs.writeFileSync(path.join(dataDir, 'app.model.json'),
        JSON.stringify({uiProps: {appTitle: 'Application Shell'}}));
    applyProjectIdentity(templateDir, 'My Shop');
    const html = fs.readFileSync(
        path.join(templateDir, 'src', 'index.tmpl.html'), 'utf-8');

    expect(html).to.contain('<title>My Shop</title>');
  });

  it('should not throw when a template omits index.tmpl.html', () => {
    fs.rmSync(path.join(templateDir, 'src', 'index.tmpl.html'));
    expect(() => applyProjectIdentity(templateDir, 'my-shop')).to.not.throw();
  });

});

describe('project detection', () => {

  it('should recognise a directory whose package.json depends on spyne', () => {
    const dir = makeTempTemplate();
    expect(detectSpyneProject(dir).isSpyneProject).to.be.true;
    fs.rmSync(dir, {recursive: true, force: true});
  });

  it('should not treat an unrelated directory as a spyne project', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-spyne-'));
    fs.writeFileSync(path.join(dir, 'package.json'),
        JSON.stringify({name: 'unrelated', dependencies: {react: '^19.0.0'}}));
    expect(detectSpyneProject(dir).isSpyneProject).to.be.false;
    fs.rmSync(dir, {recursive: true, force: true});
  });

});

describe('template repo resolution', () => {
  // Isolate from the ambient shell: a developer may export these overrides
  // (e.g. to a private fork), and repoFor() honours them before the defaults.
  const ENV_KEYS = ['SPYNE_CLI_STARTER_REPO', 'SPYNE_CLI_SHELL_REPO'];
  let saved;

  beforeEach(() => {
    saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
    ENV_KEYS.forEach((k) => delete process.env[k]);
  });

  afterEach(() => {
    ENV_KEYS.forEach((k) => {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    });
  });

  it('should default to the ratified spynejs repos', () => {
    expect(repoFor('starter')).to.equal(TEMPLATES.starter.repo);
    expect(repoFor('shell')).to.equal(TEMPLATES.shell.repo);
  });

  it('should honour a per-template env override', () => {
    process.env.SPYNE_CLI_STARTER_REPO = 'https://example.com/fork.git';
    expect(repoFor('starter')).to.equal('https://example.com/fork.git');
    expect(repoFor('shell')).to.equal(TEMPLATES.shell.repo);
  });

  it('should derive the env var name from the template key', () => {
    process.env.SPYNE_CLI_SHELL_REPO = 'https://example.com/shell.git';
    expect(repoFor('shell')).to.equal('https://example.com/shell.git');
    expect(repoFor('starter')).to.equal(TEMPLATES.starter.repo);
  });

  it('should point both templates at the spynejs application-* repos', () => {
    expect(TEMPLATES.starter.repo).
        to.equal('https://github.com/spynejs/application-starter.git');
    expect(TEMPLATES.shell.repo).
        to.equal('https://github.com/spynejs/application-shell.git');
  });

});

describe('select sizing', () => {

  let realRows;
  beforeEach(() => { realRows = Object.getOwnPropertyDescriptor(process.stdout, 'rows'); });
  afterEach(() => {
    if (realRows) Object.defineProperty(process.stdout, 'rows', realRows);
  });
  const setRows = (rows) =>
      Object.defineProperty(process.stdout, 'rows', {value: rows, configurable: true});

  it('should keep every choice visible when the terminal reports no height', () => {
    setRows(0);
    const {limit, rows} = selectSizing(5);
    expect(limit).to.equal(5);
    // enquirer clamps with Math.min(limit, rows); rows must clear the list.
    expect(Math.min(limit, rows)).to.equal(5);
  });

  it('should keep every choice visible in a very short pane', () => {
    setRows(3);
    const {limit, rows} = selectSizing(5);
    expect(Math.min(limit, rows)).to.equal(5);
  });

  it('should defer to a roomy terminal', () => {
    setRows(50);
    expect(selectSizing(5).rows).to.equal(50);
  });

});

describe('template picker choices', () => {

  it('should use the template key as the choice value, not the label', () => {
    // enquirer returns choice.name; if that were the label, createApp would
    // reject every interactive selection as an unknown template.
    templateChoices().forEach((choice) => {
      expect(TEMPLATES[choice.name], `choice "${choice.name}"`).to.not.equal(undefined);
    });
  });

  it('should offer both templates in the picker, shell first', () => {
    expect(templateChoices().map((ch) => ch.name)).
        to.eql(['shell', 'starter']);
  });

  it('should show a label and a description for each', () => {
    templateChoices().forEach((choice) => {
      expect(choice.message).to.be.a('string').and.not.be.empty;
      expect(choice.hint).to.be.a('string').and.not.be.empty;
    });
  });

  it('should resolve every offered choice through createApp validation', async () => {
    for (const choice of templateChoices()) {
      const result = await createApp({appName: '', template: choice.name});
      // Fails on the missing name, never on the template.
      expect(result.error.code).to.equal('MISSING_APP_NAME');
    }
  });

});

describe('createApp guards', () => {

  it('should require an app name', async () => {
    const result = await createApp({});
    expect(result.ok).to.be.false;
    expect(result.error.code).to.equal('MISSING_APP_NAME');
  });

  it('should reject an unknown template before touching the network', async () => {
    const result = await createApp({appName: 'x', template: 'nope'});
    expect(result.ok).to.be.false;
    expect(result.error.code).to.equal('UNKNOWN_TEMPLATE');
  });

  it('should refuse to overwrite an existing directory', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spyne-existing-'));
    const cwd = process.cwd();
    process.chdir(path.dirname(dir));

    const result = await createApp({appName: path.basename(dir)});

    process.chdir(cwd);
    fs.rmSync(dir, {recursive: true, force: true});

    expect(result.ok).to.be.false;
    expect(result.error.code).to.equal('DIRECTORY_EXISTS');
  });

});

describe('create-app in the current directory', () => {
  const made = [];
  let savedRepo;

  // A local git repository with a main branch, standing in for a template.
  const makeTemplateRepo = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spyne-tmpl-repo-'));
    made.push(dir);
    fs.mkdirSync(path.join(dir, 'src'));
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(
        {name: 'template', version: '9.9.9', repository: 'x'}));
    fs.writeFileSync(path.join(dir, 'src', 'index.tmpl.html'),
        '<title>Template</title>');
    fs.writeFileSync(path.join(dir, '.gitignore'), 'node_modules\n');
    const git = (...a) => execFileSync('git', a, {cwd: dir, stdio: 'ignore'});
    git('init', '--quiet', '--initial-branch=main');
    git('add', '-A');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.com',
        'commit', '--quiet', '-m', 'template');
    return dir;
  };

  const makeDir = (name) => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'spyne-inplace-'));
    made.push(parent);
    const dir = path.join(parent, name);
    fs.mkdirSync(dir);
    return dir;
  };

  beforeEach(() => {
    savedRepo = process.env.SPYNE_CLI_STARTER_REPO;
    process.env.SPYNE_CLI_STARTER_REPO = makeTemplateRepo();
  });

  afterEach(() => {
    if (savedRepo === undefined) delete process.env.SPYNE_CLI_STARTER_REPO;
    else process.env.SPYNE_CLI_STARTER_REPO = savedRepo;
    for (const dir of made.splice(0)) {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });

  it('should read . and ./ as the current directory, and nothing else', () => {
    expect(isCurrentDirName('.')).to.be.true;
    expect(isCurrentDirName('./')).to.be.true;
    expect(isCurrentDirName('my-app')).to.be.false;
    expect(isCurrentDirName('..')).to.be.false;
    expect(isCurrentDirName('./my-app')).to.be.false;
  });

  it('should create the app in an empty current directory, named after it', async () => {
    const dir = makeDir('Corner Bakery');

    const result = await createApp({appName: '.', cwd: dir,
      template: 'starter', install: false, git: false});

    expect(result.ok, JSON.stringify(result.error)).to.be.true;
    expect(result.path).to.equal(dir);
    expect(result.appName).to.equal('Corner Bakery');
    expect(result.nextSteps).to.deep.equal(['npm install', 'npm start']);
    const pkg = JSON.parse(
        fs.readFileSync(path.join(dir, 'package.json'), 'utf-8'));
    expect(pkg.name).to.equal('corner-bakery');
    expect(pkg.version).to.equal('0.1.0');
    expect(fs.readFileSync(path.join(dir, 'src', 'index.tmpl.html'), 'utf-8')).
        to.equal('<title>Corner Bakery</title>');
    expect(fs.existsSync(path.join(dir, '.gitignore'))).to.be.true;
    // neither the template's repository nor the staging directory is left
    expect(fs.existsSync(path.join(dir, '.git'))).to.be.false;
    expect(fs.readdirSync(dir).filter((e) => e.startsWith('.spyne-cli'))).
        to.deep.equal([]);
  });

  it('should keep a git repository the directory already has', async () => {
    const dir = makeDir('with-git');
    execFileSync('git', ['init', '--quiet'], {cwd: dir, stdio: 'ignore'});
    fs.writeFileSync(path.join(dir, '.git', 'mine'), 'kept');

    const result = await createApp({appName: '.', cwd: dir,
      template: 'starter', install: false, git: false});

    expect(result.ok, JSON.stringify(result.error)).to.be.true;
    expect(fs.readFileSync(path.join(dir, '.git', 'mine'), 'utf-8')).
        to.equal('kept');
    expect(fs.existsSync(path.join(dir, 'package.json'))).to.be.true;
  });

  it('should keep an agent tool\'s settings folder the directory already has', async () => {
    const dir = makeDir('with-agent-settings');
    for (const name of ['.kiro', '.claude', '.codex', '.cursor', '.vscode', '.idea']) {
      fs.mkdirSync(path.join(dir, name));
      fs.writeFileSync(path.join(dir, name, 'mine'), 'kept');
    }

    const result = await createApp({appName: '.', cwd: dir,
      template: 'starter', install: false, git: false});

    expect(result.ok, JSON.stringify(result.error)).to.be.true;
    expect(result.path).to.equal(dir);
    expect(fs.readFileSync(path.join(dir, '.kiro', 'mine'), 'utf-8')).
        to.equal('kept');
    expect(fs.readFileSync(path.join(dir, '.vscode', 'mine'), 'utf-8')).
        to.equal('kept');
    expect(fs.existsSync(path.join(dir, 'package.json'))).to.be.true;
  });

  it('should refuse a current directory that holds files, and change nothing', async () => {
    const dir = makeDir('busy');
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'mine');

    const result = await createApp({appName: '.', cwd: dir,
      template: 'starter', install: false, git: false});

    expect(result.ok).to.be.false;
    expect(result.error.code).to.equal('DIRECTORY_NOT_EMPTY');
    expect(result.error.message).to.include('notes.txt');
    expect(fs.readdirSync(dir)).to.deep.equal(['notes.txt']);
  });

  it('should leave the directory as it was when the clone fails', async () => {
    const dir = makeDir('no-template');
    process.env.SPYNE_CLI_STARTER_REPO = path.join(dir, '..', 'missing-repo');

    const result = await createApp({appName: '.', cwd: dir,
      template: 'starter', install: false, git: false});

    expect(result.ok).to.be.false;
    expect(result.error.code).to.equal('CLONE_FAILED');
    expect(fs.readdirSync(dir)).to.deep.equal([]);
  });

  it('should still say cd for an app made in a new directory', async () => {
    const dir = makeDir('parent');

    const result = await createApp({appName: 'child', cwd: dir,
      template: 'starter', install: false, git: false});

    expect(result.ok, JSON.stringify(result.error)).to.be.true;
    expect(result.path).to.equal(path.join(dir, 'child'));
    expect(result.nextSteps[0]).to.equal('cd child');
  });

});

describe('generated photo credit', () => {

  const manifest = [
    {pageId: 'home', status: 'resolved', provider: 'pexels', file: 'imgs/pexels-1.jpeg'},
    {pageId: 'shop', status: 'resolved', provider: 'pexels', file: 'imgs/pexels-2.jpeg'},
    {pageId: 'about', status: 'fallback', file: 'imgs/placeholder-solid.svg'},
  ];

  it('should count only photos that were resolved and shipped', () => {
    const photos = summarizePhotos(manifest);
    expect(photos.provider).to.equal('pexels');
    expect(photos.count).to.equal(2);
    expect(photos.url).to.equal('https://www.pexels.com');
    expect(photos.licenseUrl).to.equal('https://www.pexels.com/license/');
  });

  it('should report nothing when no photo was shipped', () => {
    expect(summarizePhotos([{status: 'fallback'}, {status: 'deferred'}])).to.equal(null);
    expect(summarizePhotos([])).to.equal(null);
    expect(summarizePhotos(undefined)).to.equal(null);
  });

  it('should ignore providers it cannot credit', () => {
    expect(summarizePhotos([{status: 'resolved', provider: 'mystery'}])).to.equal(null);
  });

  it('should print the provider credit and license link for a generated app', () => {
    const output = renderAppResult({
      appName: 'demo', path: '/tmp/demo', template: 'shell', generated: true,
      appId: 'abc', photos: summarizePhotos(manifest), nextSteps: ['cd demo'],
    });
    expect(output).to.include('Photos provided by Pexels (https://www.pexels.com)');
    expect(output).to.include('https://www.pexels.com/license/');
    expect(output).to.include('GETTING-STARTED.md');
  });

  it('should print no credit when the app shipped no provider photos', () => {
    expect(renderPhotoCredit(null)).to.eql([]);
    const output = renderAppResult({
      appName: 'demo', path: '/tmp/demo', template: 'shell', nextSteps: ['cd demo'],
    });
    expect(output).to.not.include('Pexels');
  });
});

describe('Material Design, the shell template in another design', () => {
  // Same isolation as the template repos: a developer may export the override.
  const ENV_KEYS = [
    'SPYNE_CLI_STARTER_REPO',
    'SPYNE_CLI_SHELL_REPO',
    'SPYNE_CLI_SHELL_MATERIAL_REPO',
  ];
  let saved;

  beforeEach(() => {
    saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
    ENV_KEYS.forEach((k) => delete process.env[k]);
  });

  afterEach(() => {
    ENV_KEYS.forEach((k) => {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    });
  });

  it('should clone the Material repo for the shell template when asked', () => {
    expect(MATERIAL.repo).
        to.equal('https://github.com/spynejs/application-shell-material.git');
    expect(repoFor('shell', {material: true})).to.equal(MATERIAL.repo);
  });

  it('should leave the shell template alone when not asked', () => {
    expect(repoFor('shell')).to.equal(TEMPLATES.shell.repo);
    expect(repoFor('shell', {material: false})).to.equal(TEMPLATES.shell.repo);
  });

  it('should have an env override of its own, apart from the shell\'s', () => {
    process.env.SPYNE_CLI_SHELL_MATERIAL_REPO = 'https://example.com/material.git';
    process.env.SPYNE_CLI_SHELL_REPO = 'https://example.com/shell.git';
    expect(repoFor('shell', {material: true})).
        to.equal('https://example.com/material.git');
    expect(repoFor('shell')).to.equal('https://example.com/shell.git');
  });

  it('should not exist for the starter template', async () => {
    expect(repoFor('starter', {material: true})).
        to.equal(TEMPLATES.starter.repo);

    // Rejected before the network is touched.
    const result = await createApp({
      appName: `spyne-cli-test-no-such-dir-${Date.now()}`,
      template: 'starter',
      material: true,
      install: false,
      git: false,
    });
    expect(result.ok).to.equal(false);
    expect(result.error.code).to.equal('MATERIAL_UNSUPPORTED');
  });

  it('should be a flag that is off unless given', () => {
    const off = parseArgs(['create-app', 'my-app']);
    expect(off.args.material).to.equal(false);
    expect(off.provided.has('material')).to.equal(false);

    const on = parseArgs(['create-app', 'my-app', '--material']);
    expect(on.args.material).to.equal(true);
    expect(on.provided.has('material')).to.equal(true);
    expect(on.errors).to.eql([]);
  });

  it('should be the second of a list of designs, the shell\'s own first', () => {
    const question = designPrompt();
    expect(question.type).to.equal('select');
    expect(question.name).to.equal('design');
    expect(question.initial).to.equal(0);
    expect(question.choices.map((choice) => choice.name)).
        to.eql(['default', 'material', 'carbon', 'bootstrap']);

    expect(question.message).to.contain('Choose a design system');

    // the shell's own design says nothing more; the other two say what they
    // are based on, in the same words
    const [own, material, carbon] = designChoices();
    expect(own.message).to.contain('Default');
    expect(own).to.not.have.property('hint');
    expect(material.message).to.contain('Material Design 3');
    expect(material.hint).
        to.contain('based on Google\'s open-source design system');
    expect(carbon.message).to.contain('Carbon');
    expect(carbon.hint).
        to.contain('based on IBM\'s open-source design system');
  });

  it('should turn a chosen design into the flags createApp reads', () => {
    expect(designFlags('default')).to.eql({material: false, carbon: false, bootstrap: false});
    expect(designFlags('material')).to.eql({material: true, carbon: false, bootstrap: false});
    expect(designFlags('carbon')).to.eql({material: false, carbon: true, bootstrap: false});
    // no answer, or one that is no design, is the shell's own
    expect(designFlags()).to.eql({material: false, carbon: false, bootstrap: false});
    expect(designFlags('other')).to.eql({material: false, carbon: false, bootstrap: false});
  });

  it('should be listed in the command help', () => {
    expect(renderCommandHelp(getCommand('create-app'))).to.contain('--material');
  });

  it('should send the generator its design only when asked', () => {
    expect(generatorRequestBody({sitePrompt: 'a bakery'}).options).
        to.not.have.property('design');
    expect(generatorRequestBody({sitePrompt: 'a bakery', material: true}).
        options.design).to.equal('material');
  });

  it('should tell the user why a description was refused', () => {
    const large = errorFor(422, {reason: 'too_large'});
    expect(large.code).to.equal('GENERATION_INVALID');
    expect(large.message).to.contain('fewer pages');
    expect(errorFor(422, {reason: 'not_a_site'}).message).
        to.contain('description of a website');
    expect(errorFor(422, {reason: 'timed_out'}).message).
        to.contain('ran out of time');
    // A generator that gives no reason, or one not known here, is answered
    // as an invalid site: try again.
    for (const body of [{}, undefined, {reason: 'something-new'}]) {
      const refusal = errorFor(422, body);
      expect(refusal.reason).to.equal('invalid');
      expect(refusal.message).to.contain('Try again');
    }
    // Other statuses are as they were.
    expect(errorFor(429, {}).code).to.equal('RATE_LIMITED');
  });

  it('should name itself and its entry point to the generator, and nothing else', () => {
    const {client} = generatorRequestBody({sitePrompt: 'a bakery'}).options;
    expect(client).to.match(/^spyne-cli\/\d+\.\d+\.\d+ cli$/);
    expect(generatorRequestBody({sitePrompt: 'a bakery', via: 'mcp'}).
        options.client).to.match(/ mcp$/);
    expect(clientName('create-spyne')).to.match(/ create-spyne$/);
    // an entry point it does not know is the command line
    expect(clientName('Cursor on a laptop')).to.match(/ cli$/);
    expect(Object.keys(generatorRequestBody({sitePrompt: 'a bakery'}).options).
        sort()).to.eql(['client', 'waitMs']);
  });

  it('should take create-spyne\'s word for the entry point from the environment', () => {
    const before = process.env.SPYNE_CLI_VIA;
    try {
      delete process.env.SPYNE_CLI_VIA;
      expect(viaFromEnv()).to.equal('cli');
      process.env.SPYNE_CLI_VIA = 'create-spyne';
      expect(viaFromEnv()).to.equal('create-spyne');
      process.env.SPYNE_CLI_VIA = 'mcp; anything';
      expect(viaFromEnv()).to.equal('cli');
    } finally {
      if (before === undefined) delete process.env.SPYNE_CLI_VIA;
      else process.env.SPYNE_CLI_VIA = before;
    }
  });

  it('should tell the generator how long it will wait', () => {
    // The generator ends a generation inside the wait it is told, and takes a
    // client that says nothing to wait 120 s. So the number sent is the very
    // one the request is given up at.
    for (const material of [false, true]) {
      const body = generatorRequestBody({sitePrompt: 'a bakery', material});
      expect(body.prompt).to.equal('a bakery');
      expect(body.options.waitMs).to.equal(GENERATOR_WAIT_MS);
    }
    expect(GENERATOR_WAIT_MS).to.be.above(120000);
  });

  it('should say which design the app was created in', () => {
    const base = {
      appName: 'my-app', path: '/tmp/my-app', template: 'shell', nextSteps: [],
    };
    expect(renderAppResult({...base, design: 'material'})).
        to.contain('Design: Material Design 3');
    expect(renderAppResult(base)).to.not.contain('Design:');
  });

});

describe('Carbon-based, the shell template in a third design', () => {
  // Same isolation as the template repos: a developer may export the override.
  const ENV_KEYS = [
    'SPYNE_CLI_STARTER_REPO',
    'SPYNE_CLI_SHELL_REPO',
    'SPYNE_CLI_SHELL_MATERIAL_REPO',
    'SPYNE_CLI_SHELL_CARBON_REPO',
  ];
  let saved;

  beforeEach(() => {
    saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
    ENV_KEYS.forEach((k) => delete process.env[k]);
  });

  afterEach(() => {
    ENV_KEYS.forEach((k) => {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    });
  });

  it('should clone the templates repo for the shell template when asked', () => {
    expect(CARBON.repo).
        to.equal('https://github.com/spynejs/application-shell-templates.git');
    expect(CARBON.template).to.equal('shell');
    expect(repoFor('shell', {carbon: true})).to.equal(CARBON.repo);
    // Unless asked, the shell is the shell, and Material is Material.
    expect(repoFor('shell')).to.equal(TEMPLATES.shell.repo);
    expect(repoFor('shell', {carbon: false})).to.equal(TEMPLATES.shell.repo);
    expect(repoFor('shell', {material: true})).to.equal(MATERIAL.repo);
  });

  it('should honor an env override of its repo', () => {
    process.env.SPYNE_CLI_SHELL_CARBON_REPO = 'https://example.com/carbon.git';
    process.env.SPYNE_CLI_SHELL_REPO = 'https://example.com/shell.git';
    expect(repoFor('shell', {carbon: true})).
        to.equal('https://example.com/carbon.git');
    expect(repoFor('shell')).to.equal('https://example.com/shell.git');
  });

  it('should not exist for the starter template', async () => {
    expect(repoFor('starter', {carbon: true})).
        to.equal(TEMPLATES.starter.repo);

    // Rejected before the network is touched.
    const result = await createApp({
      appName: `spyne-cli-test-no-such-dir-${Date.now()}`,
      template: 'starter',
      carbon: true,
      install: false,
      git: false,
    });
    expect(result.ok).to.equal(false);
    expect(result.error.code).to.equal('CARBON_UNSUPPORTED');
  });

  it('should not be combined with Material Design', async () => {
    // Rejected before the network is touched.
    const result = await createApp({
      appName: `spyne-cli-test-no-such-dir-${Date.now()}`,
      template: 'shell',
      material: true,
      carbon: true,
      install: false,
      git: false,
    });
    expect(result.ok).to.equal(false);
    expect(result.error.code).to.equal('DESIGN_CONFLICT');
    expect(result.error.message).to.contain('--material or --carbon');
  });

  it('should be a flag that is off unless given', () => {
    const off = parseArgs(['create-app', 'my-app']);
    expect(off.args.carbon).to.equal(false);
    expect(off.provided.has('carbon')).to.equal(false);

    const on = parseArgs(
        ['create-app', 'my-app', '--template', 'shell', '--carbon']);
    expect(on.args.carbon).to.equal(true);
    expect(on.args.template).to.equal('shell');
    expect(on.provided.has('carbon')).to.equal(true);
    expect(on.provided.has('material')).to.equal(false);
    expect(on.errors).to.eql([]);
  });

  it('should be listed in the command help', () => {
    expect(renderCommandHelp(getCommand('create-app'))).to.contain('--carbon');
  });

  it('should send the generator its design only when asked', () => {
    expect(generatorRequestBody({sitePrompt: 'a bakery'}).options).
        to.not.have.property('design');
    const body = generatorRequestBody({sitePrompt: 'a bakery', carbon: true});
    expect(body.options.design).to.equal('carbon');
    expect(body.options.waitMs).to.equal(GENERATOR_WAIT_MS);
  });

  it('should say which design the app was created in', () => {
    const base = {
      appName: 'my-app', path: '/tmp/my-app', template: 'shell', nextSteps: [],
    };
    expect(renderAppResult({...base, design: 'carbon'})).
        to.contain('Design: Carbon-based');
  });

});

describe('Bootstrap, the shell template in a fourth design', () => {
  const ENV_KEYS = [
    'SPYNE_CLI_SHELL_REPO',
    'SPYNE_CLI_SHELL_MATERIAL_REPO',
    'SPYNE_CLI_SHELL_CARBON_REPO',
    'SPYNE_CLI_SHELL_BOOTSTRAP_REPO',
  ];
  let saved;

  beforeEach(() => {
    saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
    ENV_KEYS.forEach((k) => delete process.env[k]);
  });

  afterEach(() => {
    ENV_KEYS.forEach((k) => {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    });
  });

  const rejected = (args) => createApp({
    appName: `spyne-cli-test-no-such-dir-${Date.now()}`,
    install: false,
    git: false,
    ...args,
  });

  it('should clone the Bootstrap repo for the shell template when asked', () => {
    expect(BOOTSTRAP.repo).
        to.equal('https://github.com/spynejs/application-shell-bootstrap.git');
    expect(BOOTSTRAP.template).to.equal('shell');
    expect(repoFor('shell', {bootstrap: true})).to.equal(BOOTSTRAP.repo);
    // Unless asked, each of the others is itself.
    expect(repoFor('shell')).to.equal(TEMPLATES.shell.repo);
    expect(repoFor('shell', {material: true})).to.equal(MATERIAL.repo);
    expect(repoFor('shell', {carbon: true})).to.equal(CARBON.repo);
  });

  it('should honor an env override of its repo', () => {
    process.env.SPYNE_CLI_SHELL_BOOTSTRAP_REPO = 'https://example.com/bs.git';
    expect(repoFor('shell', {bootstrap: true})).
        to.equal('https://example.com/bs.git');
    expect(repoFor('shell')).to.equal(TEMPLATES.shell.repo);
  });

  it('should not exist for the starter template', async () => {
    expect(repoFor('starter', {bootstrap: true})).
        to.equal(TEMPLATES.starter.repo);
    // Rejected before the network is touched.
    const result = await rejected({template: 'starter', bootstrap: true});
    expect(result.ok).to.equal(false);
    expect(result.error.code).to.equal('BOOTSTRAP_UNSUPPORTED');
  });

  it('should not be combined with another design', async () => {
    for (const other of ['material', 'carbon']) {
      const result = await rejected(
          {template: 'shell', bootstrap: true, [other]: true});
      expect(result.ok).to.equal(false);
      expect(result.error.code).to.equal('DESIGN_CONFLICT');
      expect(result.error.message).to.contain('--bootstrap');
    }
  });

  it('should send its design with a site description', () => {
    expect(generatorRequestBody({sitePrompt: 'a bakery', bootstrap: true}).
        options.design).to.equal('bootstrap');
    expect(generatorRequestBody({sitePrompt: 'a bakery'}).options).
        to.not.have.property('design');
  });

  it('should say so when the generator built another design', () => {
    const error = designUnavailable('bootstrap', 'shell');
    expect(error.code).to.equal('GENERATION_DESIGN_UNAVAILABLE');
    expect(error.message).to.contain('"bootstrap"');
    expect(error.message).to.contain('"shell"');
  });

  it('should be a flag that is off unless given', () => {
    const off = parseArgs(['create-app', 'my-app']);
    expect(off.args.bootstrap).to.equal(false);
    expect(off.provided.has('bootstrap')).to.equal(false);

    const on = parseArgs(['create-app', 'my-app', '--bootstrap']);
    expect(on.args.bootstrap).to.equal(true);
    expect(on.provided.has('bootstrap')).to.equal(true);
    expect(on.errors).to.eql([]);
  });

  it('should be the fourth of the designs offered', () => {
    const choices = designChoices();
    expect(choices.map((choice) => choice.name)[3]).to.equal('bootstrap');
    expect(choices[3].message).to.contain('Bootstrap 5');
    expect(designFlags('bootstrap')).
        to.eql({material: false, carbon: false, bootstrap: true});
  });

  it('should be listed in the command help, and named in the result', () => {
    expect(renderCommandHelp(getCommand('create-app'))).
        to.contain('--bootstrap');
    const base = {
      appName: 'a', path: '/tmp/a', template: 'shell', nextSteps: [],
    };
    expect(renderAppResult({...base, design: 'bootstrap'})).
        to.contain('Design: Bootstrap 5');
  });
});
