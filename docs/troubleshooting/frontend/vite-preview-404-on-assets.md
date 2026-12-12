# `vite preview` serves a blank page: assets answer 404

**Error:** the Playwright tests all failed at the first step: the page stayed
blank, and the browser console showed
`404 (Not Found)` for `/MindMapTool/assets/index-*.js`, although the file
was in `frontend/dist/assets/`.

**Occurrences:** 2026-12-11 (WSL2, `npx vite preview` started by Playwright).

**Cause:** `vite.config.ts` set `base` to the GitHub Pages path only when
`command === "build"`. `vite preview` runs with `command === "serve"`, so it
served the site at `/` while the built `index.html` linked to
`/MindMapTool/assets/…`.

**Solution:** use the Pages base for previews too:
`base: command === "build" || isPreview ? … : "/"`.
