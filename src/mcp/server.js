// The SpyneJS MCP server: `spyne-cli mcp`. It speaks over stdio, so nothing
// here may write to stdout but the transport.

import {readFileSync} from 'node:fs';
import {McpServer} from '@modelcontextprotocol/server';
import {StdioServerTransport} from '@modelcontextprotocol/server/stdio';
import * as z from 'zod';
import {
  findExamples,
  getGrammar,
  listComponents,
  listDesignSystems,
  resolveRoot,
  searchDocs,
  ToolError,
} from './tools.js';

const {version} = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf-8'));

const limit = z.number().int().min(1).max(20).optional().
    describe('How many matches to return, 1 to 20. Defaults to 5.');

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
    }),
    run: ({path}, {root}) => getGrammar({root, path}),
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
    }),
    run: ({query, limit: n}, {root}) => findExamples({root, query, limit: n}),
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
];

const asResult = (value) => ({
  content: [{type: 'text', text: JSON.stringify(value, null, 2)}],
});

const asError = (message) => ({
  content: [{type: 'text', text: message}],
  isError: true,
});

/**
 * Build the server.
 *
 * @param {Object} [options]
 * @param {string} [options.root] the project directory; the working directory by default
 * @param {boolean} [options.readOnly] leave out every tool that changes the project
 */
export const createServer = ({root, readOnly = false} = {}) => {
  const context = {root: resolveRoot(root)};
  const server = new McpServer({name: 'spyne-cli', version});

  toolDefinitions.
      filter((tool) => !(readOnly && tool.changesProject)).
      forEach((tool) => {
        server.registerTool(tool.name, {
          title: tool.title,
          description: tool.description,
          inputSchema: tool.inputSchema,
          annotations: {readOnlyHint: !tool.changesProject},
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
