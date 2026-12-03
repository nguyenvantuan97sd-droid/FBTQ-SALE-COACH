"""Sinh CSS giao diện TỐI tự động từ toàn bộ CSS của app (chạy trong build.py).
Nguyên tắc: nền sáng -> nền tối cùng sắc độ; chữ tối -> chữ sáng; viền sáng -> viền tối.
Màu thương hiệu (#1f6feb) và màu trạng thái đậm (xanh lá, cam, đỏ) giữ nguyên.
Mọi luật sinh ra có tiền tố html[data-theme="dark"] nên giao diện sáng không đổi."""
import re, colorsys

PRE = 'html[data-theme="dark"]'
HEX = re.compile(r'#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b')
RGBA = re.compile(r'rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)')


def _rgb(h):
    h = h.lstrip('#')
    if len(h) == 3:
        h = ''.join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def _lum(rgb):
    f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (f(x) for x in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _hex(rgb):
    return '#%02x%02x%02x' % tuple(max(0, min(255, round(x * 255))) for x in rgb)


def dark_bg(rgb):
    """nền sáng -> nền tối giữ sắc độ"""
    h, l, s = colorsys.rgb_to_hls(*rgb)
    if _lum(rgb) > 0.93 and s < 0.5:          # trắng / gần trắng -> bề mặt thẻ
        return (0x16 / 255, 0x20 / 255, 0x36 / 255)
    return colorsys.hls_to_rgb(h, 0.14 + (1 - l) * 0.35, min(s, 0.55))


def light_tx(rgb):
    """chữ tối -> chữ sáng giữ sắc độ"""
    h, l, s = colorsys.rgb_to_hls(*rgb)
    return colorsys.hls_to_rgb(h, 0.86 - l * 0.25, min(s, 0.6))


def map_color(tok, kind):
    m = HEX.fullmatch(tok)
    if m:
        rgb, a = _rgb(tok), None
    else:
        m = RGBA.fullmatch(tok)
        if not m:
            return None
        rgb, a = tuple(int(m.group(i)) / 255 for i in (1, 2, 3)), m.group(4)
    L = _lum(rgb)
    if kind == 'bg' and L > 0.55:
        out = dark_bg(rgb)
    elif kind == 'tx' and L < 0.2:
        out = light_tx(rgb)
    elif kind == 'bd' and L > 0.6:
        out = (0x2a / 255, 0x37 / 255, 0x52 / 255)
    else:
        return None
    if a is not None:
        return 'rgba(%d,%d,%d,%s)' % (round(out[0] * 255), round(out[1] * 255), round(out[2] * 255), a)
    return _hex(out)


def map_value(v, kind):
    changed = [False]

    def rep(m):
        n = map_color(m.group(0), kind)
        if n:
            changed[0] = True
            return n
        return m.group(0)
    out = re.sub(r'#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b|rgba?\([^)]*\)', rep, v)
    if kind == 'bg' and re.search(r'\bwhite\b', out):
        out = re.sub(r'\bwhite\b', '#162036', out); changed[0] = True
    if kind == 'tx' and re.search(r'\bblack\b', out):
        out = re.sub(r'\bblack\b', '#e6ecf7', out); changed[0] = True
    return out if changed[0] else None


PROPS = {'background': 'bg', 'background-color': 'bg', 'background-image': 'bg', 'color': 'tx', 'fill': 'tx',
         'border': 'bd', 'border-color': 'bd', 'border-top': 'bd', 'border-bottom': 'bd', 'border-left': 'bd', 'border-right': 'bd',
         'border-top-color': 'bd', 'border-bottom-color': 'bd', 'outline': 'bd', 'stroke': 'bd'}


def _decls(body):
    out = []
    for d in body.split(';'):
        if ':' not in d:
            continue
        p, v = d.split(':', 1)
        p = p.strip().lower()
        if p not in PROPS or 'var(' in v and not HEX.search(v):
            continue
        n = map_value(v, PROPS[p])
        if n:
            out.append(p + ':' + n.strip())
    return out


def _prefix(sel):
    parts = []
    for s in sel.split(','):
        s = s.strip()
        if not s or s.startswith('@') or ':root' in s or 'data-theme' in s:
            continue
        if s.startswith('html'):
            s = s[4:]
            parts.append(PRE + s)
        elif s.startswith('body'):
            parts.append(PRE + ' ' + s)
        else:
            parts.append(PRE + ' ' + s)
    return ','.join(parts)


def _walk(css):
    """trả về list (media|None, selector, body) — hỗ trợ @media lồng 1 cấp"""
    out, i, n = [], 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0:
            break
        head = css[i:j].strip()
        if head.startswith('@media') or head.startswith('@supports'):
            depth, k = 1, j + 1
            while k < n and depth:
                depth += {'{': 1, '}': -1}.get(css[k], 0); k += 1
            for _, s, b in _walk(css[j + 1:k - 1]):
                out.append((head, s, b))
            i = k
            continue
        if head.startswith('@'):
            depth, k = 1, j + 1
            while k < n and depth:
                depth += {'{': 1, '}': -1}.get(css[k], 0); k += 1
            i = k
            continue
        k = css.find('}', j)
        out.append((None, head, css[j + 1:k]))
        i = k + 1
    return out


def generate(html):
    css = ''.join(re.findall(r'<style(?![^>]*fbtq-theme)[^>]*>(.*?)</style>', html, re.S))
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    rules, seen = [], set()
    for media, sel, body in _walk(css):
        if 'prefers-color-scheme' in (media or '') or (media or '').startswith('@media print'):
            continue
        d = _decls(body)
        ps = _prefix(sel)
        if not d or not ps:
            continue
        r = ps + '{' + ';'.join(d) + '}'
        r = (media + '{' + r + '}') if media else r
        if r not in seen:
            seen.add(r); rules.append(r)
    return '\n'.join(rules)
