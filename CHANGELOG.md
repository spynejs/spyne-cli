# Changelog

## 0.13.0 (2026-12-24)

### Added

- The MCP `run_checks` tool runs a project's conformance check: a fifth
  check, "conformance" (the project's `test:conformance` script), after
  "grammar". It reads the project's own code against the rules of the
  SpyneJS Grammar a script can decide (`spynejs-grammar check`, carried by
  `@spynejs/grammar` since 0.5.0, round v50-r13). It is skipped, with the
  reason, in a project made before the check. The tool's description no
  longer says that nothing checks code against the Grammar.

## 0.12.8 (2026-12-22)

### Added

- The MCP server tells an agent what it is for when the agent connects: it
  creates SpyneJS sites and apps, in Material Design 3, Bootstrap or the
  Carbon-based design, and is not for a request that names another
  application framework. Agents read this before any tool's description.
- The MCP `create_app` tool takes `.` as the name, to create the application
  in the root itself.

### Changed

- `create-app .` keeps a settings folder an agent tool or editor left in the
  directory (`.kiro`, `.claude`, `.codex`, `.cursor`, `.vscode`, `.idea`),
  as it keeps `.git`.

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
