# Codex Release Radar

A static GitHub Pages tracker for OpenAI Codex releases, product changelog entries, prompt artifacts, feature flags, and metadata drift.

This is a Codex-focused remake of the OpenClaw release tracker pattern:

- local JSON first, so the page loads without browser-side API calls;
- daily GitHub Actions refresh;
- release search, quick filters, prioritization, and compare view;
- optional live browser reload from any `owner/repo` GitHub releases source;
- Codex-specific archive generation inspired by `marckrenn/claude-code-changelog`.

## What it tracks

Default source:

- GitHub releases: `openai/codex`
- OpenAI developer changelog: `https://developers.openai.com/codex/changelog`

Codex-specific artifact extraction:

- `codex-rs/core/gpt_5_2_prompt.md`
- `codex-rs/core/gpt_5_1_prompt.md`
- `codex-rs/protocol/src/prompts/base_instructions/default.md`
- `codex-rs/core/prompt_with_apply_patch_instructions.md`
- `docs/agents_md.md`
- `codex-rs/features/src/lib.rs`
- selected config / CLI metadata files when present

Generated archive-style files:

- `codex-prompt.md`
- `codex-flags.md`
- `system-prompts/*.md`
- `meta/flags.md`
- `meta/metadata.md`
- `meta/prompt-stats.md`
- `meta/cli-surface.md`
- `indices/by-tokens.md`
- `indices/by-last-edit.md`
- `indices/flags-by-stage.md`

## Local development

```bash
npm run build:data
npm test
npm run serve
```

Then open <http://localhost:8000>.

The checked-in `data/releases.json` is a small seed dataset so the page works immediately. `npm run build:data` replaces it with live GitHub and Codex changelog data.

## Make a new GitHub repo

```bash
git init
git add .
git commit -m "Initial Codex release tracker"

gh repo create YOUR_USER/codex-release-tracker --public --source=. --push
```

Then enable GitHub Pages with **Source: GitHub Actions**. The included workflow builds data daily and deploys the static site.

## Configuration

Environment variables used by `scripts/build-data.mjs`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `TRACK_REPO` | `openai/codex` | GitHub repo to index. |
| `CODEX_CHANGELOG_URL` | `https://developers.openai.com/codex/changelog` | Product changelog URL. |
| `MONTHS_DEFAULT` | `3` | Default UI window. |
| `MAX_RELEASE_PAGES` | `200` | GitHub releases pages to fetch, 30 releases each. |
| `ARTIFACT_TAG_LIMIT` | `16` | Stable Codex tags to inspect for prompt/flag metadata. |
| `GITHUB_TOKEN` | optional | Raises API rate limit in Actions/local builds. Needed for `openai/codex`: without it GitHub lists only the first 1,000 releases. |

## Browser repo switcher

The webpage includes a `GitHub repo` field. Enter any public `owner/repo` and click **Reload from repo**. The app will fetch that repository’s releases directly from the GitHub API and re-run the same release classifier in the browser.

Codex prompt/flag extraction is intentionally build-time only. For a non-Codex repo, the page still works as a generic release tracker; the artifact panel explains that Codex-specific metadata is unavailable.

## Notes

This project is unofficial and only uses public GitHub/OpenAI documentation surfaces. Prompt/token counts are directional estimates, not canonical tokenizer outputs.
