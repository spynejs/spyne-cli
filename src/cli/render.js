// Thin presentation layer. Everything here is terminal chrome — no generation
// logic lives in this file, and nothing in src/core imports it.

import c from 'ansi-colors';
import ora from 'ora';
import {generatePromptOutput} from '../templates/generate-prompt-output.js';
import {commands} from '../registry.js';
import {MCP_COMMAND, MCP_SUMMARY} from '../mcp/cli.js';
import {BOOTSTRAP, CARBON, MATERIAL, TEMPLATES} from '../core/create-app.js';

/**
 * Rebuild the legacy shapes generatePromptOutput expects, so module output is
 * identical to 0.6.8 whether it came from the picker or from flags.
 */
export const renderModuleResult = (result) => {
  const answers = {
    fileType: result.fileType,
    fileName: result.fileName,
    className: result.className,
    fileDirectory: result.fileDirectory,
    channelName: result.channelName,
  };
  const savedProps = {
    fileExists: result.error?.code === 'FILE_ALREADY_EXISTS',
    fileHasSaved: result.ok === true,
    fileDirPath: result.filePath,
    errorType: result.errorType,
  };
  return generatePromptOutput(answers, savedProps, result.fileString,
      result.channelRegistered);
};

export const renderAppResult = (result) => {
  const lines = [
    '',
    c.greenBright('Success!'),
    `Created ${c.bold(result.appName)} at ${result.path}`,
    result.generated
        ? `Template: ${result.template} (AI-generated, app id ${result.appId})`
        : `Template: ${result.template}`,
    ...(result.design === 'material' ? [`Design: ${MATERIAL.label}`] : []),
    ...(result.design === 'carbon' ? [`Design: ${CARBON.label}`] : []),
    ...(result.design === 'bootstrap' ? [`Design: ${BOOTSTRAP.label}`] : []),
    ...renderPhotoCredit(result.photos),
    '',
    'Next steps:',
    ...result.nextSteps.map((step) => `  ${c.cyan(step)}`),
  ];
  return lines.join('\n');
};

// Image-source credit for AI-generated apps. The photographs are placeholders
// under the provider's own license, not the app's — say so where the developer
// will see it.
export const renderPhotoCredit = (photos) => {
  if (!photos) return [];
  return [
    '',
    `Photos provided by ${photos.name} (${photos.url})`,
    c.dim(`  ${photos.count} placeholder ${photos.count === 1 ? 'photo' : 'photos'}` +
        ` under the ${photos.name} License: ${photos.licenseUrl}`),
    c.dim('  Yours to follow if you keep them — see "Your images" in GETTING-STARTED.md'),
  ];
};

export const renderError = (error) => `${c.red('Error:')} ${error.message}`;

/**
 * Enquirer clamps a select's visible rows with Math.min(limit, height), where
 * height comes from options.rows and falls back to process.stdout.rows. When
 * that reports 0 — short panes, some CI and multiplexer setups — height wins at
 * 0 and the list renders as "No matching choices". Passing rows explicitly is
 * the only way to raise the floor; a real terminal taller than the list keeps
 * its own value, so this only ever kicks in when the default would break.
 */
export const selectSizing = (choiceCount) => {
  const needed = choiceCount + 2;
  const limit = choiceCount;
  return {limit, rows: Math.max(process.stdout.rows || 0, needed)};
};

/**
 * Template choices for the enquirer select. `name` must be the template key,
 * not the label — it is what reaches createApp.
 */
export const templateChoices = () => Object.values(TEMPLATES).map((t) => ({
  name: t.value,
  message: c.greenBright(t.label),
  hint: c.dim(`— ${t.description}`),
}));

export const templatePrompt = () => {
  const choices = templateChoices();
  return {
    type: 'select',
    name: 'template',
    message: c.blueBright('Choose a template'),
    choices,
    ...selectSizing(choices.length),
  };
};

export const appNamePrompt = () => ({
  type: 'input',
  name: 'appName',
  message: c.blueBright('Enter the application name'),
  initial: 'my-spyne-app',
  validate: (value) => String(value).trim().length > 0 ||
      'An app name is required.',
});

// The shell template's designs, in the order they are offered. `name` is what
// the choice answers with; `flags` is what it means to createApp; `hint` says
// what a design is based on, and the shell's own design needs none.
export const DESIGNS = [
  {
    name: 'default',
    label: 'Default',
    flags: {material: false, carbon: false, bootstrap: false},
  },
  {
    name: 'material',
    label: MATERIAL.label,
    hint: "based on Google's open-source design system",
    flags: {material: true, carbon: false, bootstrap: false},
  },
  {
    name: 'carbon',
    label: 'Carbon',
    hint: "based on IBM's open-source design system",
    flags: {material: false, carbon: true, bootstrap: false},
  },
  {
    name: 'bootstrap',
    label: BOOTSTRAP.label,
    hint: 'the open-source Bootstrap framework, its CSS unmodified',
    flags: {material: false, carbon: false, bootstrap: true},
  },
];

/**
 * Design choices for the enquirer select. `name` must be the design's key, not
 * its label — it is what designFlags reads.
 */
export const designChoices = () => DESIGNS.map((d) => ({
  name: d.name,
  message: c.greenBright(d.label),
  ...(d.hint ? {hint: c.dim(`— ${d.hint}`)} : {}),
}));

// The shell template's first follow-up: which design. The shell's own is
// first, so Enter keeps it.
export const designPrompt = () => {
  const choices = designChoices();
  return {
    type: 'select',
    name: 'design',
    message: c.blueBright('Choose a design system'),
    choices,
    initial: 0,
    ...selectSizing(choices.length),
  };
};

// What a chosen design means to createApp. An answer that is not a design
// (or none) is the shell's own.
export const designFlags = (design) => ({
  ...(DESIGNS.find((d) => d.name === design) ?? DESIGNS[0]).flags,
});

// The default follow-up when the shell template is chosen: describing the
// site routes scaffolding through the AI generator; Enter on an empty line
// keeps the blank shell clone.
export const sitePromptPrompt = () => ({
  type: 'input',
  name: 'prompt',
  message: c.blueBright(
      'Describe your site — AI generates its pages and content ' +
      '(Enter to skip for the blank shell)'),
  initial: '',
});

export const createProgressReporter = () => {
  let spinner;
  return ({status, message}) => {
    if (status === 'start') {
      spinner = ora({text: message, spinner: 'dots'}).start();
      return;
    }
    if (!spinner) return;
    if (status === 'success') spinner.succeed(message);
    else if (status === 'fail') spinner.fail(message);
    else spinner.info(message);
    spinner = undefined;
  };
};

const isPositional = (def) => typeof def.positional === 'number';

const describeArg = (def) => {
  const parts = [def.description];
  if (def.enum) parts.push(`Values: ${def.enum.join(' | ')}.`);
  if (def.default !== undefined && def.type !== 'boolean') {
    parts.push(`Default: ${def.default}.`);
  }
  return parts.filter(Boolean).join(' ');
};

const formatOption = ([name, def]) => {
  // A boolean that defaults true is only actionable in its --no- form, so that
  // is what help shows. `description` stays true to the positive form for
  // programmatic consumers of the registry.
  const showNegated = def.type === 'boolean' && def.default === true;
  const flag = showNegated
      ? `--no-${name}`
      : (def.alias ? `-${def.alias}, --${name}` : `--${name}`);
  const description = showNegated
      ? (def.negatedDescription || `Skip: ${def.description}`)
      : describeArg(def);
  return `    ${flag.padEnd(20)} ${description}`;
};

const formatPositional = ([name, def]) =>
    `    ${`<${name}>`.padEnd(20)} ${describeArg(def)}`;

export const renderCommandHelp = (command) => {
  const entries = Object.entries(command.args);
  const positionals = entries.filter(([, def]) => isPositional(def));
  const options = entries.filter(([, def]) => !isPositional(def));
  const usage = [
    'spyne-cli',
    command.name,
    ...positionals.map(([name, def]) => def.required ? `<${name}>` : `[${name}]`),
    options.length ? '[options]' : '',
  ].filter(Boolean).join(' ');

  return [
    '',
    `  ${c.bold(command.name)} — ${command.summary}`,
    '',
    '  Usage:',
    `    ${usage}`,
    ...(positionals.length
        ? ['', '  Arguments:', ...positionals.map(formatPositional)]
        : []),
    ...(options.length ? ['', '  Options:', ...options.map(formatOption)] : []),
    '',
  ].join('\n');
};

export const renderHelp = (version) => {
  const templateList = Object.values(TEMPLATES).
      map((t) => `    ${t.value.padEnd(12)} ${t.description}`).
      join('\n');

  return [
    '',
    `  spyne-cli ${version}`,
    '',
    '  Usage:',
    '    spyne-cli                      interactive picker',
    '    spyne-cli <command> [options]',
    '',
    '  Commands:',
    ...commands.map((cmd) => `    ${cmd.name.padEnd(20)} ${cmd.summary}`),
    `    ${MCP_COMMAND.padEnd(20)} ${MCP_SUMMARY}`,
    '',
    '  Templates (create-app):',
    templateList,
    '',
    '  Global options:',
    '    --json                 machine-readable output, human chrome suppressed',
    '    -h, --help             show help; pass a command name for its options',
    '    -v, --version          print version',
    '',
  ].join('\n');
};
