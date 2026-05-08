import { classifyReleaseObject } from './scripts/lib/classifier.mjs';

const state = {
  data: null,
  releases: [],
  visible: [],
  showAll: false,
  activeChip: null,
  sourceLabel: 'local index',
};

const $ = (id) => document.getElementById(id);
const relTemplate = $('release-template');
const fmtDate = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

function formatDate(value) {
  if (!value) return 'unknown date';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'unknown date';
  return fmtDate.format(date);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
}

function repoFromInput() {
  const repo = $('repo-input').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('Use GitHub repo format owner/repo.');
  return repo;
}

function monthsAgoFromLatest(data) {
  return new Date(data.defaults?.since || Date.now() - 90 * 864e5);
}

function scoreSort(a, b) {
  return (b.summary?.score || 0) - (a.summary?.score || 0) || new Date(b.publishedAt) - new Date(a.publishedAt);
}

function releaseSearchText(rel) {
  return [
    rel.tag, rel.version, rel.name, rel.summary?.headline,
    ...(rel.summary?.reasons || []),
    ...(rel.summary?.filterLabels || []),
    ...(rel.items || []).slice(0, 120).map(i => `${i.section} ${i.text} ${(i.labels || []).join(' ')}`),
  ].join(' ').toLowerCase();
}

function labelForImportance(level) {
  if (level === 'high') return 'High attention';
  if (level === 'medium') return 'Medium';
  return 'Routine';
}

function matchesChip(rel, chip) {
  if (!chip) return true;
  return rel.summary?.filterLabels?.includes(chip) || false;
}

function baseVisibleReleases() {
  let releases = [...state.releases];
  if (!state.showAll) {
    const since = monthsAgoFromLatest(state.data);
    releases = releases.filter(rel => new Date(rel.publishedAt) >= since);
  }
  return releases;
}

function applyFilters() {
  const q = $('search').value.trim().toLowerCase();
  const importance = $('importance-filter').value;
  const releaseType = $('release-type').value;
  let releases = baseVisibleReleases();

  if (releaseType === 'stable') releases = releases.filter(rel => !rel.prerelease);
  if (releaseType === 'prerelease') releases = releases.filter(rel => rel.prerelease);

  if (importance === 'high') releases = releases.filter(rel => rel.summary?.importance === 'high');
  if (importance === 'medium') releases = releases.filter(rel => ['high', 'medium'].includes(rel.summary?.importance));
  if (importance === 'routine') releases = releases.filter(rel => rel.summary?.importance === 'routine');

  if (state.activeChip) releases = releases.filter(rel => matchesChip(rel, state.activeChip));
  if (q) releases = releases.filter(rel => releaseSearchText(rel).includes(q));

  state.visible = releases;
  render();
}

function renderSummary() {
  const latest = state.data.latest;
  $('latest-version').textContent = latest?.tag || '—';
  $('latest-date').textContent = latest ? formatDate(latest.publishedAt) : '—';
  $('showing-count').textContent = state.visible.length.toLocaleString();
  $('showing-mode').textContent = state.showAll ? `of ${state.releases.length} indexed releases` : `last ${state.data.defaults?.months || 3} months`;
  $('high-count').textContent = state.visible.filter(r => r.summary?.importance === 'high').length.toLocaleString();

  const artifactMeta = state.data.artifacts?.metadata;
  const promptCount = artifactMeta?.promptFileCount || 0;
  const flagCount = artifactMeta?.featureFlagCount || 0;
  $('artifact-count').textContent = promptCount || flagCount ? `${promptCount}/${flagCount}` : '—';
  $('artifact-label').textContent = promptCount || flagCount ? 'prompt files / flags' : 'generic repo mode';
}

function renderDigest() {
  const digest = [...state.visible]
    .filter(r => r.summary?.importance !== 'routine' || (r.summary?.filterLabels || []).some(x => ['model', 'prompts', 'flags', 'security'].includes(x)))
    .sort(scoreSort)
    .slice(0, 8);
  const container = $('digest-list');
  container.textContent = '';
  if (!digest.length) {
    container.innerHTML = '<p class="muted">No prioritized releases match the current filters.</p>';
    return;
  }
  for (const rel of digest) {
    const item = document.createElement('article');
    item.className = 'digest-item';
    const reasons = rel.summary?.reasons?.slice(0, 2).join(' · ') || 'Notable release activity';
    item.innerHTML = `
      <h3><a href="${rel.url}">${escapeHtml(rel.tag)}</a></h3>
      <p><strong>${labelForImportance(rel.summary?.importance)}</strong> · ${formatDate(rel.publishedAt)}</p>
      <p>${escapeHtml(rel.summary?.headline || '')}</p>
      <p>${escapeHtml(reasons)}</p>
    `;
    container.append(item);
  }
}

function renderArtifacts() {
  const artifacts = state.data.artifacts;
  const summary = $('artifact-summary');
  const links = $('artifact-links');
  const prompts = $('prompt-artifacts');
  const flags = $('feature-flags');
  summary.textContent = '';
  links.textContent = '';
  prompts.textContent = '';
  flags.textContent = '';

  if (!artifacts?.available) {
    summary.innerHTML = `<p class="muted">${escapeHtml(artifacts?.reason || 'No Codex-specific artifact archive is available for this source.')}</p>`;
    return;
  }

  const meta = artifacts.metadata || {};
  summary.innerHTML = `
    <article class="artifact-stat"><strong>${escapeHtml(artifacts.latestTag || '—')}</strong><span>latest artifact tag</span></article>
    <article class="artifact-stat"><strong>${meta.promptFileCount || 0}</strong><span>prompt/doc artifacts</span></article>
    <article class="artifact-stat"><strong>${meta.featureFlagCount || 0}</strong><span>feature flags</span></article>
    <article class="artifact-stat"><strong>${meta.tagsIndexed || 0}</strong><span>tags indexed</span></article>
  `;

  for (const relPath of meta.generatedMarkdown || []) {
    const a = document.createElement('a');
    a.href = relPath;
    a.textContent = relPath;
    links.append(a);
  }

  const promptRows = artifacts.promptFiles || [];
  if (!promptRows.length) prompts.innerHTML = '<p class="muted">No prompt artifacts found.</p>';
  for (const prompt of promptRows.slice().sort((a, b) => b.tokens - a.tokens)) {
    const card = document.createElement('article');
    card.className = 'mini-card';
    card.innerHTML = `
      <h4><a href="${prompt.url || '#'}">${escapeHtml(prompt.id)}</a></h4>
      <p>${escapeHtml(prompt.category)} · ${Number(prompt.tokens || 0).toLocaleString()} est. tokens · ${Number(prompt.lines || 0).toLocaleString()} lines</p>
      <p><code>${escapeHtml(prompt.path)}</code></p>
      <p>${escapeHtml(prompt.excerpt || '')}</p>
    `;
    prompts.append(card);
  }

  const flagRows = artifacts.featureFlags || [];
  if (!flagRows.length) flags.innerHTML = '<p class="muted">No feature flags found.</p>';
  for (const flag of flagRows.slice(0, 40)) {
    const card = document.createElement('article');
    card.className = 'mini-card flag-card';
    card.innerHTML = `
      <h4><code>${escapeHtml(flag.key || flag.name)}</code></h4>
      <p>${escapeHtml(flag.stage || 'Unknown')} ${flag.defaultEnabled === null || flag.defaultEnabled === undefined ? '' : `· default ${flag.defaultEnabled}`}</p>
      <p>${escapeHtml(flag.description || flag.menuDescription || '')}</p>
    `;
    flags.append(card);
  }
}

function renderReleaseList() {
  const list = $('release-list');
  list.textContent = '';
  if (!state.visible.length) {
    const empty = document.createElement('article');
    empty.className = 'release-card';
    empty.textContent = 'No releases match the current filters.';
    list.append(empty);
    return;
  }
  for (const rel of state.visible) {
    const node = relTemplate.content.cloneNode(true);
    const card = node.querySelector('.release-card');
    const link = node.querySelector('.release-link');
    const badge = node.querySelector('.importance-badge');
    const pre = node.querySelector('.pre-badge');
    const meta = node.querySelector('.release-meta');
    const headline = node.querySelector('.headline');
    const reasons = node.querySelector('.reason-list');
    const topItems = node.querySelector('.top-items');

    link.href = rel.url;
    link.textContent = rel.tag;
    badge.className = `importance-badge ${rel.summary?.importance || 'routine'}`;
    badge.textContent = labelForImportance(rel.summary?.importance);
    pre.hidden = !rel.prerelease;
    meta.textContent = `${formatDate(rel.publishedAt)} · ${rel.items?.length || 0} parsed changes · score ${Math.round(rel.summary?.score || 0)} · ${rel.assetsCount || 0} assets`;
    headline.textContent = rel.summary?.headline || 'Release notes available.';

    const reasonTexts = rel.summary?.reasons?.length ? rel.summary.reasons : ['No strong keyword signals; skim when convenient.'];
    for (const reason of reasonTexts.slice(0, 5)) {
      const span = document.createElement('span');
      span.className = 'label';
      span.textContent = reason;
      reasons.append(span);
    }

    const top = rel.summary?.topItems?.length ? rel.summary.topItems : (rel.items || []).slice(0, 5);
    for (const item of top.slice(0, 8)) {
      const li = document.createElement('li');
      const labels = item.labels?.length ? ` · ${item.labels.join(', ')}` : '';
      li.innerHTML = `${escapeHtml(item.text)}<small>${escapeHtml(item.section || 'Notes')}${escapeHtml(labels)}</small>`;
      topItems.append(li);
    }

    list.append(card);
  }
}

function resetCompareOptions() {
  $('compare-from').replaceChildren();
  $('compare-to').replaceChildren();
}

function renderCompareOptions() {
  const from = $('compare-from');
  const to = $('compare-to');
  const stable = state.releases.filter(r => !r.prerelease);
  if (from.dataset.source === state.data.source?.repoFullName && from.options.length === stable.length) return;
  resetCompareOptions();
  from.dataset.source = state.data.source?.repoFullName || 'unknown';
  for (const rel of stable) {
    const a = new Option(`${rel.tag} (${formatDate(rel.publishedAt)})`, rel.tag);
    const b = new Option(`${rel.tag} (${formatDate(rel.publishedAt)})`, rel.tag);
    from.add(a);
    to.add(b);
  }
  if (to.options.length > 0) to.selectedIndex = 0;
  if (from.options.length > 1) from.selectedIndex = Math.min(5, from.options.length - 1);
  renderCompare();
}

function renderCompare() {
  const fromTag = $('compare-from').value;
  const toTag = $('compare-to').value;
  const stable = state.releases.filter(r => !r.prerelease);
  const fromIndex = stable.findIndex(r => r.tag === fromTag);
  const toIndex = stable.findIndex(r => r.tag === toTag);
  const output = $('compare-output');
  if (fromIndex < 0 || toIndex < 0) {
    output.innerHTML = '<p class="muted">Need at least two stable releases for compare mode.</p>';
    return;
  }
  const older = Math.max(fromIndex, toIndex);
  const newer = Math.min(fromIndex, toIndex);
  const span = stable.slice(newer, older + 1);
  const top = [...span].sort(scoreSort).slice(0, 6);
  const counts = ['security', 'model', 'prompts', 'flags', 'tools', 'codex-platform'].map(label => [label, span.filter(r => r.summary?.filterLabels?.includes(label)).length]);
  output.innerHTML = `
    <p><strong>${span.length}</strong> stable releases included, from <strong>${stable[older].tag}</strong> through <strong>${stable[newer].tag}</strong>. ${counts.map(([k, v]) => `${v} ${k}`).join(', ')}.</p>
    <ul>${top.map(r => `<li><a href="${r.url}">${escapeHtml(r.tag)}</a>: ${escapeHtml(r.summary?.headline || '')}</li>`).join('')}</ul>
  `;
}

function renderChangelog() {
  const container = $('changelog-list');
  container.textContent = '';
  const q = $('search').value.trim().toLowerCase();
  let entries = state.data.changelog?.entries || [];
  if (state.activeChip) entries = entries.filter(e => e.summary?.filterLabels?.includes(state.activeChip));
  if (q) entries = entries.filter(e => [e.title, e.category, e.summary, ...(e.items || [])].join(' ').toLowerCase().includes(q));
  entries = entries.slice(0, state.showAll ? 80 : 14);
  if (!entries.length) {
    container.innerHTML = '<p class="muted">No developer changelog entries match the current filters, or the current source is not using the Codex changelog.</p>';
    return;
  }
  for (const entry of entries) {
    const item = document.createElement('article');
    item.className = 'changelog-item';
    const labels = entry.summary?.filterLabels?.slice(0, 5).map(x => `<span class="label">${escapeHtml(x)}</span>`).join('') || '';
    item.innerHTML = `
      <h3><a href="${entry.url}">${escapeHtml(entry.title)}</a></h3>
      <p><strong>${formatDate(entry.date)}</strong> · ${escapeHtml(entry.category || 'General')} · ${labelForImportance(entry.summary?.importance)}</p>
      <p>${escapeHtml(entry.summary || '')}</p>
      <div class="reason-list">${labels}</div>
    `;
    container.append(item);
  }
}

function render() {
  renderSummary();
  renderDigest();
  renderArtifacts();
  renderCompareOptions();
  renderCompare();
  renderChangelog();
  renderReleaseList();
}

function showApp() {
  for (const id of ['summary-grid', 'controls', 'digest', 'artifacts', 'compare', 'changelog', 'release-list']) $(id).hidden = false;
}

function acceptData(data, sourceLabel = 'local index') {
  state.data = data;
  state.releases = data.releases || [];
  state.sourceLabel = sourceLabel;
  $('repo-input').value = data.source?.repoFullName || `${data.source?.owner || 'openai'}/${data.source?.repo || 'codex'}`;
  if (data.source?.changelogUrl) $('changelog-input').value = data.source.changelogUrl;
  $('load-status').textContent = `Loaded ${data.releaseCount || state.releases.length} releases from ${sourceLabel}. Data generated ${formatDate(data.generatedAt)}.`;
  showApp();
  applyFilters();
}

async function loadLocalData() {
  const res = await fetch('data/releases.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load local release index: ${res.status}`);
  return res.json();
}

async function fetchLiveReleases(repoFullName, maxPages = 3) {
  const releases = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await fetch(`https://api.github.com/repos/${repoFullName}/releases?per_page=100&page=${page}`, {
      headers: { 'Accept': 'application/vnd.github+json' },
    });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    const batch = await res.json();
    if (!batch.length) break;
    releases.push(...batch);
    if (batch.length < 100) break;
  }
  return releases;
}

function liveDataFromReleases(repoFullName, rawReleases, changelogUrl = '') {
  const [owner, repo] = repoFullName.split('/');
  const releases = rawReleases.map(rel => classifyReleaseObject({ ...rel, owner, repo }));
  const latestDate = releases[0]?.publishedAt || new Date().toISOString();
  const since = new Date(latestDate);
  since.setMonth(since.getMonth() - 3);
  return {
    schemaVersion: 2,
    generatedAt: new Date().toISOString(),
    source: {
      owner,
      repo,
      repoFullName,
      releasesUrl: `https://github.com/${repoFullName}/releases`,
      apiBase: `https://api.github.com/repos/${repoFullName}/releases`,
      changelogUrl,
      defaultRepo: 'openai/codex',
    },
    defaults: { months: 3, since: since.toISOString() },
    releaseCount: releases.length,
    stableCount: releases.filter(r => !r.prerelease).length,
    latest: releases[0] ? { tag: releases[0].tag, version: releases[0].version, publishedAt: releases[0].publishedAt, url: releases[0].url } : null,
    changelog: { sourceUrl: changelogUrl, entryCount: 0, entries: [] },
    artifacts: { available: false, reason: 'Live browser reloads fetch GitHub releases only. Run npm run build:data to regenerate Codex prompt/flag artifacts.', metadata: { promptFileCount: 0, featureFlagCount: 0, tagsIndexed: 0 }, promptFiles: [], featureFlags: [], deltas: [] },
    releases,
  };
}

async function applySourceForm(event) {
  event?.preventDefault();
  const repoFullName = repoFromInput();
  const changelogUrl = $('changelog-input').value.trim();
  $('apply-source').disabled = true;
  $('load-status').textContent = `Fetching latest GitHub releases for ${repoFullName}…`;
  try {
    const raw = await fetchLiveReleases(repoFullName);
    const data = liveDataFromReleases(repoFullName, raw, changelogUrl);
    localStorage.setItem('codex-release-radar.repo', repoFullName);
    const url = new URL(window.location.href);
    url.searchParams.set('repo', repoFullName);
    if (changelogUrl) url.searchParams.set('changelog', changelogUrl);
    history.replaceState(null, '', url);
    resetCompareOptions();
    acceptData(data, `live GitHub API (${repoFullName})`);
  } catch (err) {
    $('load-status').textContent = `Live reload failed for ${repoFullName}: ${err.message}. Still using ${state.sourceLabel}.`;
  } finally {
    $('apply-source').disabled = false;
  }
}

async function tryLiveRefresh() {
  try {
    $('refresh-live').disabled = true;
    await applySourceForm();
  } finally {
    $('refresh-live').disabled = false;
  }
}

async function resetSource() {
  localStorage.removeItem('codex-release-radar.repo');
  $('repo-input').value = 'openai/codex';
  $('changelog-input').value = 'https://developers.openai.com/codex/changelog';
  history.replaceState(null, '', window.location.pathname);
  resetCompareOptions();
  const data = await loadLocalData();
  acceptData(data, 'local Codex index');
}

$('load-default').addEventListener('click', () => { state.showAll = false; applyFilters(); });
$('load-all').addEventListener('click', () => { state.showAll = true; applyFilters(); });
$('refresh-live').addEventListener('click', tryLiveRefresh);
$('source-form').addEventListener('submit', applySourceForm);
$('reset-source').addEventListener('click', resetSource);
$('search').addEventListener('input', applyFilters);
$('importance-filter').addEventListener('change', applyFilters);
$('release-type').addEventListener('change', applyFilters);
$('compare-from').addEventListener('change', renderCompare);
$('compare-to').addEventListener('change', renderCompare);

for (const chip of document.querySelectorAll('.chip')) {
  chip.addEventListener('click', () => {
    const filter = chip.dataset.filter;
    if (filter === 'clear') state.activeChip = null;
    else state.activeChip = state.activeChip === filter ? null : filter;
    for (const c of document.querySelectorAll('.chip')) c.classList.toggle('active', c.dataset.filter === state.activeChip);
    applyFilters();
  });
}

const params = new URLSearchParams(window.location.search);
const requestedRepo = params.get('repo') || localStorage.getItem('codex-release-radar.repo');
const requestedChangelog = params.get('changelog');
if (requestedRepo) $('repo-input').value = requestedRepo;
if (requestedChangelog) $('changelog-input').value = requestedChangelog;

loadLocalData()
  .then(data => {
    if (requestedRepo && requestedRepo !== data.source?.repoFullName) return applySourceForm();
    acceptData(data, 'local Codex index');
  })
  .catch(err => {
    $('load-status').textContent = `${err.message}. This deployment is missing data/releases.json; rebuild with npm run build:data.`;
  });
