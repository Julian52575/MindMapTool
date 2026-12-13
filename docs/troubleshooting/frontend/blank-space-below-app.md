# The page scrolls to a blank area below the footer

**Error:** in a narrow window, the whole page scrolled past the app into empty
space.

**Occurrences:** 2026-12-13 (Edge, half-screen window).

**Cause:** `.sr-only` elements are absolutely positioned. With no positioned
ancestor they escaped the node panel's scroll box and stretched the document.

**Solution:** `position: relative` on the scroll containers (`main`, `.panel`).
