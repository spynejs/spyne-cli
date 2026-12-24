// The SpyneJS MCP server: `spyne-cli mcp`. It speaks over stdio, so nothing
// here may write to stdout but the transport.

import {readFileSync} from 'node:fs';
import {McpServer} from '@modelcontextprotocol/server';
import {StdioServerTransport} from '@modelcontextprotocol/server/stdio';
import * as z from 'zod';
import {
  CHECKS,
  createApp,
  findExamples,
  getGrammar,
  listComponents,
  listDesignSystems,
  resolveRoot,
  runChecks,
  searchDocs,
  ToolError,
} from './tools.js';

const {version} = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf-8'));

const limit = z.number().int().min(1).max(20).optional().
    describe('How many matches to return, 1 to 20. Defaults to 5.');

const project = z.string().max(300).optional().describe(
    'A project inside the root, as a path relative to it, such as the ' +
    '"project" that create_app returns. Leave out when the root is the ' +
    'project.');

/**
 * Every tool the server has. `changesProject` is what `--read-only` goes by:
 * a tool that changes the project is not registered under it.
 */
export const toolDefinitions = [
  {
    name: 'get_grammar',
    title: 'Get the SpyneJS Grammar',
    changesProject: false,
    description:
        'Returns the SpyneJS Grammar: the rules for writing SpyneJS code. ' +
        'With no path, returns the Grammar\'s AGENTS.md and the list of its ' +
        'files. With a path from that list, returns that file. Reads the ' +
        'copy installed in the project, or the copy this CLI depends on ' +
        'when the project has none. Call it before writing or changing ' +
        'SpyneJS code.',
    inputSchema: z.object({
      path: z.string().optional().describe(
          'A file of the Grammar, such as "grammar/trees.md" or ' +
          '"grammar/cards/route-as-data.md". Leave out for AGENTS.md and ' +
          'the list of files.'),
      project,
    }),
    run: ({path, project: p}, {root}) =>
      getGrammar({root, project: p, path}),
  },
  {
    name: 'search_docs',
    title: 'Search the SpyneJS reference',
    changesProject: false,
    description:
        'Searches the SpyneJS reference: the classes of the framework, ' +
        'with each method\'s signature, parameters and description. ' +
        'Returns the sections that match the query, best first.',
    inputSchema: z.object({
      query: z.string().min(1).max(200).describe(
          'Words to look for, such as a class or method name: ' +
          '"ViewStream appendView", "ChannelPayloadFilter".'),
      limit,
    }),
    run: ({query, limit: n}) => searchDocs({query, limit: n}),
  },
  {
    name: 'find_examples',
    title: 'Find SpyneJS examples',
    changesProject: false,
    description:
        'Searches the Grammar\'s cards and records for a task or a term. ' +
        'Returns each match with its description, its path, and for a card ' +
        'its worked example. Read a match in full with get_grammar and its ' +
        'path.',
    inputSchema: z.object({
      query: z.string().min(1).max(200).describe(
          'What the code is to do, or a term: "modal", "fetch", ' +
          '"route links".'),
      limit,
      project,
    }),
    run: ({query, limit: n, project: p}, {root}) =>
      findExamples({root, project: p, query, limit: n}),
  },
  {
    name: 'list_design_systems',
    title: 'List design systems',
    changesProject: false,
    description:
        'Lists the design systems that create-app can make an application ' +
        'in, with the command for each and whether it has a list of ' +
        'components.',
    inputSchema: z.object({}),
    run: () => listDesignSystems(),
  },
  {
    name: 'list_components',
    title: 'List a design system\'s components',
    changesProject: false,
    description:
        'Lists the components of one design system and how an application ' +
        'asks for each. Take the design system\'s id from ' +
        'list_design_systems.',
    inputSchema: z.object({
      designSystem: z.string().min(1).max(40).describe(
          'A design system\'s id: "material", "carbon" or "bootstrap".'),
    }),
    run: ({designSystem}) => listComponents({designSystem}),
  },
  {
    name: 'run_checks',
    title: 'Run a project\'s checks',
    changesProject: false,
    // It leaves the project's source alone, so --read-only keeps it; but a
    // build writes dist, so a client is not told that it only reads.
    writesOutput: true,
    description:
        'Runs a SpyneJS project\'s own checks and returns, for each, ' +
        'whether it passed and what it printed. The checks are npm scripts ' +
        'of the project: "grammar" confirms the installed Grammar\'s ' +
        'version and the project\'s agent files agree, "conformance" ' +
        'reads the project\'s code against the rules of the Grammar that ' +
        'a script can decide and names each departure with its file, its ' +
        'line and the card to read, "lint" runs ESLint, "build" makes the ' +
        'production build, and "static" draws every route to a file and ' +
        'lists the routes it could not complete. "static" is skipped in ' +
        'a project that has not set site.url, and "conformance" in a ' +
        'project made before it had that script. The build writes the ' +
        'project\'s dist folder. Run it after changing a project.',
    inputSchema: z.object({
      project,
      checks: z.array(z.enum(CHECKS.map(({id}) => id))).max(CHECKS.length).optional().
          describe('Which checks to run. Leave out to run all of them.'),
    }),
    run: ({project: p, checks}, {root}) =>
      runChecks({root, project: p, checks}),
  },
  {
    name: 'create_app',
    title: 'Create a SpyneJS application',
    changesProject: true,
    description:
        'Creates a new SpyneJS application in a directory of its own ' +
        'inside the root, as "spyne-cli create-app" does: it copies a ' +
        'template, makes a git repository and installs dependencies, ' +
        'which takes a minute or more. With the name ".", it creates the ' +
        'application in the root itself, which must be empty. Returns the new directory as ' +
        '"project", to give to the other tools. Give "prompt" only when ' +
        'the user has asked for a site to be generated from a ' +
        'description: that sends the description to the SpyneJS ' +
        'generator, which allows a few generations a day from one ' +
        'network and can take four minutes. A refusal or a reached limit ' +
        'is returned as it is; do not call again to retry.',
    inputSchema: z.object({
      appName: z.string().min(1).max(100).describe(
          'The new directory\'s name: letters, digits, dots, dashes and ' +
          'underscores. Or "." for the root itself, if it is empty.'),
      template: z.enum(['shell', 'starter']).optional().describe(
          '"shell" (the default) has pages, navigation and components. ' +
          '"starter" is an index.js and one view.'),
      designSystem: z.enum(['default', 'material', 'carbon', 'bootstrap']).
          optional().describe(
              'The shell template\'s design. Ids are those of ' +
              'list_design_systems. Not for the starter template.'),
      prompt: z.string().max(4000).optional().describe(
          'A description of the site, for the generator to build. Shell ' +
          'template only. Leave out to copy the template as it is.'),
      install: z.boolean().optional().describe(
          'Install dependencies. Defaults to true.'),
      git: z.boolean().optional().describe(
          'Make a git repository. Defaults to true.'),
    }),
    run: (input, {root}) => createApp({root, ...input}),
  },
];

const asResult = (value) => ({
  content: [{type: 'text', text: JSON.stringify(value, null, 2)}],
});

const asError = (message) => ({
  content: [{type: 'text', text: message}],
  isError: true,
});

/**
 * What the server tells an agent about itself when it connects. Agents see this
 * before any tool's description, so it is what decides whether a request for a
 * new site reaches create_app. With --read-only there is no create_app to name.
 */
export const serverInstructions = ({readOnly = false} = {}) => [
  readOnly ?
    'This server works on websites and web applications made with SpyneJS.' :
    'This server creates websites and web applications with SpyneJS and works on them.',
  'SpyneJS is a complete frontend application framework that works with several design systems and component libraries, including Material Design 3, Bootstrap and a Carbon-based design.',
  ...(readOnly ? [] : [
    'When the user asks for a new site or app, including one in Material or Bootstrap, create it with create_app, unless the user named another application framework, such as React, Vue or Angular.',
    'In that case do not call create_app, and tell the user that this server makes SpyneJS applications only.',
  ]),
  'In a SpyneJS application, call get_grammar before changing code and run_checks after.',
].join(' ');

/**
 * Build the server.
 *
 * @param {Object} [options]
 * @param {string} [options.root] the project directory; the working directory by default
 * @param {boolean} [options.readOnly] leave out every tool that changes the project
 */
export const createServer = ({root, readOnly = false} = {}) => {
  const context = {root: resolveRoot(root)};
  const server = new McpServer({name: 'spyne-cli', version},
      {instructions: serverInstructions({readOnly})});

  toolDefinitions.
      filter((tool) => !(readOnly && tool.changesProject)).
      forEach((tool) => {
        server.registerTool(tool.name, {
          title: tool.title,
          description: tool.description,
          inputSchema: tool.inputSchema,
          annotations: {readOnlyHint: !(tool.changesProject || tool.writesOutput)},
        }, async (input) => {
          try {
            return asResult(await tool.run(input, context));
          } catch (err) {
            if (err instanceof ToolError) return asError(err.message);
            return asError(`${tool.name} failed: ${err.message}`);
          }
        });
      });

  return server;
};

/** Start the server on stdio. Resolves once it is connected. */
export const startServer = async (options = {}) => {
  const server = createServer(options);
  await server.connect(new StdioServerTransport());
  return server;
};
