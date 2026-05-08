import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { plain } from './classifier.mjs';

export const CODEX_PROMPT_PATHS = [
  { id: 'gpt_5_2_prompt', category: 'model prompt', path: 'codex-rs/core/gpt_5_2_prompt.md' },
  { id: 'gpt_5_1_prompt', category: 'model prompt', path: 'codex-rs/core/gpt_5_1_prompt.md' },
  { id: 'base_instructions_default', category: 'base instructions', path: 'codex-rs/protocol/src/prompts/base_instructions/default.md' },
  { id: 'apply_patch_instructions', category: 'tool instructions', path: 'codex-rs/core/prompt_with_apply_patch_instructions.md' },
  { id: 'agents_md_docs', category: 'docs / project instructions', path: 'docs/agents_md.md' },
];

export const CODEX_FEATURE_PATH = 'codex-rs/features/src/lib.rs';
export const CODEX_EXTRA_METADATA_PATHS = [
  { id: 'config_schema', category: 'config schema', path: 'codex-rs/core/config.schema.json' },
  { id: 'config_toml', category: 'config surface', path: 'codex-rs/config/src/config_toml.rs' },
  { id: 'cli_docs', category: 'cli docs', path: 'docs/cli.md' },
  { id: 'slash_commands_docs', category: 'slash commands docs', path: 'docs/slash_commands.md' },
];

export function isCodexRepo(owner, repo) {
  return owner === 'openai' && repo === 'codex';
}

export function sha256(text = '') {
  return crypto.createHash('sha256').update(String(text)).digest('hex');
}

export function estimateTokens(text = '') {
  const cleaned = String(text).trim();
  if (!cleaned) return 0;
  const words = cleaned.split(/\s+/).length;
  return Math.ceil(words * 1.33);
}

function camelToSnake(name = '') {
  return String(name)
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
}

function stageFromComment(comment = '') {
  if (/stable/i.test(comment)) return 'Stable';
  if (/experimental/i.test(comment)) return 'Experimental';
  if (/deprecated/i.test(comment)) return 'Deprecated';
  if (/removed/i.test(comment)) return 'Removed';
  if (/under.?development/i.test(comment)) return 'UnderDevelopment';
  return 'Unknown';
}

export function extractFeatureFlags(text = '') {
  const flags = [];
  const enumMatch = String(text).match(/pub\s+enum\s+Feature\s*{([\s\S]*?)\n}/m);
  if (!enumMatch) return flags;

  let currentSection = 'Unknown';
  let docs = [];
  for (const rawLine of enumMatch[1].split('\n')) {
    const line = rawLine.trim();
    const section = line.match(/^\/\/\s*(.+?)\.?$/);
    if (section && !line.startsWith('///')) {
      const maybeStage = stageFromComment(section[1]);
      if (maybeStage !== 'Unknown') currentSection = maybeStage;
      docs = [];
      continue;
    }
    const doc = line.match(/^\/\/\/\s?(.*)$/);
    if (doc) {
      docs.push(doc[1]);
      continue;
    }
    const variant = line.match(/^([A-Z][A-Za-z0-9_]*)\s*,/);
    if (variant) {
      const name = variant[1];
      flags.push({
        name,
        key: camelToSnake(name),
        stage: currentSection,
        defaultEnabled: null,
        description: plain(docs.join(' ')),
      });
      docs = [];
    } else if (line && !line.startsWith('#[')) {
      docs = [];
    }
  }

  const byName = new Map(flags.map(flag => [flag.name, flag]));
  const idMatches = [...String(text).matchAll(/id:\s*Feature::([A-Za-z0-9_]+)/g)];
  for (const match of idMatches) {
    const flag = byName.get(match[1]);
    if (!flag) continue;
    const window = String(text).slice(match.index, match.index + 1200);
    const key = window.match(/key:\s*"([^"]+)"/);
    const defaultEnabled = window.match(/default_enabled:\s*(true|false)/);
    const stage = window.match(/stage:\s*Stage::([A-Za-z]+)/);
    const menuName = window.match(/name:\s*"([^"]+)"/);
    const menuDescription = window.match(/menu_description:\s*"([^"]+)"/);
    if (key) flag.key = key[1];
    if (defaultEnabled) flag.defaultEnabled = defaultEnabled[1] === 'true';
    if (stage) flag.stage = stage[1];
    if (menuName) flag.menuName = menuName[1];
    if (menuDescription) flag.menuDescription = menuDescription[1];
  }

  return flags.sort((a, b) => a.key.localeCompare(b.key));
}

export function extractCliSurface(text = '') {
  const slashCommands = [...String(text).matchAll(/(^|\s)\/([a-z][a-z0-9_-]{1,30})\b/g)]
    .map(m => `/${m[2]}`)
    .filter(cmd => !cmd.startsWith('//'));
  const cliFlags = [...String(text).matchAll(/(^|\s)(--[a-z][a-z0-9-]{1,50})\b/g)]
    .map(m => m[2]);
  const configKeys = [...String(text).matchAll(/(?:^|[\s`"'])\b([a-z][a-z0-9_]{2,50})\b\s*=/g)]
    .map(m => m[1])
    .filter(key => !['true', 'false', 'null'].includes(key));

  const top = arr => [...new Set(arr)].sort().slice(0, 200);
  return {
    slashCommands: top(slashCommands),
    cliFlags: top(cliFlags),
    configKeys: top(configKeys),
  };
}

function summarizePrompt(pathSpec, tag, content, repoUrl) {
  const lines = String(content).split('\n').length;
  return {
    id: pathSpec.id,
    category: pathSpec.category,
    path: pathSpec.path,
    tag,
    url: `${repoUrl}/blob/${encodeURIComponent(tag)}/${pathSpec.path}`,
    sha256: sha256(content),
    chars: content.length,
    lines,
    tokens: estimateTokens(content),
    excerpt: plain(content).slice(0, 500),
    content,
  };
}

function promptLifecycle(snapshots) {
  const records = new Map();
  for (const snap of snapshots) {
    for (const prompt of snap.promptFiles) {
      const record = records.get(prompt.id) || {
        id: prompt.id,
        category: prompt.category,
        path: prompt.path,
        initTag: snap.tag,
        initDate: snap.publishedAt,
        lastEditedTag: snap.tag,
        lastEditedDate: snap.publishedAt,
        previousHash: null,
      };
      if (record.previousHash !== prompt.sha256) {
        record.lastEditedTag = snap.tag;
        record.lastEditedDate = snap.publishedAt;
        record.previousHash = prompt.sha256;
      }
      records.set(prompt.id, record);
    }
  }
  return records;
}

function compareSnapshots(prev, next) {
  if (!prev || !next) return null;
  const prevFlags = new Map(prev.featureFlags.map(f => [f.key, f]));
  const nextFlags = new Map(next.featureFlags.map(f => [f.key, f]));
  const addedFlags = [...nextFlags.keys()].filter(k => !prevFlags.has(k));
  const removedFlags = [...prevFlags.keys()].filter(k => !nextFlags.has(k));
  const changedFlags = [...nextFlags.entries()]
    .filter(([key, flag]) => {
      const old = prevFlags.get(key);
      return old && (old.stage !== flag.stage || old.defaultEnabled !== flag.defaultEnabled || old.description !== flag.description);
    })
    .map(([key]) => key);

  const prevPrompts = new Map(prev.promptFiles.map(p => [p.id, p]));
  const changedPromptFiles = next.promptFiles
    .filter(p => prevPrompts.get(p.id)?.sha256 !== p.sha256)
    .map(p => p.id);
  const tokenDelta = next.promptFiles.reduce((sum, p) => sum + p.tokens, 0) - prev.promptFiles.reduce((sum, p) => sum + p.tokens, 0);

  return {
    from: prev.tag,
    to: next.tag,
    addedFlags,
    removedFlags,
    changedFlags,
    changedPromptFiles,
    tokenDelta,
  };
}

export async function collectCodexArtifacts({ owner, repo, releases, fetchFile, tagLimit = 12 } = {}) {
  if (!isCodexRepo(owner, repo)) {
    return {
      available: false,
      reason: 'Codex prompt and feature-flag artifact extraction is only enabled for openai/codex by default.',
      promptFiles: [],
      featureFlags: [],
      metadata: { promptFileCount: 0, featureFlagCount: 0, tagsIndexed: 0 },
      snapshots: [],
      deltas: [],
    };
  }

  const stable = (releases || []).filter(r => !r.prerelease && r.tag).slice(0, tagLimit);
  const tagsOldestFirst = [...stable].reverse();
  const repoUrl = `https://github.com/${owner}/${repo}`;
  const snapshots = [];

  for (const rel of tagsOldestFirst) {
    const promptFiles = [];
    const metadataTexts = [];
    for (const spec of CODEX_PROMPT_PATHS) {
      try {
        const content = await fetchFile({ ref: rel.tag, path: spec.path });
        promptFiles.push(summarizePrompt(spec, rel.tag, content, repoUrl));
        metadataTexts.push(content);
      } catch {
        // Prompt paths move over time; missing files are expected on older tags.
      }
    }

    let featureFlags = [];
    try {
      const featureText = await fetchFile({ ref: rel.tag, path: CODEX_FEATURE_PATH });
      featureFlags = extractFeatureFlags(featureText).map(flag => ({
        ...flag,
        tag: rel.tag,
        url: `${repoUrl}/blob/${encodeURIComponent(rel.tag)}/${CODEX_FEATURE_PATH}`,
      }));
      metadataTexts.push(featureText);
    } catch {
      // Feature metadata may not exist on every historical tag.
    }

    for (const spec of CODEX_EXTRA_METADATA_PATHS) {
      try {
        const content = await fetchFile({ ref: rel.tag, path: spec.path });
        metadataTexts.push(content);
      } catch {
        // Optional metadata.
      }
    }

    snapshots.push({
      tag: rel.tag,
      publishedAt: rel.publishedAt,
      url: rel.url,
      promptFiles,
      featureFlags,
      cliSurface: extractCliSurface(metadataTexts.join('\n')),
    });
  }

  const latest = snapshots.at(-1) || null;
  const lifecycles = promptLifecycle(snapshots);
  const latestPromptFiles = (latest?.promptFiles || []).map(prompt => ({
    ...prompt,
    initTag: lifecycles.get(prompt.id)?.initTag || latest.tag,
    initDate: lifecycles.get(prompt.id)?.initDate || latest.publishedAt,
    lastEditedTag: lifecycles.get(prompt.id)?.lastEditedTag || latest.tag,
    lastEditedDate: lifecycles.get(prompt.id)?.lastEditedDate || latest.publishedAt,
  }));
  const stageCounts = {};
  for (const flag of latest?.featureFlags || []) stageCounts[flag.stage || 'Unknown'] = (stageCounts[flag.stage || 'Unknown'] || 0) + 1;
  const deltas = snapshots.map((snap, index) => compareSnapshots(snapshots[index - 1], snap)).filter(Boolean);

  return {
    available: !!latest,
    latestTag: latest?.tag || null,
    promptFiles: latestPromptFiles,
    featureFlags: latest?.featureFlags || [],
    metadata: {
      tagsIndexed: snapshots.length,
      promptFileCount: latestPromptFiles.length,
      featureFlagCount: latest?.featureFlags?.length || 0,
      stageCounts,
      cliSurface: latest?.cliSurface || { slashCommands: [], cliFlags: [], configKeys: [] },
      generatedMarkdown: [
        'codex-prompt.md',
        'codex-flags.md',
        'meta/flags.md',
        'meta/metadata.md',
        'meta/prompt-stats.md',
        'meta/cli-surface.md',
        'indices/by-tokens.md',
        'indices/by-last-edit.md',
        'indices/flags-by-stage.md',
      ],
    },
    snapshots,
    deltas,
  };
}

function mdEscape(value = '') {
  return String(value).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function safeFileName(value = '') {
  return String(value).replace(/[^a-z0-9._-]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase();
}

async function writeMd(rootDir, relPath, body) {
  const file = path.join(rootDir, relPath);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body.endsWith('\n') ? body : `${body}\n`, 'utf8');
}

export async function writeCodexArtifactMarkdown(artifacts, rootDir = '.') {
  if (!artifacts?.available) return [];
  const latestTag = artifacts.latestTag;
  const generated = [];

  const promptIntro = `# Codex Prompt Artifacts\n\nGenerated from \`${latestTag}\`. These are public source artifacts discovered in configured Codex prompt/doc paths.\n\n`;
  const promptBody = artifacts.promptFiles.map(prompt => [
    `## ${prompt.id}`,
    '',
    `- Path: \`${prompt.path}\``,
    `- Category: ${prompt.category}`,
    `- Estimated tokens: ${prompt.tokens}`,
    `- SHA-256: \`${prompt.sha256}\``,
    '',
    '```md',
    prompt.content || prompt.excerpt || '',
    '```',
    '',
  ].join('\n')).join('\n');
  await writeMd(rootDir, 'codex-prompt.md', promptIntro + promptBody);
  generated.push('codex-prompt.md');

  const flagRows = artifacts.featureFlags.map(flag => `| ${mdEscape(flag.key)} | ${mdEscape(flag.stage)} | ${flag.defaultEnabled ?? ''} | ${mdEscape(flag.description || flag.menuDescription || '')} |`).join('\n');
  await writeMd(rootDir, 'codex-flags.md', `# Codex Feature Flags\n\nGenerated from \`${latestTag}\`.\n\n| Key | Stage | Default | Description |\n| --- | --- | --- | --- |\n${flagRows}\n`);
  generated.push('codex-flags.md');

  for (const prompt of artifacts.promptFiles) {
    await writeMd(rootDir, `system-prompts/${safeFileName(prompt.id)}.md`, `# ${prompt.id}\n\n- Tag: \`${latestTag}\`\n- Path: \`${prompt.path}\`\n- Estimated tokens: ${prompt.tokens}\n- SHA-256: \`${prompt.sha256}\`\n\n\`\`\`md\n${prompt.content || prompt.excerpt || ''}\n\`\`\`\n`);
    generated.push(`system-prompts/${safeFileName(prompt.id)}.md`);
  }

  const metadata = artifacts.metadata || {};
  await writeMd(rootDir, 'meta/metadata.md', `# Codex Metadata\n\n| Metric | Value |\n| --- | ---: |\n| Latest indexed tag | \`${latestTag}\` |\n| Tags indexed | ${metadata.tagsIndexed || 0} |\n| Prompt files | ${metadata.promptFileCount || 0} |\n| Feature flags | ${metadata.featureFlagCount || 0} |\n| Slash commands found | ${(metadata.cliSurface?.slashCommands || []).length} |\n| CLI flags found | ${(metadata.cliSurface?.cliFlags || []).length} |\n| Config keys found | ${(metadata.cliSurface?.configKeys || []).length} |\n`);
  generated.push('meta/metadata.md');

  const promptRows = artifacts.promptFiles
    .slice()
    .sort((a, b) => b.tokens - a.tokens)
    .map(prompt => `| ${mdEscape(prompt.id)} | ${mdEscape(prompt.category)} | ${prompt.tokens} | ${prompt.lines} | ${mdEscape(prompt.initTag)} | ${mdEscape(prompt.lastEditedTag)} | \`${prompt.path}\` |`).join('\n');
  await writeMd(rootDir, 'meta/prompt-stats.md', `# Prompt Stats\n\n| Prompt | Category | Est. tokens | Lines | Init | Last edit | Path |\n| --- | --- | ---: | ---: | --- | --- | --- |\n${promptRows}\n`);
  generated.push('meta/prompt-stats.md');

  const cli = metadata.cliSurface || { slashCommands: [], cliFlags: [], configKeys: [] };
  await writeMd(rootDir, 'meta/cli-surface.md', `# Codex CLI / Config Surface\n\n## Slash commands\n\n${(cli.slashCommands || []).map(x => `- \`${x}\``).join('\n') || '_None found._'}\n\n## CLI flags\n\n${(cli.cliFlags || []).map(x => `- \`${x}\``).join('\n') || '_None found._'}\n\n## Config keys\n\n${(cli.configKeys || []).map(x => `- \`${x}\``).join('\n') || '_None found._'}\n`);
  generated.push('meta/cli-surface.md');

  await writeMd(rootDir, 'meta/flags.md', `# Feature Flag Metadata\n\n${flagRows ? `| Key | Stage | Default | Description |\n| --- | --- | --- | --- |\n${flagRows}\n` : '_No flags found._'}\n`);
  generated.push('meta/flags.md');

  await writeMd(rootDir, 'indices/by-tokens.md', `# Prompt Artifacts by Estimated Tokens\n\n${artifacts.promptFiles.slice().sort((a, b) => b.tokens - a.tokens).map(p => `- ${p.tokens.toLocaleString()} tokens — \`${p.id}\` (\`${p.path}\`)`).join('\n') || '_No prompts found._'}\n`);
  generated.push('indices/by-tokens.md');

  await writeMd(rootDir, 'indices/by-last-edit.md', `# Prompt Artifacts by Last Edit\n\n${artifacts.promptFiles.slice().sort((a, b) => String(b.lastEditedDate).localeCompare(String(a.lastEditedDate))).map(p => `- ${p.lastEditedDate || '?'} — \`${p.id}\` last changed at \`${p.lastEditedTag}\``).join('\n') || '_No prompts found._'}\n`);
  generated.push('indices/by-last-edit.md');

  const stages = Object.entries(metadata.stageCounts || {}).sort((a, b) => a[0].localeCompare(b[0]));
  await writeMd(rootDir, 'indices/flags-by-stage.md', `# Feature Flags by Stage\n\n${stages.map(([stage, count]) => `## ${stage} (${count})\n\n${artifacts.featureFlags.filter(f => (f.stage || 'Unknown') === stage).map(f => `- \`${f.key}\` — ${f.description || f.menuDescription || ''}`).join('\n')}`).join('\n\n') || '_No flags found._'}\n`);
  generated.push('indices/flags-by-stage.md');

  return generated;
}

export function stripArtifactContents(artifacts) {
  if (!artifacts) return artifacts;
  for (const prompt of artifacts.promptFiles || []) delete prompt.content;
  for (const snapshot of artifacts.snapshots || []) {
    for (const prompt of snapshot.promptFiles || []) delete prompt.content;
  }
  return artifacts;
}
