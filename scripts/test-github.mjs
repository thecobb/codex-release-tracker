// The release list of openai/codex is large (about 33 MB per 100 releases).
// GitHub answers such pages with a 504 or a cut-off body about a third of the
// time, so the build asks for smaller pages and retries.
import { fetchAllReleases, fetchJson } from './lib/github.mjs';

const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); };
const realFetch = globalThis.fetch;

async function withFetch(handler, run) {
  const urls = [];
  globalThis.fetch = async (url) => { urls.push(String(url)); return handler(new URL(url), urls.length); };
  try { return { value: await run(), urls }; } catch (error) { return { error, urls }; } finally { globalThis.fetch = realFetch; }
}
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const quick = { retryDelayMs: 0 };

const slow = await withFetch((url, n) => (n === 1 ? json({ message: 'timeout' }, 504) : json({ ok: true })), () => fetchJson('https://api.github.com/x', quick));
check(slow.value?.ok === true, `504 was not retried: ${slow.error?.message}`);

const cut = await withFetch((url, n) => (n === 1 ? new Response('[{"tag_name":') : json([1])), () => fetchJson('https://api.github.com/x', quick));
check(cut.value?.length === 1, `cut-off body was not retried: ${cut.error?.message}`);

const down = await withFetch(() => json({ message: 'timeout' }, 504), () => fetchJson('https://api.github.com/x', quick));
check(/^504 /.test(down.error?.message || '') && down.urls.length === 4, `a lasting 504 should fail after 4 tries: ${down.urls.length}, ${down.error?.message}`);

// Missing prompt files are normal, so a 404 must fail at once.
const missing = await withFetch(() => json({ message: 'Not Found' }, 404), () => fetchJson('https://api.github.com/x', quick));
check(/^404 /.test(missing.error?.message || '') && missing.urls.length === 1, `404 was retried ${missing.urls.length - 1} times`);

// GitHub cannot answer big pages in time, and the list must not be cut short.
const total = 1650;
const list = await withFetch((url) => {
  const size = Number(url.searchParams.get('per_page'));
  const start = (Number(url.searchParams.get('page')) - 1) * size;
  if (size > 30) return json({ message: 'timeout' }, 504);
  return json(Array.from({ length: Math.max(0, Math.min(size, total - start)) }, (_, i) => ({ id: start + i })));
}, () => fetchAllReleases({ owner: 'o', repo: 'r', ...quick }));
check(list.value?.length === total, `expected ${total} releases, got ${list.value?.length} ${list.error?.message || ''}`);
check(new Set(list.value?.map(r => r.id)).size === total, 'releases repeated or missing across pages');

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('OK: GitHub reads retry, and the release list is complete');
