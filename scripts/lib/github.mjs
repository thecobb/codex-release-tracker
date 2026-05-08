import { Buffer } from 'node:buffer';

export function repoParts(repoFullName = '') {
  const [owner, repo] = String(repoFullName).trim().replace(/^https:\/\/github\.com\//, '').split('/');
  if (!owner || !repo) throw new Error(`Expected owner/repo, received ${repoFullName}`);
  return { owner, repo: repo.replace(/\.git$/, '') };
}

export function encodePath(path) {
  return String(path).split('/').map(encodeURIComponent).join('/');
}

export function githubHeaders({ token = process.env.GITHUB_TOKEN, userAgent = 'codex-release-radar/1.0' } = {}) {
  const headers = {
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': userAgent,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function fetchJson(url, options = {}) {
  const res = await fetch(url, { headers: githubHeaders(options) });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${res.status} ${res.statusText} for ${url}${body ? `: ${body.slice(0, 200)}` : ''}`);
  }
  return res.json();
}

export async function fetchText(url, options = {}) {
  const headers = options.github ? githubHeaders(options) : { 'User-Agent': options.userAgent || 'codex-release-radar/1.0' };
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.text();
}

export async function fetchAllReleases({ owner, repo, maxPages = 50, perPage = 100, token, userAgent } = {}) {
  const releases = [];
  for (let page = 1; page <= maxPages; page++) {
    const url = `https://api.github.com/repos/${owner}/${repo}/releases?per_page=${perPage}&page=${page}`;
    const batch = await fetchJson(url, { token, userAgent });
    if (!Array.isArray(batch) || batch.length === 0) break;
    releases.push(...batch);
    if (batch.length < perPage) break;
  }
  return releases;
}

export async function fetchRepoFile({ owner, repo, ref = 'main', path, token, userAgent } = {}) {
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${encodePath(path)}?ref=${encodeURIComponent(ref)}`;
  const data = await fetchJson(url, { token, userAgent });
  if (Array.isArray(data)) throw new Error(`${path} at ${ref} is a directory, not a file`);
  if (data.encoding === 'base64' && data.content) {
    return Buffer.from(data.content, 'base64').toString('utf8');
  }
  if (typeof data.content === 'string') return data.content;
  throw new Error(`No file content returned for ${path} at ${ref}`);
}

export function releaseCompareUrl({ owner, repo, from, to }) {
  return `https://github.com/${owner}/${repo}/compare/${encodeURIComponent(from)}...${encodeURIComponent(to)}`;
}
