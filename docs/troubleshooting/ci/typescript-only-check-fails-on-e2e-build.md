# `just check` fails on its second run: JavaScript files are not allowed

**Error:** `lint-ts-only` listed `dist-e2e/assets/index-*.js`.

**Occurrences:** 2026-12-13 (WSL2).

**Cause:** the end-to-end build writes to `frontend/dist-e2e`, which
`scripts/check_typescript_only.py` did not skip.

**Solution:** add `dist-e2e` to the script's skipped folders.
