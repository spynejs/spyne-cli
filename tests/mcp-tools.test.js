import {expect} from 'chai';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {execFileSync} from 'child_process';
import {
  createApp,
  findExamples,
  getGrammar,
  listComponents,
  listDesignSystems,
  locateGrammar,
  parseReference,
  rank,
  resolveProject,
  resolveRoot,
  runChecks,
  searchDocs,
  ToolError,
} from '../src/mcp/tools.js';
import {createServer, serverInstructions, toolDefinitions} from
  '../src/mcp/server.js';
import {parseMcpArgs} from '../src/mcp/cli.js';

describe('mcp tools', () => {
  let root;

  before(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'spyne-mcp-'));
  });

  after(() => {
    fs.rmSync(root, {recursive: true, force: true});
  });

  describe('resolveRoot', () => {
    it('returns an existing directory', () => {
      expect(resolveRoot(root)).to.equal(fs.realpathSync(root));
    });

    it('refuses a directory that does not exist', () => {
      expect(() => resolveRoot(path.join(root, 'nope'))).
          to.throw(ToolError, /does not exist/);
    });

    it('refuses a file', () => {
      const file = path.join(root, 'a-file');
      fs.writeFileSync(file, '');
      expect(() => resolveRoot(file)).to.throw(ToolError, /not a directory/);
    });
  });

  describe('get_grammar', () => {
    it('reads the copy the CLI depends on when the project has none', () => {
      expect(locateGrammar(root).source).to.equal('cli');
    });

    it('reads the project\'s installed copy when there is one', () => {
      const project = fs.mkdtempSync(path.join(os.tmpdir(), 'spyne-mcp-p-'));
      const dir = path.join(project, 'node_modules/@spynejs/grammar');
      fs.mkdirSync(dir, {recursive: true});
      fs.writeFileSync(path.join(dir, 'manifest.json'),
          JSON.stringify({version: '9.9.9', files: []}));
      fs.writeFileSync(path.join(dir, 'AGENTS.md'), 'the project\'s copy');
      const result = getGrammar({root: project});
      expect(result.source).to.equal('project');
      expect(result.version).to.equal('9.9.9');
      expect(result.content).to.equal('the project\'s copy');
      fs.rmSync(project, {recursive: true, force: true});
    });

    it('returns AGENTS.md and the list of files with no path', () => {
      const result = getGrammar({root});
      expect(result.path).to.equal('AGENTS.md');
      expect(result.content).to.include('fetch discipline');
      expect(result.version).to.be.a('string');
      expect(result.files.length).to.be.greaterThan(100);
      expect(result.files[0]).to.have.keys(['path', 'kind', 'topic']);
    });

    it('returns a file the manifest lists', () => {
      const result = getGrammar({root, path: 'grammar/trees.md'});
      expect(result.content.length).to.be.greaterThan(1000);
      expect(result).to.not.have.property('files');
    });

    it('refuses a path the manifest does not list', () => {
      for (const bad of ['../../package.json', '/etc/passwd', 'package.json',
        'grammar/cards/../../package.json']) {
        expect(() => getGrammar({root, path: bad}), bad).
            to.throw(ToolError, /not a file of the Grammar/);
      }
    });
  });

  describe('rank', () => {
    const entries = [
      {title: 'apples', body: 'pears and plums'},
      {title: 'pears', body: 'apples apples'},
      {title: 'figs', body: 'nothing here'},
    ];

    it('puts a title match before a body match', () => {
      expect(rank(entries, 'apples', 5).map((e) => e.title)).
          to.deep.equal(['apples', 'pears']);
    });

    it('leaves out what does not match, and keeps to the limit', () => {
      expect(rank(entries, 'apples', 1)).to.have.length(1);
      expect(rank(entries, 'quince', 5)).to.have.length(0);
    });

    it('refuses a query with no words', () => {
      expect(() => rank(entries, ' ?! ', 5)).to.throw(ToolError);
    });
  });

  describe('search_docs', () => {
    it('names a section by the headings above it', () => {
      const sections = parseReference([
        '## Contents', '- a list', '## ViewStream', '### Rendering',
        '#### ViewStream.appendToDom', 'Appends.', '```', '## not a heading',
        '```', '---',
      ].join('\n'));
      expect(sections).to.have.length(1);
      expect(sections[0].title).to.equal(
          'ViewStream > Rendering > ViewStream.appendToDom');
      expect(sections[0].body).to.include('## not a heading');
      expect(sections[0].body).to.not.match(/---$/);
    });

    it('finds a method of the reference by name', () => {
      const {matches} = searchDocs({query: 'appendToDom'});
      expect(matches.length).to.be.within(1, 5);
      expect(matches[0].section).to.include('ViewStream.appendToDom');
      expect(matches[0].text).to.include('Signature');
    });

    it('puts the method asked for before one whose name holds it', () => {
      const {matches} = searchDocs({query: 'appendView'});
      expect(matches[0].section).to.match(/ViewStream\.appendView$/);
    });

    it('keeps the limit between 1 and 20', () => {
      expect(searchDocs({query: 'channel', limit: 2}).matches).
          to.have.length(2);
      expect(searchDocs({query: 'channel', limit: 500}).matches.length).
          to.be.at.most(20);
    });
  });

  describe('find_examples', () => {
    it('returns a card with its worked example', () => {
      const {matches, grammarVersion} =
          findExamples({root, query: 'broadcastEvents'});
      expect(grammarVersion).to.be.a('string');
      const card = matches.find((m) => m.id === 'declare-broadcast-events');
      expect(card.kind).to.equal('card');
      expect(card.path).to.equal('grammar/cards/declare-broadcast-events.md');
      expect(card.example).to.include('broadcastEvents()');
    });

    it('returns a record without an example', () => {
      const {matches} = findExamples({root, query: 'create-a-page'});
      expect(matches[0].kind).to.equal('record');
      expect(matches[0]).to.not.have.property('example');
    });
  });

  describe('list_design_systems and list_components', () => {
    it('lists the four designs of the shell template', () => {
      const {designSystems} = listDesignSystems();
      expect(designSystems.map((d) => d.id)).
          to.deep.equal(['default', 'material', 'carbon', 'bootstrap']);
      expect(designSystems.find((d) => d.id === 'material').createCommand).
          to.equal('spyne-cli create-app <app-name> --material');
      expect(designSystems.find((d) => d.id === 'default').hasComponentList).
          to.equal(false);
    });

    it('lists the components of each design that has a list', () => {
      for (const id of ['material', 'carbon', 'bootstrap']) {
        const {components} = listComponents({designSystem: id});
        expect(components.length, id).to.be.greaterThan(5);
        expect(components[0].name, id).to.be.a('string').and.not.empty;
      }
    });

    it('says so when a design has no list', () => {
      const result = listComponents({designSystem: 'default'});
      expect(result.components).to.deep.equal([]);
      expect(result.note).to.be.a('string');
    });

    it('refuses a design it does not know', () => {
      expect(() => listComponents({designSystem: 'nope'})).
          to.throw(ToolError, /Expected one of/);
    });
  });

  describe('resolveProject', () => {
    let base;

    before(() => {
      base = fs.realpathSync(
          fs.mkdtempSync(path.join(os.tmpdir(), 'spyne-mcp-r-')));
      fs.mkdirSync(path.join(base, 'app'));
      fs.writeFileSync(path.join(base, 'a-file'), '');
      fs.symlinkSync(os.tmpdir(), path.join(base, 'way-out'));
    });

    after(() => fs.rmSync(base, {recursive: true, force: true}));

    it('is the root when no project is given', () => {
      expect(resolveProject(base)).to.equal(base);
      expect(resolveProject(base, '.')).to.equal(base);
    });

    it('is a directory under the root', () => {
      expect(resolveProject(base, 'app')).to.equal(path.join(base, 'app'));
    });

    it('refuses what leaves the root', () => {
      for (const bad of ['..', '../x', 'app/../..', '/etc', os.tmpdir()]) {
        expect(() => resolveProject(base, bad), bad).
            to.throw(ToolError, /outside the project root/);
      }
    });

    it('refuses a link that leads out of the root', () => {
      expect(() => resolveProject(base, 'way-out')).
          to.throw(ToolError, /leads outside/);
    });

    it('refuses what is not there, and what is not a directory', () => {
      expect(() => resolveProject(base, 'nope')).to.throw(ToolError, /no dir/);
      expect(() => resolveProject(base, 'a-file')).
          to.throw(ToolError, /not a directory/);
    });
  });

  describe('create_app', () => {
    let base;
    let templateRepo;
    const saved = process.env.SPYNE_CLI_SHELL_REPO;

    before(() => {
      base = fs.realpathSync(
          fs.mkdtempSync(path.join(os.tmpdir(), 'spyne-mcp-c-')));
      // A template to clone that is on this machine: no network.
      templateRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'spyne-mcp-t-'));
      fs.mkdirSync(path.join(templateRepo, 'src'));
      fs.writeFileSync(path.join(templateRepo, 'package.json'),
          JSON.stringify({name: 'template', version: '9.0.0'}));
      fs.writeFileSync(path.join(templateRepo, 'src/index.tmpl.html'),
          '<title>Template</title>');
      const git = (...a) => execFileSync('git', a,
          {cwd: templateRepo, stdio: 'ignore'});
      git('init', '--quiet', '--initial-branch=main');
      git('add', '.');
      git('-c', 'user.name=t', '-c', 'user.email=t@example.com',
          'commit', '--quiet', '-m', 'template');
      process.env.SPYNE_CLI_SHELL_REPO = templateRepo;
    });

    after(() => {
      if (saved === undefined) delete process.env.SPYNE_CLI_SHELL_REPO;
      else process.env.SPYNE_CLI_SHELL_REPO = saved;
      fs.rmSync(base, {recursive: true, force: true});
      fs.rmSync(templateRepo, {recursive: true, force: true});
    });

    it('makes the app in a directory of its own under the root', async () => {
      const result = await createApp(
          {root: base, appName: 'my-app', install: false, git: false});
      expect(result.ok).to.equal(true);
      expect(result.project).to.equal('my-app');
      expect(result.path).to.equal(path.join(base, 'my-app'));
      const pkg = JSON.parse(
          fs.readFileSync(path.join(base, 'my-app/package.json'), 'utf8'));
      expect(pkg.name).to.equal('my-app');
      expect(fs.existsSync(path.join(base, 'my-app/.git'))).to.equal(false);
    });

    it('returns the CLI\'s error when the directory exists', async () => {
      let error;
      try {
        await createApp(
            {root: base, appName: 'my-app', install: false, git: false});
      } catch (err) {
        error = err;
      }
      expect(error).to.be.instanceOf(ToolError);
      expect(error.message).to.match(/^DIRECTORY_EXISTS: /);
    });

    it('makes the app in the root itself for the name "."', async () => {
      const emptyRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'Dot Root-'));
      try {
        const result = await createApp(
            {root: emptyRoot, appName: '.', install: false, git: false});
        expect(result.ok).to.equal(true);
        expect(result.project).to.equal('.');
        expect(result.path).to.equal(emptyRoot);
        expect(fs.existsSync(path.join(emptyRoot, 'package.json'))).
            to.equal(true);
        expect(result.nextSteps).to.not.include('cd .');
      } finally {
        fs.rmSync(emptyRoot, {recursive: true, force: true});
      }
    });

    it('returns the CLI\'s error when the root for "." holds files', async () => {
      let error;
      try {
        await createApp({root: base, appName: '.', install: false, git: false});
      } catch (err) {
        error = err;
      }
      expect(error).to.be.instanceOf(ToolError);
      expect(error.message).to.match(/^DIRECTORY_NOT_EMPTY: /);
      expect(fs.readdirSync(base)).to.deep.equal(['my-app']);
    });

    it('refuses a name that is a path', async () => {
      for (const bad of ['../out', 'a/b', '/abs', '.hidden', '-flag', 'a..b',
        '', 'with space', './', '..', './x']) {
        let error;
        try {
          await createApp({root: base, appName: bad, install: false});
        } catch (err) {
          error = err;
        }
        expect(error, bad).to.be.instanceOf(ToolError);
        expect(error.message, bad).to.match(/cannot be an app's directory/);
      }
      expect(fs.readdirSync(base)).to.deep.equal(['my-app']);
    });

    it('refuses a design it does not know, and a description for the starter',
        async () => {
          let error;
          try {
            await createApp({root: base, appName: 'x', designSystem: 'nope'});
          } catch (err) {
            error = err;
          }
          expect(error.message).to.match(/not a design system/);
          try {
            await createApp({root: base, appName: 'x', template: 'starter',
              prompt: 'a bakery', install: false});
          } catch (err) {
            error = err;
          }
          expect(error.message).to.match(/^PROMPT_UNSUPPORTED: /);
          expect(fs.existsSync(path.join(base, 'x'))).to.equal(false);
        });
  });

  describe('run_checks', () => {
    let base;
    const script = (code, says) =>
      `node -e "console.log('${says}');process.exit(${code})"`;
    const project = (name, scripts, model) => {
      const dir = path.join(base, name);
      fs.mkdirSync(path.join(dir, 'node_modules'), {recursive: true});
      fs.mkdirSync(path.join(dir, 'src/static/data'), {recursive: true});
      fs.writeFileSync(path.join(dir, 'package.json'),
          JSON.stringify({name, scripts}));
      if (model) {
        fs.writeFileSync(path.join(dir, 'src/static/data/app.model.json'),
            JSON.stringify(model));
      }
      return dir;
    };

    before(() => {
      base = fs.realpathSync(
          fs.mkdtempSync(path.join(os.tmpdir(), 'spyne-mcp-k-')));
    });

    after(() => fs.rmSync(base, {recursive: true, force: true}));

    it('runs each check and skips the static one with no site.url',
        async () => {
          project('ok', {
            'test:grammar': script(0, 'grammar fine'),
            'test:conformance': script(0, 'rules hold'),
            'lint': script(0, 'lint fine'),
            'build': script(0, 'built'),
            'build:static': script(1, 'must not run'),
          }, {});
          const result = await runChecks({root: base, project: 'ok'});
          expect(result.project).to.equal('ok');
          expect(result.passed).to.equal(true);
          expect(result.checks.map((c) => `${c.check}:${c.status}`)).
              to.deep.equal(['grammar:passed', 'conformance:passed',
                'lint:passed', 'build:passed', 'static:skipped']);
          expect(result.checks[0].output).to.equal('grammar fine');
          expect(result.checks[1].output).to.equal('rules hold');
          expect(result.checks[4].reason).to.match(/site\.url is not set/);
        }).timeout(30000);

    it('skips the conformance check in a project made before it',
        async () => {
          project('older', {
            'test:grammar': script(0, 'grammar fine'),
            'lint': script(0, 'lint fine'),
          }, {});
          const result = await runChecks(
              {root: base, project: 'older', checks: ['grammar', 'conformance', 'lint']});
          expect(result.passed).to.equal(true);
          expect(result.checks.map((c) => `${c.check}:${c.status}`)).
              to.deep.equal(['grammar:passed', 'conformance:skipped',
                'lint:passed']);
          expect(result.checks[1].reason).to.match(/no "test:conformance" script/);
        }).timeout(30000);

    it('reports a failing check with what it printed', async () => {
      project('bad', {
        'test:grammar': script(0, 'fine'),
        'lint': script(1, 'no-undef at a.js'),
      });
      const result = await runChecks(
          {root: base, project: 'bad', checks: ['grammar', 'lint', 'build']});
      expect(result.passed).to.equal(false);
      expect(result.checks.map((c) => `${c.check}:${c.status}`)).
          to.deep.equal(['grammar:passed', 'lint:failed', 'build:skipped']);
      expect(result.checks[1].output).to.include('no-undef at a.js');
    }).timeout(30000);

    it('runs the static build in place of the build, and reads its report',
        async () => {
          const dir = project('static', {
            'build': script(1, 'must not run'),
            'build:static': script(0, 'static built'),
          }, {site: {url: 'https://example.com'}});
          fs.writeFileSync(path.join(dir, 'static-report.json'),
              JSON.stringify({pages: [
                {route: '/', complete: true, gaps: []},
                {route: '/map', complete: false, gaps: ['needs a browser']},
              ]}));
          const result = await runChecks(
              {root: base, project: 'static', checks: ['build', 'static']});
          expect(result.passed).to.equal(true);
          expect(result.checks[0]).to.include(
              {check: 'build', status: 'skipped'});
          expect(result.checks[1].routes).to.deep.equal([
            {route: '/', complete: true},
            {route: '/map', complete: false, gaps: ['needs a browser']},
          ]);
        }).timeout(30000);

    it('stops a check that runs too long', async () => {
      project('slow', {lint: 'node -e "setTimeout(() => {}, 60000)"'});
      const result = await runChecks(
          {root: base, project: 'slow', checks: ['lint'], timeoutMs: 500});
      expect(result.checks[0].status).to.equal('failed');
      expect(result.checks[0].output).to.match(/Stopped after/);
    }).timeout(30000);

    it('stops the script a check started, not only npm', async () => {
      const pidFile = path.join(base, 'slow-pid');
      project('slow-tree', {
        lint: `node -e "require('fs').writeFileSync(` +
            `'${pidFile}', String(process.pid)); setTimeout(() => {}, 60000)"`,
      });
      const started = Date.now();
      await runChecks(
          {root: base, project: 'slow-tree', checks: ['lint'], timeoutMs: 1500});
      expect(Date.now() - started).to.be.below(8000);
      const pid = Number(fs.readFileSync(pidFile, 'utf8'));
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(() => process.kill(pid, 0)).to.throw();
    }).timeout(30000);

    it('refuses what is not an installed project, and a check it does not know',
        async () => {
          const failure = async (args) => {
            try {
              await runChecks({root: base, ...args});
            } catch (err) {
              return err;
            }
            return null;
          };
          fs.mkdirSync(path.join(base, 'empty'));
          expect((await failure({project: 'empty'})).message).
              to.match(/no package\.json/);
          fs.writeFileSync(path.join(base, 'empty/package.json'), '{}');
          expect((await failure({project: 'empty'})).message).
              to.match(/no node_modules/);
          expect((await failure({project: 'ok', checks: ['nope']})).message).
              to.match(/is not a check/);
          expect((await failure({project: '../..'}))).
              to.be.instanceOf(ToolError);
        });
  });

  describe('the server', () => {
    it('keeps create_app out under --read-only, and nothing else', () => {
      const changing = toolDefinitions.filter((t) => t.changesProject);
      expect(changing.map((t) => t.name)).to.deep.equal(['create_app']);
      expect(toolDefinitions.map((t) => t.name)).to.include('run_checks');
    });

    it('describes every tool and marks what changes a project', () => {
      for (const tool of toolDefinitions) {
        expect(tool.name).to.match(/^[a-z_]+$/);
        expect(tool.description.length, tool.name).to.be.greaterThan(40);
        expect(tool.changesProject, tool.name).to.be.a('boolean');
      }
      expect(toolDefinitions.map((t) => t.name)).to.include.members([
        'get_grammar', 'search_docs', 'find_examples',
        'list_design_systems', 'list_components',
      ]);
    });

    it('is built with and without --read-only', () => {
      expect(createServer({root})).to.be.an('object');
      expect(createServer({root, readOnly: true})).to.be.an('object');
    });

    it('tells an agent to start a new site with create_app, and when not to', () => {
      const text = serverInstructions();
      expect(text).to.include('create it with create_app');
      expect(text).to.include('Material Design 3, Bootstrap');
      expect(text).to.include('SpyneJS applications only');
      expect(text).to.include('get_grammar before changing code and run_checks after');
      // every tool it names is one the server has
      const names = toolDefinitions.map((t) => t.name);
      for (const tool of text.match(/\b[a-z]+_[a-z_]+\b/g)) {
        expect(names, tool).to.include(tool);
      }
    });

    it('names no tool that --read-only leaves out', () => {
      const text = serverInstructions({readOnly: true});
      const kept = toolDefinitions.filter((t) => !t.changesProject).
          map((t) => t.name);
      for (const tool of text.match(/\b[a-z]+_[a-z_]+\b/g)) {
        expect(kept, tool).to.include(tool);
      }
      expect(text).to.not.include('create_app');
    });

    it('is not built on a root that does not exist', () => {
      expect(() => createServer({root: path.join(root, 'nope')})).
          to.throw(ToolError);
    });
  });

  describe('mcp arguments', () => {
    it('reads --root and --read-only', () => {
      expect(parseMcpArgs(['--root', '/a', '--read-only'])).to.include(
          {root: '/a', readOnly: true, help: false});
      expect(parseMcpArgs(['--root=/b']).root).to.equal('/b');
    });

    it('reports an option it does not know, and a --root with no value', () => {
      expect(parseMcpArgs(['--nope']).errors[0].code).to.equal('UNKNOWN_FLAG');
      expect(parseMcpArgs(['--root']).errors[0].code).
          to.equal('MISSING_VALUE');
    });
  });
});
