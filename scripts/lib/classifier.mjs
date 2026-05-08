const CODEx_FOCUS_KEYWORDS = [
  { id: 'model', re: /\b(gpt[-‑]?[0-9][\w.\-]*|codex[-‑]?(?:max|mini|spark)?|model picker|reasoning effort|context window|compaction)\b/i, weight: 14 },
  { id: 'prompt', re: /\b(prompt|system prompt|instruction|instructions|agents\.md|custom prompts?|skills?|apply_patch guidance)\b/i, weight: 12 },
  { id: 'feature flags', re: /\b(feature flags?|flag|gated|gate|rollout|experimental|stable|deprecated|removed compatibility)\b/i, weight: 12 },
  { id: 'tools', re: /\b(tool_search|tools?|exec|shell|apply_patch|request_permissions|computer use|browser use|image generation)\b/i, weight: 9 },
  { id: 'mcp/plugins', re: /\b(mcp|plugins?|marketplace|connector|apps?|hooks?)\b/i, weight: 8 },
  { id: 'memory/subagents', re: /\b(memory|memories|chronicle|goals?|subagents?|multi-agent|agent graph|thread store)\b/i, weight: 8 },
  { id: 'cli/tui', re: /\b(cli|tui|terminal|slash command|command palette|keymap|vim|tmux|zsh|powershell|npm install)\b/i, weight: 7 },
  { id: 'ide/app/web', re: /\b(ide|vscode|cursor|app|desktop|chrome extension|web|cloud|github action)\b/i, weight: 7 },
  { id: 'platform/os', re: /\b(windows|macos|linux|wsl|sandbox|bubblewrap|bwrap|landlock|pty|conpty)\b/i, weight: 7 },
  { id: 'config/api', re: /\b(config(?:uration)?|config\.toml|schema|protocol|api|sdk|app-server|responses|websocket)\b/i, weight: 7 },
];

const SECURITY_STRONG_KEYWORDS = [
  { id: 'cve', re: /\bCVE-?\d{4}-\d+\b|\bcve\b/i, weight: 24 },
  { id: 'vulnerability', re: /\bvulnerab(?:ility|ilities|le)\b/i, weight: 22 },
  { id: 'exploit', re: /\bexploit(?:ed|able|s)?\b/i, weight: 22 },
  { id: 'rce', re: /\brce\b|remote code execution/i, weight: 24 },
  { id: 'sandbox escape', re: /\bsandbox escape\b/i, weight: 22 },
  { id: 'prompt injection', re: /\bprompt injection\b/i, weight: 20 },
  { id: 'path traversal', re: /\bpath traversal\b|directory traversal|symlink traversal/i, weight: 20 },
  { id: 'secret leak', re: /\b(secret|token|credential|cookie)\s+(leak|exposure|exfiltration|disclosure)\b|\bleak(?:ed|s|ing)?\s+(secret|token|credential|cookie)s?\b/i, weight: 20 },
  { id: 'auth bypass', re: /\b(auth(?:entication)?|permission|approval) bypass\b|bypass(?:es|ed|ing)?\s+(auth|permission|approval)/i, weight: 20 },
  { id: 'unsafe git', re: /\bunsafe\s+git\b|dangerous project config|dangerous config/i, weight: 16 },
];

const SECURITY_CONTEXT_KEYWORDS = [
  { id: 'security', re: /\bsecurity\b/i, weight: 5 },
  { id: 'sandbox', re: /\bsandbox(?:ed|ing)?\b|\bbwrap\b|\bbubblewrap\b|\blandlock\b/i, weight: 5 },
  { id: 'approval', re: /\bapproval(?:s)?\b|\bpermission(?:s)?\b|\bguardian\b/i, weight: 5 },
  { id: 'auth', re: /\bauth(?:entication|orization)?\b|\boauth\b|\blogin\b/i, weight: 4 },
  { id: 'secrets', re: /\bsecret(?:s)?\b|\bcredential(?:s)?\b|\btoken(?:s)?\b|\bapi key\b/i, weight: 4 },
  { id: 'allowlist', re: /\ballowlist\b|\bdenylist\b|\bproxy bypass\b|\bnetwork access\b/i, weight: 4 },
  { id: 'tls/ca', re: /\btls\b|\bcertificate\b|\bcustom ca\b|\bencrypt(?:ed|ion)?\b/i, weight: 4 },
  { id: 'redaction', re: /\bredact(?:ed|ion|s)?\b|\bsanitize(?:d|s|ation)?\b|\btruncate\b/i, weight: 4 },
];

const PLATFORM_KEYWORDS = [
  { id: 'breaking', re: /\bbreaking\b|\bbreaks\b/i, weight: 15 },
  { id: 'migration', re: /\bmigrat(?:e|es|ed|ion|ions)\b|external-agent migration/i, weight: 13 },
  { id: 'deprecation', re: /\bdeprecat(?:e|es|ed|ion)\b|\bremoved?\b|\bremoval\b/i, weight: 10 },
  { id: 'protocol/schema', re: /\b(protocol|schema|api|sdk|app-server|websocket|responses api)\b/i, weight: 8 },
  { id: 'config', re: /\b(config(?:uration)?|config\.toml|managed config|profile|rules?)\b/i, weight: 7 },
  { id: 'runtime/os', re: /\b(runtime|sandbox|windows|linux|macos|wsl|bubblewrap|bwrap|pty|conpty|shell|zsh|powershell)\b/i, weight: 7 },
  { id: 'mcp/plugins', re: /\b(mcp|plugin|plugins|marketplace|connector|hooks?)\b/i, weight: 7 },
  { id: 'workspace', re: /\b(workspace|worktree|safe\.directory|branch|git)\b/i, weight: 5 },
];

const QUALITY_KEYWORDS = [
  { id: 'fix', re: /\bfix(?:es|ed)?\b|\bbug fixes?\b/i, weight: 3 },
  { id: 'reliability', re: /\breliab(?:le|ility)|\bstabil(?:ize|ity|izes|ized)|\bharden(?:ed|ing)?\b/i, weight: 5 },
  { id: 'performance', re: /\bperformance\b|\bfaster\b|\bspeed\b|\blatency\b|\bstartup\b|\bhang\b/i, weight: 4 },
  { id: 'diagnostics', re: /\bdiagnostic(?:s)?\b|\btelemetry\b|\banalytics\b|\bstatus\b|\blogs?\b|\btrace\b/i, weight: 4 },
  { id: 'ux/ui', re: /\bux\b|\bui\b|\binterface\b|\baccessibility\b|\bcomposer\b|\bpicker\b|\bpalette\b/i, weight: 3 },
  { id: 'compatibility', re: /\bcompatib(?:le|ility)\b|\bfallback\b|\bretry\b|\btimeout\b/i, weight: 3 },
];

const SECURITY_ACTION_RE = /\b(fix(?:es|ed)?|harden(?:s|ed|ing)?|protect(?:s|ed|ion)?|prevent(?:s|ed|ing)?|restrict(?:s|ed|ing)?|fail-closed|redact(?:s|ed)?|sanitize(?:s|d)?|escape(?:s|d)?|validate(?:s|d)?|enforce(?:s|d)?|require(?:s|d)?|block(?:s|ed)?|guard(?:s|ed)?|truncate(?:s|d)?)\b/i;

function matchKeywords(text, defs) {
  return defs.filter(k => k.re.test(text)).map(k => k.id);
}

function keywordScore(text, defs) {
  return defs.reduce((sum, k) => sum + (k.re.test(text) ? k.weight : 0), 0);
}

export function plain(text = '') {
  return String(text)
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_~#>]/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitReleaseItems(body = '') {
  const lines = String(body).replace(/\r/g, '').split('\n');
  const items = [];
  let section = 'Notes';
  let current = null;

  function flush() {
    if (current && current.text.trim()) items.push(current);
    current = null;
  }

  for (const line of lines) {
    const heading = line.match(/^(#{1,4})\s+(.+?)\s*$/);
    if (heading) {
      flush();
      section = plain(heading[2]);
      continue;
    }
    const bullet = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.+?)\s*$/);
    if (bullet) {
      flush();
      current = { section, text: bullet[1].trim() };
      continue;
    }
    if (current && /^\s{2,}\S/.test(line)) {
      current.text += ' ' + line.trim();
      continue;
    }
    if (!current && line.trim().length > 35 && !/^```/.test(line)) {
      current = { section, text: line.trim() };
      flush();
    }
  }
  flush();
  return items;
}

export function classifyItem(item) {
  const text = `${item.section} ${item.text}`;
  const strongSecurity = matchKeywords(text, SECURITY_STRONG_KEYWORDS);
  const securityContext = matchKeywords(text, SECURITY_CONTEXT_KEYWORDS);
  const platform = matchKeywords(text, PLATFORM_KEYWORDS);
  const codex = matchKeywords(text, CODEx_FOCUS_KEYWORDS);
  const quality = matchKeywords(text, QUALITY_KEYWORDS);

  const sectionSecurity = /^security|cyber/i.test(item.section);
  const securityContextual = securityContext.length >= 2 && SECURITY_ACTION_RE.test(text);
  const security = (strongSecurity.length || sectionSecurity || securityContextual)
    ? [...new Set([...strongSecurity, ...(sectionSecurity || securityContextual ? securityContext : [])])]
    : [];

  let score = 0;
  score += keywordScore(text, SECURITY_STRONG_KEYWORDS);
  if (securityContextual || sectionSecurity) score += Math.min(14, keywordScore(text, SECURITY_CONTEXT_KEYWORDS));
  score += keywordScore(text, PLATFORM_KEYWORDS);
  score += keywordScore(text, CODEx_FOCUS_KEYWORDS);
  score += keywordScore(text, QUALITY_KEYWORDS);
  if (/^new features?|highlights?|model/i.test(item.section)) score += 7;
  if (/^breaking|migration|deprecat/i.test(item.section)) score += 12;
  if (sectionSecurity) score += 20;

  const labels = [];
  if (security.length) labels.push('security');
  if (platform.length || /^breaking|migration/i.test(item.section)) labels.push('platform');
  if (codex.some(h => ['model'].includes(h))) labels.push('model');
  if (codex.some(h => ['prompt'].includes(h))) labels.push('prompts');
  if (codex.some(h => ['feature flags'].includes(h))) labels.push('flags');
  if (codex.some(h => ['tools', 'mcp/plugins', 'memory/subagents'].includes(h))) labels.push('tools');
  if (codex.some(h => ['cli/tui', 'ide/app/web', 'platform/os', 'config/api'].includes(h))) labels.push('codex-platform');
  if (quality.length) labels.push('quality');

  return {
    section: item.section,
    text: plain(item.text),
    score,
    labels: [...new Set(labels)],
    hits: {
      security: [...new Set(security)],
      platform: [...new Set(platform)],
      codex: [...new Set(codex)],
      quality: [...new Set(quality)],
    },
  };
}

export function semverBits(tag = '') {
  const m = String(tag).match(/(?:rust-v|v)?(\d+)\.(\d+)\.(\d+)(?:[-.]([0-9A-Za-z.-]+))?/);
  if (!m) return null;
  return { major: +m[1], minor: +m[2], patch: +m[3], suffix: m[4] || '' };
}

function releaseTitle(release) {
  return release.name || release.tag_name || release.tag || 'Untitled release';
}

function releaseBody(release) {
  return release.body || release.bodyMarkdown || release.description || '';
}

export function releaseSummary(release, classifiedItems) {
  const items = classifiedItems || splitReleaseItems(releaseBody(release)).map(classifyItem);
  const titleText = releaseTitle(release);
  const titleHits = classifyItem({ section: 'Title', text: titleText });
  const allItems = titleHits.score ? [titleHits, ...items] : items;
  const highlights = items.filter(i => /^highlights?|new features?|model/i.test(i.section)).slice(0, 4);
  const highScore = [...items].sort((a, b) => b.score - a.score).slice(0, 6);
  const allHits = {
    security: [...new Set(allItems.flatMap(i => i.hits.security))],
    platform: [...new Set(allItems.flatMap(i => i.hits.platform))],
    codex: [...new Set(allItems.flatMap(i => i.hits.codex))],
    quality: [...new Set(allItems.flatMap(i => i.hits.quality))],
  };
  const maxItemScore = highScore[0]?.score || titleHits.score || 0;
  const totalScore = allItems.reduce((sum, i) => sum + i.score, 0);
  const labelItemCounts = {
    security: allItems.filter(i => i.labels.includes('security')).length,
    platform: allItems.filter(i => i.labels.includes('platform')).length,
    model: allItems.filter(i => i.labels.includes('model')).length,
    prompts: allItems.filter(i => i.labels.includes('prompts')).length,
    flags: allItems.filter(i => i.labels.includes('flags')).length,
    tools: allItems.filter(i => i.labels.includes('tools')).length,
    codexPlatform: allItems.filter(i => i.labels.includes('codex-platform')).length,
    quality: allItems.filter(i => i.labels.includes('quality')).length,
  };

  const filterLabels = [];
  if (labelItemCounts.security >= 1 || allHits.security.some(h => ['cve', 'vulnerability', 'exploit', 'rce', 'sandbox escape', 'auth bypass', 'secret leak', 'path traversal'].includes(h))) filterLabels.push('security');
  if (labelItemCounts.model >= 1) filterLabels.push('model');
  if (labelItemCounts.prompts >= 1) filterLabels.push('prompts');
  if (labelItemCounts.flags >= 1) filterLabels.push('flags');
  if (labelItemCounts.tools >= 1) filterLabels.push('tools');
  if (labelItemCounts.codexPlatform >= 1 || labelItemCounts.platform >= 2) filterLabels.push('codex-platform');
  if (labelItemCounts.quality >= 2) filterLabels.push('quality');
  if (labelItemCounts.platform >= 1) filterLabels.push('platform');

  let importance = 'routine';
  if (
    labelItemCounts.security >= 1 ||
    labelItemCounts.model >= 1 ||
    maxItemScore >= 42 ||
    labelItemCounts.platform >= 4
  ) importance = 'high';
  else if (
    labelItemCounts.prompts >= 1 ||
    labelItemCounts.flags >= 1 ||
    labelItemCounts.tools >= 1 ||
    labelItemCounts.codexPlatform >= 1 ||
    maxItemScore >= 24
  ) importance = 'medium';

  const reasons = [];
  if (allHits.security.length) reasons.push(`security-sensitive: ${allHits.security.slice(0, 6).join(', ')}`);
  if (allHits.codex.includes('model')) reasons.push('model / reasoning capability change');
  if (allHits.codex.includes('prompt')) reasons.push('prompt or instructions touched');
  if (allHits.codex.includes('feature flags')) reasons.push('feature flag or rollout signal');
  if (allHits.codex.some(h => ['tools', 'mcp/plugins', 'memory/subagents'].includes(h))) reasons.push(`agent tooling: ${allHits.codex.filter(h => ['tools', 'mcp/plugins', 'memory/subagents'].includes(h)).join(', ')}`);
  if (allHits.codex.some(h => ['cli/tui', 'ide/app/web', 'platform/os', 'config/api'].includes(h))) reasons.push(`Codex surface: ${allHits.codex.filter(h => ['cli/tui', 'ide/app/web', 'platform/os', 'config/api'].includes(h)).join(', ')}`);
  if (allHits.platform.length) reasons.push(`platform change signals: ${allHits.platform.slice(0, 6).join(', ')}`);
  if (allHits.quality.length) reasons.push(`quality/reliability: ${allHits.quality.slice(0, 5).join(', ')}`);

  return {
    title: titleText,
    headline: (highlights[0]?.text || highScore[0]?.text || plain(releaseBody(release)).slice(0, 180) || 'Release notes available.'),
    importance,
    score: totalScore,
    topItems: (highlights.length ? highlights : highScore).slice(0, 6),
    reasons,
    filterLabels: [...new Set(filterLabels)],
    labelItemCounts,
    hitCounts: Object.fromEntries(Object.entries(allHits).map(([k, v]) => [k, v.length])),
  };
}

export function classifyReleaseObject(release) {
  const tag = release.tag_name || release.tag || release.name || 'untagged';
  const body = releaseBody(release);
  const items = splitReleaseItems(body).map(classifyItem);
  const summary = releaseSummary(release, items);
  const htmlUrl = release.html_url || release.url || `https://github.com/${release.owner || 'openai'}/${release.repo || 'codex'}/releases/tag/${encodeURIComponent(tag)}`;
  return {
    tag,
    version: String(tag).replace(/^rust-v/, '').replace(/^v/, ''),
    versionParts: semverBits(tag),
    name: release.name || tag,
    url: htmlUrl,
    apiUrl: release.url || null,
    publishedAt: release.published_at || release.publishedAt || release.created_at || release.createdAt || null,
    createdAt: release.created_at || release.createdAt || null,
    prerelease: !!release.prerelease,
    draft: !!release.draft,
    author: release.author?.login || release.author || null,
    assetsCount: Array.isArray(release.assets) ? release.assets.length : (release.assetsCount || release.assets_count || 0),
    bodyExcerpt: plain(body).slice(0, 700),
    sourceTypes: release.sourceTypes || ['github-release'],
    summary,
    items,
  };
}

export function classifyChangelogEntry(entry) {
  const pseudoRelease = {
    name: entry.title,
    body: [entry.summary, ...(entry.items || [])].filter(Boolean).join('\n- '),
    tag_name: entry.version || entry.title,
  };
  const items = splitReleaseItems(pseudoRelease.body).map(classifyItem);
  const summary = releaseSummary(pseudoRelease, items);
  return {
    ...entry,
    summary,
    items,
    sourceTypes: ['openai-developer-changelog'],
  };
}
