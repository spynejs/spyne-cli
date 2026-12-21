// AI-generated app scaffolding: the shell template, but with pages, routes,
// content, and images produced by the SpyneJS generator service from one
// site description. Same contract as the clone path — no terminal output,
// progress via callback, structured result.

import fs from 'fs';
import path from 'path';
import {unzipSync} from 'fflate';

const CLI_VERSION = JSON.parse(fs.readFileSync(
    new URL('../../package.json', import.meta.url), 'utf-8')).version;

/** The ways create-app is reached. */
export const CLIENT_VIAS = ['cli', 'mcp', 'create-spyne'];

/**
 * The name this CLI gives the generator: its own name and version, and which
 * of its three entry points made the request. Nothing about the user, the
 * machine or the agent is in it.
 *
 * @param {string} [via] 'cli' | 'mcp' | 'create-spyne'; anything else is 'cli'
 */
export const clientName = (via) =>
  `spyne-cli/${CLI_VERSION} ${CLIENT_VIAS.includes(via) ? via : 'cli'}`;

/** The entry point named by create-spyne through the environment, else 'cli'. */
export const viaFromEnv = () =>
  (process.env.SPYNE_CLI_VIA === 'create-spyne' ? 'create-spyne' : 'cli');

/**
 * Endpoint for the generator service (POST /generate). Env override mirrors
 * the template-repo override pattern; read at call time.
 */
export const DEFAULT_GENERATOR_URL =
    'https://ntvylgarzwinj3lcwtyctwlclu0ldpjp.lambda-url.us-east-1.on.aws/';

export const generatorUrl = () =>
    process.env.SPYNE_CLI_GENERATOR_URL || DEFAULT_GENERATOR_URL;

/**
 * What the user is told when the generator refuses a description, by the
 * reason the generator gives (body.reason). A generator that gives none, or
 * one this release does not know, is answered as `invalid`: the same words
 * usually work on a second try.
 */
const REFUSALS = {
  too_large: 'That is a large site for one generation. Ask for fewer pages ' +
      'or sections, and add the rest once the app is made.',
  not_a_site: 'That did not read as a description of a website. Say what ' +
      'the site is for and what pages it needs.',
  timed_out: 'The generator ran out of time. Try again; if it fails again, ' +
      'try a shorter description.',
  invalid: 'The generator could not produce a valid site from that ' +
      'description. Try again: the same words often work a second ' +
      'time. If it fails again, try a shorter description.',
};

/**
 * The generator answered with a site in another design than the one asked
 * for: it is older than this release, or is not the one this release expects.
 */
export const designUnavailable = (asked, built) => ({
  code: 'GENERATION_DESIGN_UNAVAILABLE',
  message: `The generator does not build the "${asked}" design: it answered ` +
      `with "${built}". Drop --prompt for the template as it stands, or ` +
      'choose another design.',
});

export const errorFor = (status, body) => {
  if (status === 422) {
    const reason = body && Object.hasOwn(REFUSALS, body.reason) ?
        body.reason : 'invalid';
    return {
      code: 'GENERATION_INVALID',
      reason,
      message: REFUSALS[reason],
    };
  }
  if (status === 429) {
    return {
      code: 'RATE_LIMITED',
      message: 'The anonymous generation quota for this network was reached. ' +
          'Try again later.',
    };
  }
  if (status === 503 || status === 504) {
    return {
      code: 'GENERATION_TIMEOUT',
      message: 'The generator took too long to respond. Try again — complex ' +
          'descriptions occasionally need a second attempt.',
    };
  }
  return {
    code: 'GENERATION_FAILED',
    message: `Generator request failed (${status}): ` +
        `${(body && body.error) || 'unexpected response'}.`,
  };
};

/**
 * Summarise where the generated app's photographs came from, so renderers can
 * credit the source. Counts only images that were actually resolved and
 * shipped; returns null when there are none.
 *
 * Pexels asks API users to show a prominent "Photos provided by Pexels" link
 * (https://www.pexels.com/api/documentation/#guidelines).
 */
export const PHOTO_PROVIDERS = {
  pexels: {
    name: 'Pexels',
    url: 'https://www.pexels.com',
    licenseUrl: 'https://www.pexels.com/license/',
  },
};

export const summarizePhotos = (imageManifest) => {
  if (!Array.isArray(imageManifest)) return null;
  const shipped = imageManifest.filter((entry) =>
      entry && entry.status === 'resolved' && PHOTO_PROVIDERS[entry.provider]);
  if (!shipped.length) return null;
  const provider = shipped[0].provider;
  return {
    provider,
    ...PHOTO_PROVIDERS[provider],
    count: shipped.filter((entry) => entry.provider === provider).length,
  };
};

/**
 * Extract a generated package zip into targetDir, stripping the single
 * top-level directory the package wraps its files in. Entries that would
 * escape targetDir are rejected.
 */
export const extractPackage = (zipBuffer, targetDir) => {
  const entries = unzipSync(new Uint8Array(zipBuffer));
  const resolvedTarget = path.resolve(targetDir);

  for (const [entryPath, data] of Object.entries(entries)) {
    if (entryPath.endsWith('/')) continue;
    const stripped = entryPath.split('/').slice(1).join('/');
    if (!stripped) continue;
    const dest = path.resolve(resolvedTarget, stripped);
    if (!dest.startsWith(resolvedTarget + path.sep)) {
      throw new Error(`Unsafe path in package: ${entryPath}`);
    }
    fs.mkdirSync(path.dirname(dest), {recursive: true});
    fs.writeFileSync(dest, data);
  }
};

/**
 * The generator's request body. The design rides in `options`, which the
 * generator reads; a shell app in its own design sends the prompt alone, as
 * every release before this one did.
 */
/**
 * How long the generator is waited on, in milliseconds. A generation is the
 * model's reply, a repair of it where one is needed, and then the
 * photographs; a large site with a repair takes more than a minute. The
 * generator is told this number (options.waitMs) and ends a generation
 * inside it. A client that does not say is taken to wait 120 s, which is
 * what every release up to 0.8.0 waited.
 */
export const GENERATOR_WAIT_MS = 240000;

export const generatorRequestBody = (
    {sitePrompt, material = false, carbon = false, bootstrap = false,
      via} = {}) => ({
  prompt: sitePrompt,
  options: {
    ...(material ? {design: 'material'} : {}),
    ...(carbon ? {design: 'carbon'} : {}),
    ...(bootstrap ? {design: 'bootstrap'} : {}),
    waitMs: GENERATOR_WAIT_MS,
    client: clientName(via),
  },
});

/**
 * Generate an application from a site description. Called by createApp once
 * appName/targetDir are validated; performs the network stages and extraction,
 * leaving identity, git, and install to the shared pipeline.
 *
 * @returns {Promise<Object>} {ok, ...} — on success includes appId and
 *     claimToken so renderers can surface the CMS claim.
 */
export async function fetchGeneratedApp(
    {sitePrompt, targetDir, onProgress, material = false, carbon = false,
      bootstrap = false, via}) {
  onProgress({
    step: 'generate',
    status: 'start',
    message: 'Generating site with AI (this can take a minute or two)...',
  });

  let res;
  let body;
  try {
    res = await fetch(generatorUrl(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Private testing bypass for the anonymous quota (optional).
        ...(process.env.SPYNE_CLI_GENERATOR_KEY
            ? {'x-generation-key': process.env.SPYNE_CLI_GENERATOR_KEY}
            : {}),
      },
      body: JSON.stringify(
          generatorRequestBody(
              {sitePrompt, material, carbon, bootstrap, via})),
      signal: AbortSignal.timeout(GENERATOR_WAIT_MS),
    });
    body = await res.json().catch(() => ({}));
  } catch (err) {
    onProgress({step: 'generate', status: 'fail', message: 'Generation failed.'});
    return {
      ok: false,
      error: {
        code: 'GENERATION_UNREACHABLE',
        message: `Could not reach the generator: ${err.message}`,
      },
    };
  }

  if (!res.ok || !body.packageUrl) {
    onProgress({step: 'generate', status: 'fail', message: 'Generation failed.'});
    return {ok: false, error: errorFor(res.status, body)};
  }

  // A generator that does not know a design builds the shell's own and says
  // so (body.design). That is not what was asked for: stop before it is
  // downloaded and named for a design it is not in.
  const asked = generatorRequestBody(
      {sitePrompt, material, carbon, bootstrap}).options.design;
  if (asked && body.design && body.design !== asked) {
    onProgress({step: 'generate', status: 'fail', message: 'Generation failed.'});
    return {ok: false, error: designUnavailable(asked, body.design)};
  }

  const pageCount = Array.isArray(body.appModel && body.appModel.content)
      ? body.appModel.content.length
      : undefined;
  onProgress({
    step: 'generate',
    status: 'success',
    message: pageCount
        ? `Site generated (${pageCount} pages).`
        : 'Site generated.',
  });

  onProgress({step: 'download', status: 'start', message: 'Downloading package...'});
  let zipBuffer;
  try {
    const zipRes = await fetch(body.packageUrl,
        {signal: AbortSignal.timeout(120000)});
    if (!zipRes.ok) throw new Error(`HTTP ${zipRes.status}`);
    zipBuffer = Buffer.from(await zipRes.arrayBuffer());
  } catch (err) {
    onProgress({step: 'download', status: 'fail', message: 'Download failed.'});
    return {
      ok: false,
      error: {
        code: 'DOWNLOAD_FAILED',
        message: `Could not download the package: ${err.message}`,
      },
    };
  }
  onProgress({step: 'download', status: 'success', message: 'Package downloaded.'});

  try {
    extractPackage(zipBuffer, targetDir);
  } catch (err) {
    return {
      ok: false,
      error: {
        code: 'EXTRACT_FAILED',
        message: `Could not extract the package: ${err.message}`,
      },
    };
  }

  return {
    ok: true,
    appId: body.appId,
    claimToken: body.claimToken,
    photos: summarizePhotos(body.imageManifest),
  };
}
