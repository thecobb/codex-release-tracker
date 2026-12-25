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
  const { retries = 3, retryDelayMs = 2000 } = options;
  for (let attempt = 0; ; attempt++) {
    let error;
    try {
      const res = await fetch(url, { headers: githubHeaders(options) });
      if (res.ok) return await res.json();
      const body = await res.text().catch(() => '');
      error = new Error(`${res.status} ${res.statusText} for ${url}${body ? `: ${body.slice(0, 200)}` : ''}`);
      // A 4xx is GitHub's answer (a missing file, a used-up rate limit).
      if (res.status < 500) attempt = retries;
    } catch (err) {
      // The connection or the body was cut off.
      error = new Error(`${err.message} for ${url}`, { cause: err });
    }
    if (attempt >= retries) throw error;
    await new Promise(resolve => setTimeout(resolve, retryDelayMs * 2 ** attempt));
  }
}

export async function fetchText(url, options = {}) {
  const headers = options.github ? githubHeaders(options) : { 'User-Agent': options.userAgent || 'codex-release-radar/1.0' };
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.text();
}

// 30 per page: openai/codex releases carry so many assets that GitHub often
// times out on pages of 100.
export async function fetchAllReleases({ owner, repo, maxPages = 200, perPage = 30, ...options } = {}) {
  const releases = [];
  for (let page = 1; page <= maxPages; page++) {
    const url = `https://api.github.com/repos/${owner}/${repo}/releases?per_page=${perPage}&page=${page}`;
    const batch = await fetchJson(url, options);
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
