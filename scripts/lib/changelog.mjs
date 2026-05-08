import { classifyChangelogEntry, plain } from './classifier.mjs';

const NOISE = new Set([
  '*',
  'View details',
  'All updates',
  'General',
  'Codex app',
  'Codex CLI',
  'Releases',
  'Changelog',
]);

function decodeEntities(text) {
  return String(text)
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

export function htmlToText(html = '') {
  return decodeEntities(String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|section|article|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s+/g, '\n')
    .replace(/\n{3,}/g, '\n\n'));
}

function cleanLines(text) {
  return text.split('\n')
    .map(line => line.trim())
    .filter(line => line && !NOISE.has(line));
}

function inferCategory(title = '') {
  if (/\bCLI\b/i.test(title)) return 'Codex CLI';
  if (/\bapp\b|Chrome|Windows/i.test(title)) return 'Codex app';
  if (/\bGPT[-‑]/i.test(title)) return 'Model';
  if (/API|SDK/i.test(title)) return 'API/SDK';
  return 'General';
}

function inferVersion(title = '') {
  const m = title.match(/(?:Codex CLI\s+)?(\d+\.\d+\.\d+(?:[-.][\w.]+)?)/i);
  return m ? m[1] : null;
}

export function parseCodexChangelogHtml(html, sourceUrl = 'https://developers.openai.com/codex/changelog') {
  const text = htmlToText(html);
  let lines = cleanLines(text);
  const start = lines.findIndex(line => /^Codex changelog$/i.test(line));
  if (start >= 0) lines = lines.slice(start + 1);

  const entries = [];
  for (let i = 0; i < lines.length; i++) {
    const date = lines[i];
    if (!/^20\d{2}-\d{2}-\d{2}$/.test(date)) continue;

    let cursor = i + 1;
    while (cursor < lines.length && (NOISE.has(lines[cursor]) || /^\$\s+/.test(lines[cursor]))) cursor++;
    const title = lines[cursor] || `Codex update ${date}`;
    cursor++;

    const body = [];
    while (cursor < lines.length && !/^20\d{2}-\d{2}-\d{2}$/.test(lines[cursor]) && !/^##?\s+[A-Z][a-z]+\s+20\d{2}$/.test(lines[cursor])) {
      const line = lines[cursor];
      if (line && !NOISE.has(line) && !/^\$\s+npm install/.test(line)) body.push(line);
      cursor++;
    }

    const compactBody = body
      .filter(line => !/^Full Changelog:/i.test(line))
      .slice(0, 18);
    const summary = plain(compactBody.join(' ')).slice(0, 800);
    entries.push(classifyChangelogEntry({
      date,
      title: plain(title),
      version: inferVersion(title),
      category: inferCategory(title),
      url: `${sourceUrl}#${date}`,
      summary,
      items: compactBody.slice(0, 12),
    }));
  }

  const seen = new Set();
  return entries.filter(entry => {
    const key = `${entry.date}:${entry.title}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
