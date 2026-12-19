// `spyne-cli mcp`: its own options and help. It is not a generation target,
// so it is not in the command registry.

export const MCP_COMMAND = 'mcp';

export const MCP_SUMMARY = 'Start the SpyneJS MCP server on stdio';

/**
 * @param {string[]} argv the arguments after "mcp"
 * @returns {{help: boolean, readOnly: boolean, root?: string, errors: Object[]}}
 */
export const parseMcpArgs = (argv = []) => {
  const options = {help: false, readOnly: false, root: undefined, errors: []};
  const tokens = [...argv];
  while (tokens.length) {
    const token = tokens.shift();
    const [flag, inline] = token.split(/=(.*)/s);
    if (flag === '--help' || flag === '-h') {
      options.help = true;
    } else if (flag === '--read-only') {
      options.readOnly = true;
    } else if (flag === '--root') {
      const value = inline !== undefined ? inline : tokens.shift();
      if (!value) {
        options.errors.push({
          code: 'MISSING_VALUE',
          message: 'Option "--root" expects a directory.',
        });
      } else {
        options.root = value;
      }
    } else {
      options.errors.push({
        code: 'UNKNOWN_FLAG',
        message: `Unknown option "${token}".`,
      });
    }
  }
  return options;
};

export const renderMcpHelp = () => [
  '',
  `  spyne-cli ${MCP_COMMAND}`,
  `  ${MCP_SUMMARY}`,
  '',
  '  Options:',
  '    --root <dir>           the project directory; the working directory by default',
  '    --read-only            leave out every tool that changes the project',
  '    -h, --help             show this help',
  '',
].join('\n');
