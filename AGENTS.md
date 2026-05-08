# Agent Notes

This is a static GitHub Pages project. Keep it dependency-light and browser-safe.

- `scripts/build-data.mjs` is the canonical data generator.
- `scripts/lib/classifier.mjs` is shared by Node and the browser; do not import Node-only modules there.
- `scripts/lib/codex-artifacts.mjs` may use Node APIs and is responsible for Codex-specific prompt/flag/metadata extraction.
- `app.js` must keep working with only `data/releases.json`; live browser reloads should be a best-effort enhancement.
- For non-`openai/codex` repos, the UI should degrade to generic GitHub release tracking.
