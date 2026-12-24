
# spyne-cli

`spyne-cli` creates SpyneJS applications and runs the SpyneJS MCP server, so a coding agent can create an application, read the grammar and API reference, and run a project's lint, tests and build. SpyneJS is a frontend application framework that keeps generated code understandable as agents continue to change it.

## Features

- Create a new SpyneJS application from either of two templates.
- Generate `ViewStream`, `DomElement`, `Channel`, and `SpyneTrait` classes, interactively or from flags.
- Register generated channels in your application's `src/index.js`.
- Run every command non-interactively, with `--json` output for tooling.

## Installation

To install the `spyne-cli`, you need to have Node.js and npm installed on your system.

1. Install the package globally:

   ```bash
   npm install -g spyne-cli
   ```

## Requirements

Node.js 22.15 or newer. The templates' dev server and test runner need it, so an
app created on an older Node installs but does not start.

## Usage

### Interactive

Run with no arguments for the picker:

```bash
npx spyne-cli
```

```
? What would you like to create?
> App          - Create a new SpyneJS application
  ViewStream
  DomElement
  Channel
  SpyneTrait
```

Selecting **App** prompts for a template and an application name. Selecting any
of the four module types prompts for a file name, class name, and output
directory, then writes the file into your project.

### Creating an application

```bash
npx spyne-cli create-app my-app
```

To create the application in the current directory, give `.` as the name:
`npx spyne-cli create-app .`. The directory must be empty; a `.git` folder
or an agent tool's settings folder, such as `.kiro` or `.vscode`, may be present. The application is named after the directory.

Prompts for a template when one is not supplied. To choose one directly:

```bash
npx spyne-cli create-app my-app --template shell
```

| Template | Contents |
| --- | --- |
| `shell` (default) | pages, navigation, and UI components |
| `starter` | `index.js` and a hello-world view |

Options: `-t, --template`, `--material` for Material Design, `--carbon` for
the Carbon-based design and `--bootstrap` for Bootstrap (all below), `--no-install` to skip dependency installation, `--no-git` to skip git
initialisation.

`npm create spyne` runs the same command, from the
[create-spyne](https://www.npmjs.com/package/create-spyne) package. The
options of `create-app` go after `--`:

```bash
npm create spyne my-app -- --material
```

### Material Design

The `shell` template comes in a second design:
[Material Design 3](https://m3.material.io), an open-source design system created
by Google. It has the same pages, navigation,
and content as the shell, drawn with Material's colours, type, shapes, motion,
and components. See it at [material.spynejs.com](https://material.spynejs.com).

When you choose `shell`, the CLI asks which design system:

```
Choose a design system
❯ Default
  Material Design 3 — based on Google's open-source design system
  Carbon — based on IBM's open-source design system
  Bootstrap 5 — the open-source Bootstrap framework, its CSS unmodified
```

Enter keeps the shell's own design. To answer without being asked:

```bash
npx spyne-cli create-app my-app --material
```

`--material` works with a site description (`--prompt`) too. It is the shell
template in another design, so it is not offered for `starter`. The template is
an independent implementation, and is not affiliated with or endorsed by Google.

### Carbon-based

The `shell` template comes in a third design, Carbon-based: the same pages,
navigation, and content, drawn by a theme in the manner of IBM's
[Carbon Design System](https://carbondesignsystem.com), an open-source design
system created by IBM. See it at
[templates.spynejs.com](https://templates.spynejs.com).

```bash
npx spyne-cli create-app my-app --carbon
```

`--carbon` works with a site description (`--prompt`) too: the site's color
becomes the accent and its two typefaces replace the theme's, and the grays,
square corners, and sizes stay as they are. It is the third choice in the CLI's
list of designs. It cannot be combined with
`--material`, and it is not offered for `starter`. The template is an
independent work, and is not affiliated with or endorsed by IBM.

### Bootstrap

The `shell` template comes in a fourth design:
[Bootstrap](https://getbootstrap.com) 5.3, an open-source front-end framework.
It is the shell written in Bootstrap's classes, with Bootstrap's own CSS
compiled unmodified from its Sass. What Bootstrap's components do when they are
pressed, focused or scrolled is done in SpyneJS, through channels: no Bootstrap
JavaScript is in the app.

```bash
npx spyne-cli create-app my-app --bootstrap
```

`--bootstrap` works with a site description (`--prompt`) too: the site's color
becomes Bootstrap's `$primary` and its two typefaces Bootstrap's base and
heading faces, set as Bootstrap variables in
`src/scss/00-bootstrap/customize/_variables.scss`. It is the fourth choice in
the CLI's list of designs. It cannot be combined with `--material` or
`--carbon`, and it is not offered for `starter`.
The template is an independent implementation, and is not affiliated with or
endorsed by the Bootstrap project.

### What the generator is sent

Creating an app from a description (`--prompt`, or the `create_app` tool with a
`prompt`) sends the generator three things: the description, the design asked
for, and the name `spyne-cli/<version>` followed by `cli`, `mcp` or
`create-spyne`, for which of the three started it. Nothing about you, your
machine or your agent is in that name. Creating an app without a description
contacts no service of SpyneJS, and neither does any other command or tool.

### Images in generated apps

When you describe a site (`--prompt`), the generator finds matching photographs
on [Pexels](https://www.pexels.com) and includes them as placeholders — the CLI
prints "Photos provided by Pexels" when it does. Those photographs are under the
[Pexels License](https://www.pexels.com/license/), not your app's license, and
following it is your responsibility if you keep them. The generated app's
`GETTING-STARTED.md`, `NOTICE.md`, and `image-manifest.json` cover the terms and
per-photo credits.

### Generating modules

Each module type is also a direct command, usable inside an existing project:

```bash
npx spyne-cli create-viewstream my-widget-view
npx spyne-cli create-domelement my-element
npx spyne-cli create-channel channel-cart
npx spyne-cli create-trait my-form-trait
```

Options: `--className`, `-d, --fileDirectory`. `create-channel` also accepts
`--channelName` and `--replayLastPayload`; `create-trait` accepts
`--methodPrefix`. Anything not supplied is derived from the file name.

`create-channel` also registers the channel in your `src/index.js`.

### Non-interactive use

Every command runs from flags alone and never prompts when stdin is not a TTY,
so invocations are safe in CI. Add `--json` for machine-readable output:

```bash
npx spyne-cli create-app my-app -t starter --json
```

Exit codes: `0` success, `1` the command ran and failed, `2` usage error.

### MCP server

`spyne-cli mcp` starts a Model Context Protocol server on stdio, for an agent
to use:

```bash
npx -y spyne-cli mcp
```

| Tool | What it does |
|---|---|
| `get_grammar` | Returns the SpyneJS Grammar's `AGENTS.md` and the list of its files, or one file of it. |
| `search_docs` | Searches the SpyneJS reference: the framework's classes and their methods. |
| `find_examples` | Searches the Grammar's cards and records for a task or a term. |
| `list_design_systems` | Lists the design systems `create-app` can make an application in. |
| `list_components` | Lists the components of one design system. |
| `run_checks` | Runs a project's own npm scripts: `test:grammar`, `test:conformance`, `lint`, `build` and `build:static`. |
| `create_app` | Creates an application, as `create-app` does. |

Options:

- `--root <dir>`: the directory the tools work in. It is the working directory
  when left out. No tool reads or writes outside it.
- `--read-only`: leaves out `create_app`, the one tool that makes a project.
  `run_checks` stays, and its build writes the project's `dist` folder.

To add the server to an agent, give it the command above. For Claude Code:

```bash
claude mcp add --transport stdio spynejs -- npx -y spyne-cli mcp
```

For any other agent, its MCP configuration takes the command `npx` with the
arguments `-y`, `spyne-cli`, `mcp`. A file for each of Cursor, VS Code, Kiro,
Gemini CLI, Codex and OpenCode, and the SpyneJS agent skills, are at
https://github.com/spynejs/skills.

Tested with Claude Code 2.1.353 on 2026-12-19. In Kiro, on 2026-12-20, the
power at https://github.com/spynejs/skills was installed and a chat called a
tool of the server; the Kiro version was not recorded. In Kiro 1.7.61, on
2026-12-21, the Kiro file of that repository connected the server and Kiro
listed its seven tools; the folder had to be trusted and MCP enabled first.
Not tested with any other agent.

The server is listed in two directories: the MCP Registry, as
`io.github.spynejs/spyne-cli`, and Glama:

[![spynejs/spyne-cli MCP server](https://glama.ai/mcp/servers/spynejs/spyne-cli/badges/score.svg)](https://glama.ai/mcp/servers/spynejs/spyne-cli)

### Programmatic use

The command registry is exported as data, so tooling can enumerate every
generation target and its arguments:

```javascript
import { describeCommands } from 'spyne-cli/registry';

describeCommands(); // [{ name, summary, kind, args }, ...]
```

### Scaffolding from a fork

`create-app` clones from the published SpyneJS templates. To point it somewhere
else — a fork, or a local mirror — set the matching environment variable:

```bash
SPYNE_CLI_STARTER_REPO=https://github.com/you/your-starter.git \
  npx spyne-cli create-app my-app
```

`SPYNE_CLI_STARTER_REPO` overrides the `starter` template;
`SPYNE_CLI_SHELL_REPO` overrides `shell`;
`SPYNE_CLI_SHELL_MATERIAL_REPO` overrides `shell` with `--material`;
`SPYNE_CLI_SHELL_CARBON_REPO` overrides `shell` with `--carbon`;
`SPYNE_CLI_SHELL_BOOTSTRAP_REPO` overrides `shell` with `--bootstrap`.

### Deprecated and removed

`spyne-cli new <app-name>` still works and now runs `create-app`. It prints a
deprecation notice and will be removed in a future release.

The `--spa` flag was removed in 0.7.0. Choose a template with
`--template starter` or `--template shell` instead.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request or open an Issue on the [GitHub repository](https://github.com/spynejs/spyne-cli).

## License

Copyright (c) Frank Batista.

This project is licensed under the GNU Lesser General Public License v3.0 or
later (LGPL-3.0-or-later), the same license family as the
[SpyneJS](https://github.com/spynejs/spynejs) framework. See [LICENSE](LICENSE).

The license covers the CLI itself. Applications default to MIT and files the
CLI generates fall outside of this license.
