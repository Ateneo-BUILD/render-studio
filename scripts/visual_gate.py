#!/usr/bin/env python3
"""
visual_gate.py — Render Studio visual-discipline pre-commit gate.

Modeled on the Nihongo TTS gate. Run before every commit that touches
src/components/Editor/**, src/styles/**, or src/utils/galleryItems.js.
Exits non-zero on any HIGH or CRITICAL finding.

Authored by Lena Vasquez (visual designer skill) — keeps the variables.css
token system enforced even when she isn't reviewing every PR.

Checks (in order, each with severity):

  CRITICAL  default-doc factories that seed dark canvases (#0f172a etc.)
            for documents that get exported to LinkedIn / Twitter / etc.

  CRITICAL  Pale-on-white text colors (#e2e8f0 / #94a3b8) used as a
            label / value / title default — these become invisible when
            the canvas changes from dark to white.

  HIGH      Raw hex purple (#a855f7 / #a78bfa / #8b5cf6 / #7c3aed)
            outside an allowlist (BrandPanel preset, ColorPicker palette,
            file-icon coloring system, notebook cell badges).

  HIGH      Raw 'system-ui' / 'Inter' font strings outside an allowlist
            (export pipelines that need a guaranteed-available font may
            opt out via the file-allowlist below).

  MEDIUM    Raw hex colors that are NOT in the variables.css token list
            and not on the brand allowlist. Reported but does not block
            unless --strict.

Usage:
    python3 scripts/visual_gate.py            # standard checks (CRITICAL+HIGH block)
    python3 scripts/visual_gate.py --strict   # MEDIUM also blocks
    python3 scripts/visual_gate.py --staged   # only check git-staged files

Exit codes:
    0   clean
    1   blocking findings (CRITICAL or HIGH; or any in --strict)
"""

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SRC = REPO_ROOT / "src"

# ── Allowlists ─────────────────────────────────────────────────────────────
# Brand-approved hex (mirrors variables.css). Anything else is "raw" and
# should use a token if it's a chrome surface, or be deliberately on this
# list if it's a semantic ink color.
BRAND_HEX = {
    # primary palette
    "#2563eb", "#06b6d4", "#0ea5e9", "#0891b2", "#1d4ed8", "#1e3a8a",
    "#22d3ee", "#3b82f6", "#0284c7", "#0369a1",
    # white/black canvas defaults — required for export
    "#ffffff", "#fff", "#000000", "#000",
    # semantic
    "#34d399", "#f87171", "#fbbf24", "#22c55e", "#16a34a", "#f59e0b",
    "#ef4444", "#b91c1c", "#dc2626", "#86efac",
    # neutral text scale (allowed as ink defaults on white canvases)
    "#0f172a", "#111827", "#1f2937", "#374151", "#475569", "#64748b",
    "#9ca3af", "#cbd5e1", "#e5e7eb", "#f3f4f6", "#f8fafc", "#fafafa",
    # specific surfaces
    "#1e293b",  # used as a fallback dark surface (image placeholder etc.)
    "#dbeafe", "#bfdbfe",  # blue gradient stops for legends
    "#fffbeb", "#eff6ff",  # callout / sticky tints
}

# Files where ink/text colors are intentionally light because they ship
# onto a known-dark surface (presenter chrome, share-view dark theme, etc.)
PALE_INK_ALLOWLIST_FILES = {
    "src/components/Editor/SlidePresenter.jsx",  # presenter is fullscreen dark
}

# Files where #0f172a is a *foreground* (text fill) not a *background*.
# These are explicitly allowed to use it.
DARK_FOREGROUND_ALLOWLIST = {
    "src/components/Editor/TheatreEditor.jsx",       # default text fill on white canvas
    "src/components/Editor/InfographicEditor.jsx",   # default text element ink
    "src/components/Editor/SlideEditorToolbar.jsx",  # default Textbox fill
    "src/components/Editor/RichObjectEditor.jsx",    # not actually used after fix
    "src/components/Editor/elements/LegendElement.jsx",
    "src/components/Editor/ChartVisualEditor.jsx",
    "src/components/Editor/DragResizeHandle.jsx",
    "src/utils/galleryItems.js",                     # slide templates use dark text on light bg
    "src/store/index.js",                            # Theatre canvas backgroundColor default (dark canvas, not export bg)
}

# Files where purple may appear deliberately (color pickers, presets,
# per-type icon coding systems).
PURPLE_ALLOWLIST_FILES = {
    "src/components/Sidebar/BrandPanel.jsx",        # Midnight Purple preset
    "src/components/common/ColorPicker.jsx",        # palette swatches
    "src/components/Editor/elements/MapElement.jsx",  # color scale
    "src/components/Preview/ExportMenu.jsx",        # color picker palette
    "src/components/Preview/FlowPreview.jsx",       # color picker palette
}
# CSS classes that are allowed to be purple (file-type coloring systems).
PURPLE_ALLOWLIST_CSS_PATTERNS = [
    r"\.file-icon\.",          # per-type file icon colors
    r"\.cell-type-",            # notebook cell badges
    r"\.editor-type-badge\.",  # editor type badges
]

# Font strings that are allowed (the canonical UI font and mono).
FONT_ALLOWLIST = {
    "DM Sans", "JetBrains Mono", "Fira Code", "SF Mono", "Consolas",
    "monospace", "sans-serif", "serif",
    # Loaded via variables.css Bunny import (Theatre uses these for text objects)
    "Inter", "Montserrat", "Outfit", "Space Grotesk", "Poppins", "Nunito",
    "Raleway", "Oswald", "Playfair Display", "Lora", "Merriweather",
}

# Files where 'system-ui' is allowed because they're export-side fallbacks
# inside a font stack (e.g. `'DM Sans, system-ui, sans-serif'`)
FONT_STACK_OK = re.compile(r"['\"][^'\"]*?(?:DM Sans|Inter|Montserrat|Outfit|Space Grotesk|Poppins|Nunito|Raleway|Oswald|Playfair Display|Lora|Merriweather|JetBrains Mono)[^'\"]*?system-ui[^'\"]*?['\"]")

# ── Patterns ────────────────────────────────────────────────────────────────
HEX_RE = re.compile(r"#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b")

DARK_BG_HEXES = {"#0f172a", "#1e1e2e", "#080e17", "#060a14", "#070a12"}

# Default-doc factory heuristic: a `background:` / `backgroundColor:` /
# `fill:` / `bg:` key followed by one of the dark hexes.
DARK_DEFAULT_RE = re.compile(
    r"(background|backgroundColor|bg|fill)\s*:\s*['\"](#0f172a|#1e1e2e|#080e17|#060a14|#070a12)['\"]"
)

# Pale text default heuristic: labelColor/valueColor/titleColor/textColor =
# pale slate that vanishes on white.
PALE_INK_RE = re.compile(
    r"(labelColor|valueColor|titleColor|textColor|color)\s*:\s*['\"](#e2e8f0|#94a3b8|#cbd5e1)['\"]"
)
# Lines that look like chart-data rows where `color:` is a series accent,
# not a text color (e.g. `{ label: 'Foo', value: 12, color: '#94a3b8' }`).
# These are series tints, not ink — exempted from PALE_INK_RE.
CHART_SERIES_ROW_RE = re.compile(
    r"\b(label|values?)\s*:\s*['\"\[]"
)

PURPLE_HEXES = {"#a855f7", "#a78bfa", "#8b5cf6", "#7c3aed", "#9333ea", "#c084fc"}

PURPLE_RE = re.compile(r"#(?:a855f7|a78bfa|8b5cf6|7c3aed|9333ea|c084fc)\b", re.I)
PURPLE_RGBA_RE = re.compile(r"rgba?\(\s*168\s*,\s*85\s*,\s*247\s*,", re.I)

# Bare 'system-ui' or 'Inter' as a fontFamily value (not as a fallback in a stack)
LONE_SYSTEM_UI_RE = re.compile(r"['\"]system-ui['\"]")
LONE_INTER_RE     = re.compile(r"fontFamily\s*:\s*['\"]Inter['\"]")


# ── Finding model ──────────────────────────────────────────────────────────
@dataclass
class Finding:
    severity: str  # CRITICAL | HIGH | MEDIUM
    file: str
    line: int
    rule: str
    message: str
    excerpt: str

    def format(self) -> str:
        sev_color = {
            "CRITICAL": "\033[1;31m",  # bold red
            "HIGH":     "\033[31m",     # red
            "MEDIUM":   "\033[33m",     # yellow
        }.get(self.severity, "")
        reset = "\033[0m"
        return (
            f"  {sev_color}{self.severity:8}{reset}  {self.file}:{self.line}\n"
            f"            {self.rule}: {self.message}\n"
            f"            > {self.excerpt.strip()[:120]}"
        )


# ── Helpers ────────────────────────────────────────────────────────────────
def rel(p: Path) -> str:
    try:
        return str(p.relative_to(REPO_ROOT))
    except ValueError:
        return str(p)


def list_files(staged_only: bool) -> list[Path]:
    if staged_only:
        out = subprocess.run(
            ["git", "diff", "--cached", "--name-only", "--diff-filter=ACMR"],
            cwd=REPO_ROOT, capture_output=True, text=True, check=True,
        )
        names = [n for n in out.stdout.strip().splitlines() if n]
        paths = [REPO_ROOT / n for n in names if (REPO_ROOT / n).exists()]
    else:
        paths: list[Path] = []
        editor_dir = SRC / "components" / "Editor"
        for ext in ("*.jsx", "*.js"):
            paths += list(editor_dir.rglob(ext))
        paths += list((SRC / "styles").rglob("*.css"))
        gallery = SRC / "utils" / "galleryItems.js"
        if gallery.exists():
            paths.append(gallery)
        layout_dir = SRC / "components" / "Layout"
        if layout_dir.exists():
            paths += list(layout_dir.rglob("*.jsx"))

    # Filter to relevant types only
    return [
        p for p in paths
        if p.suffix in (".jsx", ".js", ".css")
        and "node_modules" not in p.parts
        and "dist" not in p.parts
    ]


def check_file(path: Path) -> list[Finding]:
    findings: list[Finding] = []
    rel_path = rel(path)
    try:
        text = path.read_text()
    except (OSError, UnicodeDecodeError):
        return findings
    is_css = path.suffix == ".css"
    is_jsx = path.suffix in (".jsx", ".js")

    for lineno, line in enumerate(text.splitlines(), start=1):
        stripped = line.strip()
        if not stripped or stripped.startswith("//") or stripped.startswith("*"):
            continue

        # CRITICAL: dark default-doc background
        if is_jsx:
            for m in DARK_DEFAULT_RE.finditer(line):
                # Skip if this file is allowlisted for dark foreground use
                key = m.group(1)
                if rel_path in DARK_FOREGROUND_ALLOWLIST:
                    continue
                findings.append(Finding(
                    "CRITICAL", rel_path, lineno,
                    "dark-default-factory",
                    f"{key} defaulted to dark hex {m.group(2)} — exports will ship as a black block on LinkedIn",
                    line,
                ))

            # CRITICAL: pale-ink default
            for m in PALE_INK_RE.finditer(line):
                if rel_path in PALE_INK_ALLOWLIST_FILES:
                    continue
                # Skip chart-data series rows where `color:` is an accent tint,
                # not text ink. (e.g. `{ label: 'Foo', value: 12, color: '#94a3b8' }`)
                if m.group(1) == "color" and CHART_SERIES_ROW_RE.search(line):
                    continue
                findings.append(Finding(
                    "CRITICAL", rel_path, lineno,
                    "pale-ink-default",
                    f"{m.group(1)} defaulted to {m.group(2)} — invisible on white canvas",
                    line,
                ))

        # HIGH: purple orphans (outside allowlists)
        if PURPLE_RE.search(line) or PURPLE_RGBA_RE.search(line):
            allowed = False
            if is_jsx and rel_path in PURPLE_ALLOWLIST_FILES:
                allowed = True
            if is_css:
                for pat in PURPLE_ALLOWLIST_CSS_PATTERNS:
                    if re.search(pat, line):
                        allowed = True
                        break
            if not allowed:
                findings.append(Finding(
                    "HIGH", rel_path, lineno,
                    "purple-orphan",
                    "Undocumented purple. Brand gradient is blue→cyan only. Use var(--cyan) / var(--blue) or add this file to PURPLE_ALLOWLIST_FILES with justification",
                    line,
                ))

        # HIGH: bare 'system-ui' or fontFamily: 'Inter'
        if LONE_SYSTEM_UI_RE.search(line) and not FONT_STACK_OK.search(line):
            findings.append(Finding(
                "HIGH", rel_path, lineno,
                "bare-system-ui",
                "Bare 'system-ui' renders different fonts on Mac/Windows/Android. Use 'DM Sans, system-ui, sans-serif' or var(--font-ui)",
                line,
            ))
        if LONE_INTER_RE.search(line):
            findings.append(Finding(
                "HIGH", rel_path, lineno,
                "fossil-inter",
                "Inter was removed from variables.css during the 2026-03-30 overhaul. Use 'DM Sans' or var(--font-ui)",
                line,
            ))

        # MEDIUM: raw hex outside the brand allowlist (chrome surfaces only)
        # Skip CSS files for this check — too noisy on existing valid styles
        if is_jsx:
            for hex_match in HEX_RE.finditer(line):
                hex_val = hex_match.group(0).lower()
                # Normalize 3-digit shorthand
                if len(hex_val) == 4:
                    hex_val = "#" + "".join(c*2 for c in hex_val[1:])
                if hex_val in BRAND_HEX:
                    continue
                if hex_val in PURPLE_HEXES:
                    continue  # already reported above
                if hex_val in DARK_BG_HEXES:
                    continue  # already reported above
                # Skip lines that look like data templates / chart series colors
                # (these are expected to vary; the dark-default and purple checks
                # already catch the bad cases)
                if any(k in line for k in ("color:", "fill:", "barColor", "labelColor", "stroke")):
                    continue
                # Skip EditorToolbar badgeColor props — per-editor file-type
                # accent colors are allowed (same exception as .file-icon.* CSS).
                if "badgeColor=" in line:
                    continue
                # Skip JSON-stringified AI prompt examples (system-hint comments
                # describing the spec format, not actual defaults).
                if "//" in line and "default:" in line:
                    continue
                findings.append(Finding(
                    "MEDIUM", rel_path, lineno,
                    "raw-hex",
                    f"Raw hex {hex_val} on a chrome surface. Use a token from variables.css",
                    line,
                ))

    return findings


def main() -> int:
    parser = argparse.ArgumentParser(description="Render Studio visual gate")
    parser.add_argument("--strict", action="store_true",
                        help="MEDIUM findings also block (default: only CRITICAL+HIGH)")
    parser.add_argument("--staged", action="store_true",
                        help="Only check git-staged files")
    args = parser.parse_args()

    files = list_files(args.staged)
    all_findings: list[Finding] = []
    for f in files:
        all_findings.extend(check_file(f))

    if not all_findings:
        print("\033[32m✓\033[0m visual_gate.py: clean across "
              f"{len(files)} files")
        return 0

    # Group by severity
    by_sev = {"CRITICAL": [], "HIGH": [], "MEDIUM": []}
    for f in all_findings:
        by_sev[f.severity].append(f)

    print(f"\nvisual_gate.py — scanned {len(files)} files\n")
    for sev in ("CRITICAL", "HIGH", "MEDIUM"):
        if not by_sev[sev]:
            continue
        print(f"\n── {sev} ({len(by_sev[sev])}) ──")
        for f in by_sev[sev]:
            print(f.format())

    blocking = len(by_sev["CRITICAL"]) + len(by_sev["HIGH"])
    if args.strict:
        blocking += len(by_sev["MEDIUM"])

    print()
    if blocking:
        print(f"\033[1;31m✗\033[0m visual_gate.py FAILED: {blocking} blocking findings")
        print("  Fix or add to the relevant allowlist in scripts/visual_gate.py")
        return 1
    print(f"\033[33m!\033[0m visual_gate.py: {len(by_sev['MEDIUM'])} MEDIUM findings (non-blocking — run --strict to enforce)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
