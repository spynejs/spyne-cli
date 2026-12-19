import {expect} from 'chai';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  findExamples,
  getGrammar,
  listComponents,
  listDesignSystems,
  locateGrammar,
  parseReference,
  rank,
  resolveRoot,
  searchDocs,
  ToolError,
} from '../src/mcp/tools.js';
import {createServer, toolDefinitions} from '../src/mcp/server.js';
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

  describe('the server', () => {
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
