# Changelog

## 0.12.7 (2026-12-21)

### Added

- `create-app .` creates the application in the current directory. The directory must be empty; a `.git` folder may be present. The application is named after the directory.

## 0.12.6 (2026-12-21)

### Changed

- The package description, the MCP Registry description and the README's
  opening say what `spyne-cli` does. `package.json` gains keywords. No change
  to the CLI or the server.

## 0.12.5 (2026-12-21)

### Changed

- The README names the two directories the MCP server is listed in, the MCP
  Registry and Glama. No change to the CLI or the server.

## 0.12.4 (2026-12-21)

### Added

- `create-app` with a site description, and the `create_app` tool with a `prompt`, name the CLI to the generator: `spyne-cli/<version>` followed by `cli`, `mcp` or `create-spyne`. Nothing about the user, the machine or the agent is sent. The README's "What the generator is sent" says what a request carries.

## 0.12.3 (2026-12-21)

### Changed

- README: the Kiro configuration file's test in Kiro 1.7.61, of 2026-12-21, is recorded. No change to the CLI or the server.

## 0.12.2 (2026-12-20)

### Changed

- README: `npm create spyne my-app` runs `create-app`, and the Kiro power's test of 2026-12-20 is recorded. No change to the CLI or the server.

## 0.12.1 (2026-12-20)

### Fixed

- `run_checks`: a check that runs past its time limit is stopped together with the script it started. On Linux, 0.12.0 stopped `npm` alone, the script kept running, and the tool did not return.

## 0.12.0 (2026-12-20)

### Added

- `spyne-cli mcp` starts a Model Context Protocol server on stdio, with seven tools: `get_grammar`, `search_docs`, `find_examples`, `list_design_systems`, `list_components`, `run_checks` and `create_app`.
- `--root <dir>` names the directory the tools work in. `--read-only` leaves out `create_app`.
- `server.json` and `mcpName`, for the MCP Registry listing `io.github.spynejs/spyne-cli`, and a workflow that publishes the listing when a version tag is pushed.
- `create-app` takes a `cwd` argument when called as a function.

### Changed

- New dependencies: `@modelcontextprotocol/server`, `@spynejs/grammar` and `zod`.
