#!/usr/bin/env python3
"""
PPTX → Render Studio .rslides converter.

Usage: pptx_extractor.py <file.pptx>
Output: JSON to stdout  { version, width, height, slides[] }

Each slide maps to a Fabric.js-compatible fabricJSON with objects:
  Rect, Ellipse, Textbox, Image

Limitations (known, acceptable for v1):
 - Only SOLID fills resolved (no gradients/patterns)
 - Inline run-level mixed formatting collapsed to paragraph-dominant style
 - Animations stripped (PPTX animations don't map to rslides)
 - SmartArt and Charts skipped
 - Theme colours that python-pptx can't resolve fall back to defaults
"""

import sys
import json
import base64
import traceback
import math

try:
    from pptx import Presentation
    from pptx.enum.shapes import MSO_SHAPE_TYPE, PP_PLACEHOLDER
    from pptx.enum.text import PP_ALIGN
    from pptx.util import Pt
    from pptx.dml.color import RGBColor
    from pptx.oxml.ns import qn
except ImportError as e:
    print(json.dumps({'error': f'python-pptx not installed: {e}'}))
    sys.exit(1)

# ── Constants ─────────────────────────────────────────────────────────────────

TARGET_WIDTH = 1920

# Maps PPTX font names (lowercase) → loaded Render Studio web fonts
FONT_MAP = {
    'calibri':              'Inter',
    'calibri light':        'Inter',
    'calibri (body)':       'Inter',
    'arial':                'DM Sans',
    'arial narrow':         'DM Sans',
    'helvetica':            'DM Sans',
    'helvetica neue':       'DM Sans',
    'verdana':              'DM Sans',
    'tahoma':               'DM Sans',
    'trebuchet ms':         'DM Sans',
    'franklin gothic medium': 'Oswald',
    'gill sans':            'DM Sans',
    'gill sans mt':         'DM Sans',
    'segoe ui':             'Inter',
    'open sans':            'DM Sans',
    'roboto':               'DM Sans',
    'lato':                 'DM Sans',
    'source sans pro':      'DM Sans',
    'noto sans':            'DM Sans',
    'inter':                'Inter',
    'dm sans':              'DM Sans',
    'georgia':              'Playfair Display',
    'times new roman':      'Lora',
    'times':                'Lora',
    'garamond':             'Lora',
    'palatino':             'Lora',
    'palatino linotype':    'Lora',
    'book antiqua':         'Lora',
    'merriweather':         'Merriweather',
    'playfair display':     'Playfair Display',
    'lora':                 'Lora',
    'courier new':          'JetBrains Mono',
    'courier':              'JetBrains Mono',
    'consolas':             'JetBrains Mono',
    'monaco':               'JetBrains Mono',
    'lucida console':       'JetBrains Mono',
    'jetbrains mono':       'JetBrains Mono',
    'impact':               'Oswald',
    'oswald':               'Oswald',
    'montserrat':           'Montserrat',
    'montserrat alternates':'Montserrat',
    'raleway':              'Raleway',
    'poppins':              'Poppins',
    'nunito':               'Nunito',
    'nunito sans':          'Nunito',
    'space grotesk':        'Space Grotesk',
    'outfit':               'Outfit',
}

def map_font(name: str) -> str:
    if not name:
        return 'DM Sans'
    return FONT_MAP.get(name.strip().lower(), 'DM Sans')


# ── Color helpers ─────────────────────────────────────────────────────────────

def rgb_to_hex(rgb) -> str:
    # python-pptx >= 1.0: RGBColor is a tuple; str(rgb) gives 'RRGGBB' (no #)
    s = str(rgb)
    if len(s) == 6:
        return f'#{s.lower()}'
    # Fallback: unpack as tuple
    r, g, b = rgb
    return f'#{r:02x}{g:02x}{b:02x}'

def resolve_color(color_obj, default=None):
    """Try to get an RGB hex from a python-pptx color object."""
    if color_obj is None:
        return default
    try:
        if color_obj.type is None:
            return default
        rgb = color_obj.rgb
        if rgb:
            return rgb_to_hex(rgb)
    except Exception:
        pass
    return default

def get_fill_color(fill, default=None):
    """Get hex fill color from a FillFormat, SOLID fills only."""
    try:
        if fill.type is None:
            return default
        # BACKGROUND (5) = inherits slide bg; fore_color raises on this type
        from pptx.enum.dml import MSO_FILL
        if fill.type == MSO_FILL.BACKGROUND:
            return default
        return resolve_color(fill.fore_color, default)
    except Exception:
        return default

def get_slide_bg_color(slide) -> str:
    """Extract slide background colour; return white if unset/complex."""
    try:
        bg = slide.background
        fill = bg.fill
        color = get_fill_color(fill)
        if color:
            return color
    except Exception:
        pass
    return '#ffffff'


# ── Geometry helpers ──────────────────────────────────────────────────────────

def scale(emu_val, emu_total, target_total) -> int:
    return round(emu_val / emu_total * target_total)

def get_prst_geom(shape):
    """Return preset geometry name (e.g. 'ellipse', 'roundRect') or None."""
    try:
        spPr = shape._element.spPr
        prstGeom = spPr.find(qn('a:prstGeom'))
        if prstGeom is not None:
            return prstGeom.get('prst', '').lower()
    except Exception:
        pass
    return None


# ── Text extraction ───────────────────────────────────────────────────────────

def dominant_run_props(text_frame):
    """
    Walk all runs in the text frame and return the most common properties.
    Returns dict with: font_size_emu, font_family, font_weight, font_italic,
                       text_color, text_align
    """
    sizes = []
    families = []
    weights = []
    colors = []
    aligns = []

    for para in text_frame.paragraphs:
        for run in para.runs:
            f = run.font
            try:
                if f.size:
                    sizes.append(f.size)
            except Exception:
                pass
            try:
                if f.name:
                    families.append(f.name)
            except Exception:
                pass
            try:
                if f.bold:
                    weights.append('700')
                elif f.bold is False:
                    weights.append('400')
            except Exception:
                pass
            try:
                c = resolve_color(f.color)
                if c:
                    colors.append(c)
            except Exception:
                pass

        # paragraph alignment
        try:
            a = para.alignment
            if a == PP_ALIGN.CENTER:
                aligns.append('center')
            elif a == PP_ALIGN.RIGHT:
                aligns.append('right')
            elif a == PP_ALIGN.LEFT:
                aligns.append('left')
        except Exception:
            pass

    def most_common(lst, default):
        if not lst:
            return default
        return max(set(lst), key=lst.count)

    return {
        'font_size_emu': most_common(sizes, None),
        'font_family':   map_font(most_common(families, '')),
        'font_weight':   most_common(weights, '400'),
        'text_color':    most_common(colors, None),
        'text_align':    most_common(aligns, 'left'),
    }

def extract_text(text_frame) -> str:
    """Join all paragraphs; strip trailing blank lines."""
    lines = []
    for para in text_frame.paragraphs:
        lines.append(para.text)
    # Strip trailing empty lines
    while lines and not lines[-1].strip():
        lines.pop()
    return '\n'.join(lines)


def get_bodyPr_props(text_frame) -> dict:
    """
    Read <a:bodyPr> attributes: vertical anchor and internal insets (EMU).
    Inset defaults from ECMA-376 spec: lIns=91440, rIns=91440, tIns=45720, bIns=45720.
    """
    try:
        bodyPr = text_frame._txBody.find(qn('a:bodyPr'))
        if bodyPr is None:
            return {'anchor': 'ctr', 'lIns': 91440, 'rIns': 91440, 'tIns': 45720, 'bIns': 45720}
        return {
            'anchor': bodyPr.get('anchor', 'ctr'),
            'lIns':   int(bodyPr.get('lIns', 91440)),
            'rIns':   int(bodyPr.get('rIns', 91440)),
            'tIns':   int(bodyPr.get('tIns', 45720)),
            'bIns':   int(bodyPr.get('bIns', 45720)),
        }
    except Exception:
        return {'anchor': 'ctr', 'lIns': 91440, 'rIns': 91440, 'tIns': 45720, 'bIns': 45720}


# ── Shape → Fabric objects ────────────────────────────────────────────────────

def shape_to_objects(shape, sx, sy):
    """
    Convert a single PPTX shape to a list of Fabric.js-compatible dicts.
    sx / sy are EMU→pixel scale factors for x and y axes.
    Returns [] for unsupported shapes.
    """
    results = []

    # Skip shapes with zero / negative size
    if shape.width <= 0 or shape.height <= 0:
        return results

    x = scale(shape.left, 1/sx, 1)   # = round(shape.left * sx)
    y = scale(shape.top,  1/sy, 1)
    w = max(1, scale(shape.width,  1/sx, 1))
    h = max(1, scale(shape.height, 1/sy, 1))

    # Shorthand so we don't repeat above
    x = round(shape.left  * sx)
    y = round(shape.top   * sy)
    w = max(1, round(shape.width  * sx))
    h = max(1, round(shape.height * sy))

    shape_type = shape.shape_type

    # ── Group: recurse ────────────────────────────────────────────────────────
    if shape_type == MSO_SHAPE_TYPE.GROUP:
        try:
            for child in shape.shapes:
                results.extend(shape_to_objects(child, sx, sy))
        except Exception:
            pass
        return results

    # ── Picture ───────────────────────────────────────────────────────────────
    if shape_type == MSO_SHAPE_TYPE.PICTURE:
        try:
            from PIL import Image as PILImage
            from io import BytesIO
            img_bytes    = shape.image.blob
            content_type = shape.image.content_type or 'image/png'
            b64          = base64.b64encode(img_bytes).decode()

            # Get natural image size so Fabric.js scale is correct
            pil_img = PILImage.open(BytesIO(img_bytes))
            nat_w, nat_h = pil_img.size

            results.append({
                'type':    'Image',
                'left':    x,
                'top':     y,
                'src':     f'data:{content_type};base64,{b64}',
                'scaleX':  w / nat_w if nat_w else 1,
                'scaleY':  h / nat_h if nat_h else 1,
            })
        except Exception:
            pass
        return results

    # ── Line ──────────────────────────────────────────────────────────────────
    # Fabric.js v6 Line: left/top = center; x1/y1/x2/y2 = offsets from center
    if shape_type == MSO_SHAPE_TYPE.LINE:
        try:
            stroke = None
            try:
                stroke = resolve_color(shape.line.color)
            except Exception:
                pass
            cx, cy = x + w // 2, y + h // 2
            results.append({
                'type':        'Line',
                'left':        cx,
                'top':         cy,
                'x1':          -(w // 2),
                'y1':          -(h // 2),
                'x2':          w // 2,
                'y2':          h // 2,
                'stroke':      stroke or '#94a3b8',
                'strokeWidth': max(1, round(shape.line.width * sy)) if shape.line.width else 2,
                'fill':        '',
            })
        except Exception:
            pass
        return results

    # ── Auto-shapes and placeholders ─────────────────────────────────────────
    fill_color = None
    stroke_color = None
    stroke_width = 0

    try:
        fill_color = get_fill_color(shape.fill)
    except Exception:
        pass

    try:
        if shape.line and shape.line.width:
            stroke_color = resolve_color(shape.line.color)
            stroke_width = max(1, round(shape.line.width * sy))
    except Exception:
        pass

    prst = get_prst_geom(shape)
    is_ellipse = prst in ('ellipse', 'oval')
    is_rounded = prst == 'roundrect'

    # Background shape object (only if there's a visible fill or stroke)
    if fill_color or stroke_color:
        if is_ellipse:
            bg = {
                'type':   'Ellipse',
                'left':   x,
                'top':    y,
                'rx':     w // 2,
                'ry':     h // 2,
                'fill':   fill_color or 'transparent',
            }
        else:
            bg = {
                'type':   'Rect',
                'left':   x,
                'top':    y,
                'width':  w,
                'height': h,
                'fill':   fill_color or 'transparent',
            }
            if is_rounded:
                bg['rx'] = bg['ry'] = min(12, h // 4)
        if stroke_color:
            bg['stroke']      = stroke_color
            bg['strokeWidth'] = stroke_width
        results.append(bg)

    # Text object
    if hasattr(shape, 'has_text_frame') and shape.has_text_frame:
        try:
            tf = shape.text_frame
            text = extract_text(tf)
            if text.strip():
                props = dominant_run_props(tf)

                # Font size: EMU → target pixels
                if props['font_size_emu']:
                    font_px = max(8, round(props['font_size_emu'] * sy))
                else:
                    # Heuristic: placeholder type
                    font_px = 64 if _is_title_placeholder(shape) else 28

                # Text colour: default depends on background brightness
                text_color = props['text_color']
                if not text_color:
                    text_color = _default_text_color(fill_color)

                # ── Text layout: insets + shrink-to-fit + vertical centering ──
                bp = get_bodyPr_props(tf)

                # Horizontal insets → shrink textbox left/width
                lIns_px = round(bp['lIns'] * sx)
                rIns_px = round(bp['rIns'] * sx)
                tIns_px = round(bp['tIns'] * sy)
                bIns_px = round(bp['bIns'] * sy)

                txt_x = x + lIns_px
                txt_w = max(1, w - lIns_px - rIns_px)

                # Estimate visual line count (0.55 = avg char width as a
                # fraction of font size for Inter/sans-serif).
                paras = [p for p in text.split('\n') if p.strip()] or ['x']
                def _count_lines(fp):
                    cpl = max(1.0, txt_w / max(1.0, fp * 0.55))
                    return sum(max(1, math.ceil(len(p) / cpl)) for p in paras)

                n_visual   = _count_lines(font_px)
                est_text_h = n_visual * font_px * 1.16

                # Shrink-to-fit: if estimated text height exceeds the shape
                # height, binary-search for the largest font that fits.
                # Uses full shape height (h), not the inset-reduced height,
                # so tight headings that nearly fill their box aren't shrunk.
                if est_text_h > h * 0.98:
                    lo, hi = 8.0, float(font_px)
                    for _ in range(10):
                        mid = (lo + hi) / 2.0
                        if _count_lines(mid) * mid * 1.16 <= h:
                            lo = mid
                        else:
                            hi = mid
                    font_px    = max(8, int(lo))  # floor to guarantee fit
                    n_visual   = _count_lines(font_px)
                    est_text_h = n_visual * font_px * 1.16

                # Vertical centering for anchor='ctr'
                eff_inner_h = max(1, h - tIns_px - bIns_px)
                if bp['anchor'] == 'ctr' and est_text_h < eff_inner_h:
                    txt_y = round(y + tIns_px + (eff_inner_h - est_text_h) / 2)
                else:
                    txt_y = y + tIns_px

                txt = {
                    'type':       'Textbox',
                    'left':       round(txt_x),
                    'top':        round(txt_y),
                    'width':      txt_w,
                    'text':       text,
                    'fontSize':   font_px,
                    'fontWeight': props['font_weight'],
                    'fontFamily': props['font_family'],
                    'fill':       text_color,
                    'textAlign':  props['text_align'],
                }
                results.append(txt)
        except Exception:
            pass

    return results


def _is_title_placeholder(shape) -> bool:
    try:
        ph = shape.placeholder_format
        if ph is None:
            return False
        return ph.type in (PP_PLACEHOLDER.CENTER_TITLE, PP_PLACEHOLDER.TITLE)
    except Exception:
        return False


def _default_text_color(bg_hex: str) -> str:
    """
    Return dark or light text based on background brightness.
    When bg_hex is None/unknown (transparent shape), assume light slide
    background and return dark text.
    """
    if not bg_hex or not bg_hex.startswith('#') or len(bg_hex) < 7:
        return '#111827'  # most slides are light; dark text is safe default
    try:
        r = int(bg_hex[1:3], 16)
        g = int(bg_hex[3:5], 16)
        b = int(bg_hex[5:7], 16)
        lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
        return '#111827' if lum > 0.55 else '#ffffff'
    except Exception:
        return '#111827'


# ── Main converter ────────────────────────────────────────────────────────────

def pptx_to_rslides(pptx_path: str) -> dict:
    prs = Presentation(pptx_path)

    slide_w_emu = prs.slide_width
    slide_h_emu = prs.slide_height

    target_w = TARGET_WIDTH
    target_h = round(TARGET_WIDTH * slide_h_emu / slide_w_emu)

    sx = target_w / slide_w_emu   # pixels per EMU (x)
    sy = target_h / slide_h_emu   # pixels per EMU (y)

    slides = []
    for i, slide in enumerate(prs.slides):
        objects = []

        for shape in slide.shapes:
            # Skip shapes whose top edge is at or below the slide boundary
            # (Google Slides sometimes exports footer shapes outside the canvas)
            try:
                if shape.top >= slide_h_emu:
                    continue
            except Exception:
                pass
            try:
                objs = shape_to_objects(shape, sx, sy)
                objects.extend(objs)
            except Exception:
                pass  # never crash on a single bad shape

        slides.append({
            'id':         f's{i + 1}',
            'label':      f'Slide {i + 1}',
            'background': get_slide_bg_color(slide),
            'fabricJSON': {
                'version': '6.0.0',
                'objects': objects,
            },
            'richObjects': [],
        })

    return {
        'version': 1,
        'width':   target_w,
        'height':  target_h,
        'slides':  slides,
    }


# ── Entry point ───────────────────────────────────────────────────────────────

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(json.dumps({'error': 'Usage: pptx_extractor.py <file.pptx>'}))
        sys.exit(1)

    try:
        result = pptx_to_rslides(sys.argv[1])
        print(json.dumps(result))
    except Exception as e:
        print(json.dumps({'error': str(e), 'trace': traceback.format_exc()}))
        sys.exit(1)
