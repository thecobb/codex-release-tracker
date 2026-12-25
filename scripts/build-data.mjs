import { mkdir, writeFile } from 'node:fs/promises';
import { classifyReleaseObject } from './lib/classifier.mjs';
import { fetchAllReleases, fetchRepoFile, fetchText, repoParts } from './lib/github.mjs';
import { parseCodexChangelogHtml } from './lib/changelog.mjs';
import { collectCodexArtifacts, stripArtifactContents, writeCodexArtifactMarkdown } from './lib/codex-artifacts.mjs';

const repoFullName = process.env.TRACK_REPO || 'openai/codex';
const { owner, repo } = repoParts(repoFullName);
const changelogUrl = process.env.CODEX_CHANGELOG_URL || 'https://developers.openai.com/codex/changelog';
const monthsDefault = Number.parseInt(process.env.MONTHS_DEFAULT || '3', 10);
const maxReleasePages = Number.parseInt(process.env.MAX_RELEASE_PAGES || '200', 10);
const artifactTagLimit = Number.parseInt(process.env.ARTIFACT_TAG_LIMIT || '16', 10);
const userAgent = process.env.USER_AGENT || `codex-release-radar/1.0 (+https://github.com/${owner}/codex-release-tracker)`;
const token = process.env.GITHUB_TOKEN;

function defaultSinceFromLatest(releases) {
  const latestDate = releases[0]?.publishedAt || new Date().toISOString();
  const since = new Date(latestDate);
  since.setMonth(since.getMonth() - monthsDefault);
  return since.toISOString();
}

async function maybeFetchCodexChangelog() {
  if (!changelogUrl) return [];
  try {
    const html = await fetchText(changelogUrl, { userAgent });
    return parseCodexChangelogHtml(html, changelogUrl).slice(0, 300);
  } catch (err) {
    console.warn(`Could not fetch Codex changelog (${err.message}); continuing with GitHub releases only.`);
    return [];
  }
}

const raw = await fetchAllReleases({ owner, repo, maxPages: maxReleasePages, token, userAgent });
const releases = raw.map(rel => classifyReleaseObject({ ...rel, owner, repo }));
const changelogEntries = await maybeFetchCodexChangelog();
const generatedAt = new Date().toISOString();

const artifacts = await collectCodexArtifacts({
  owner,
  repo,
  releases,
  tagLimit: artifactTagLimit,
  fetchFile: ({ ref, path }) => fetchRepoFile({ owner, repo, ref, path, token, userAgent }),
});

const generatedMarkdown = await writeCodexArtifactMarkdown(artifacts, process.cwd());
if (artifacts.metadata) artifacts.metadata.generatedMarkdown = generatedMarkdown;
stripArtifactContents(artifacts);

const data = {
  schemaVersion: 2,
  generatedAt,
  source: {
    owner,
    repo,
    repoFullName: `${owner}/${repo}`,
    releasesUrl: `https://github.com/${owner}/${repo}/releases`,
    apiBase: `https://api.github.com/repos/${owner}/${repo}/releases`,
    changelogUrl,
    defaultRepo: 'openai/codex',
  },
  defaults: { months: monthsDefault, since: defaultSinceFromLatest(releases) },
  releaseCount: releases.length,
  stableCount: releases.filter(r => !r.prerelease).length,
  latest: releases[0]
    ? { tag: releases[0].tag, version: releases[0].version, publishedAt: releases[0].publishedAt, url: releases[0].url }
    : null,
  changelog: {
    sourceUrl: changelogUrl,
    entryCount: changelogEntries.length,
    entries: changelogEntries,
  },
  artifacts,
  releases,
};

await mkdir('data', { recursive: true });
await writeFile('data/releases.json', JSON.stringify(data, null, 2) + '\n', 'utf8');
console.log(`Wrote ${releases.length} GitHub releases, ${changelogEntries.length} Codex changelog entries, and ${artifacts.metadata?.featureFlagCount || 0} feature flags to data/releases.json`);
