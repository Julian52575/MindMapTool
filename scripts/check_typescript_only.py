#!/usr/bin/env python3
"""Fail if hand-written JavaScript sits in the frontend sources."""
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent / "frontend"
SKIP = {"node_modules", "dist", "dist-e2e", "coverage", "playwright-report", "test-results"}
EXT = {".js", ".jsx", ".mjs", ".cjs"}

bad = [
    p.relative_to(ROOT)
    for p in ROOT.rglob("*")
    if p.suffix in EXT and not SKIP & set(p.parts)
]
if bad:
    sys.exit("JavaScript files are not allowed, use TypeScript:\n" + "\n".join(f"  {p}" for p in bad))
