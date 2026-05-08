import { readFile } from 'node:fs/promises';
import { classifyReleaseObject } from './lib/classifier.mjs';

const data = JSON.parse(await readFile('data/releases.json', 'utf8'));
const failures = [];

if (data.schemaVersion !== 2) failures.push('expected schemaVersion 2');
if (!data.source?.repoFullName) failures.push('missing source repoFullName');
if (!data.latest?.tag) failures.push('missing latest release tag');
if (!Array.isArray(data.releases) || data.releases.length !== data.releaseCount) failures.push('releaseCount mismatch');
if (!data.defaults?.since) failures.push('missing default since window');

for (const rel of data.releases.slice(0, 10)) {
  if (!rel.tag || !rel.url || !rel.publishedAt) failures.push(`release missing basics: ${rel.tag || '(unknown)'}`);
  if (!rel.summary || !Array.isArray(rel.items)) failures.push(`release missing summary/items: ${rel.tag}`);
  if (!Array.isArray(rel.summary.filterLabels)) failures.push(`release missing filterLabels: ${rel.tag}`);
}

if (data.source.repoFullName === 'openai/codex') {
  if (!data.changelog || !Array.isArray(data.changelog.entries)) failures.push('missing Codex changelog entries array');
  if (!data.artifacts?.metadata) failures.push('missing Codex artifact metadata');
}

const smoke = classifyReleaseObject({
  tag_name: 'v0.0.0-test',
  name: 'Smoke test',
  html_url: 'https://example.test/release',
  published_at: new Date().toISOString(),
  body: '## Security\n- Harden sandbox approval prompts.\n## New Features\n- Added GPT-5-Codex model picker support.',
});
if (smoke.summary.importance !== 'high') failures.push('classifier smoke test did not mark high-importance release');

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`OK: ${data.releaseCount} releases, latest ${data.latest.tag}`);
