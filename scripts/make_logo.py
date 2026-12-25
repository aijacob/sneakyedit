"""Draws the logo files in assets/. Needs fonttools and brotli."""
import os
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = os.path.join(os.path.dirname(__file__), '..')
font = instantiateVariableFont(TTFont(os.path.join(root, 'web/fonts/archivo.woff2')), {'wght': 800, 'wdth': 108})
glyphs, cmap, upm = font.getGlyphSet(), font.getBestCmap(), font['head'].unitsPerEm

def text(s, x, y, size, track=-0.02):
    pen = SVGPathPen(glyphs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    k = size / upm
    for c in s:
        g = cmap[ord(c)]
        glyphs[g].draw(TransformPen(pen, (k, 0, 0, -k, x, y)))
        x += (glyphs[g].width + track * upm) * k
    return pen.getCommands(), x

# The pink copy peeks out behind the white one. One line on it has moved.
def mark(x=0, line='#2b2f83', edge=''):
    return (f'<g transform="translate({x} 0)"><path fill="#f7b6c6" {edge}d="M22 6h34v46H22z"/><path fill="{line}" d="M46 35h16v5H46z"/>'
            f'<path fill="#fff" {edge}d="M6 14h34v46H6z"/><path fill="{line}" d="M12 24h22v5H12zM12 34h22v5H12zM12 44h14v5H12z"/></g>')

def logo(ink, edge=''):
    a, x = text('sneaky', 78, 47, 44)
    b, end = text('edit', x + 9, 47, 44)
    w = round(end + 10)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} 66" role="img" aria-label="sneakyedit">{mark(0, edge=edge)}'
            f'<path fill="{ink}" d="{a}"/><path fill="#f7b6c6" d="M{x + 1:.1f} 8h{end - x + 6:.1f}v50h-{end - x + 6:.1f}z"/><path fill="#2b2f83" d="{b}"/></svg>\n')

out = os.path.join(root, 'assets'); os.makedirs(out, exist_ok=True)
stroke = 'stroke="#2b2f83" stroke-width="2.5" '
open(os.path.join(out, 'logo.svg'), 'w').write(logo('#2b2f83', stroke))
open(os.path.join(out, 'logo-dark.svg'), 'w').write(logo('#ffffff'))
open(os.path.join(out, 'mark.svg'), 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 66 66"><path fill="#2b2f83" d="M0 0h66v66H0z"/>{mark(0)}</svg>\n')
