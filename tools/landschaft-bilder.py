#!/usr/bin/env python3
"""Landschaft auf Papier: Weiß zu Alpha, Beschnitt und WebP-/AVIF-Export.

Python 3.10+, Pillow 11.3+ und NumPy; AVIF wird bei verfügbarem Encoder ergänzt.
Vom Repository-Stamm aus:
  python3 tools/landschaft-bilder.py
  python3 tools/landschaft-bilder.py --season winter --crown /pfad/krone.png \
      --distance /pfad/ferne.png --skip-birds

Krone und Ferne landen im Satz-Ordner assets/landschaften/<satz>/ (Standard: burgberg-herbst) und werden in
dessen landschaft.json eingetragen – derselbe Ort, in den auch die Redaktion hochlädt (dort ohne AVIF).
Der Ast bleibt in assets/, die Vogelbilder liegen seit 23.10.2026 im Figurenpaket figuren/goch/bilder/. Die sechs
unveränderten Bestandsdateien werden jeweils aus bestand/ darunter gelesen.
Fehlen sie beim ersten Lauf, werden sie aus dem festgelegten Git-Stand restauriert.
Die Originalbilder im Vault werden ausschließlich gelesen.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, features, __version__ as pillow_version

REPO = Path(__file__).resolve().parent.parent
SOURCE_DIR = Path.home() / 'Documents/Second Brain/90_Meta/Design/Entwuerfe'
ORIGINAL_REF = '1204f11'
ORIGINALS = {
    'ast.webp': '1ba54a5f8bc67c1c8e00cff017eca25c4b99ab0a9151539d21896c1b25cb627d',
    'vogel.webp': 'aa83e830d9d9cba3847e67d778d3eb163ad3da0caece99f978187ac1eebc8576',
    'flugpose-1-aufschlag.webp': '89632a73b3c5b07d97a1d5831ed069218501cbb265f773dc09ae9415fab63682',
    'flugpose-2-gleiten.webp': 'ccaa59ed3d1a6440b517aadcfe6f62db8125438e735f5972877ecc80b2ba04f9',
    'flugpose-3-abschlag.webp': 'd4f05c80bd5eedbb9eb898688ba112fec0237233b49b53afee73b0ecf74673e9',
    'flugpose-4-landeanflug.webp': '2f5a953d78db8e0a812111bc434f86ca4d7531b2467c654718b394352438dd00',
}
BIRD_DIR = 'figuren/goch/bilder'  # Figurenpaket von Goch (FIGUREN.md); der Ast gehört zur Szene und bleibt in assets/
PAPER = np.array([243, 239, 229], dtype=np.float32)
# Augenpunkte der Vogelbilder (figuren/goch/figur.json): der Lichtpunkt im Auge ist kein Loch
EYES = {'vogel.webp': (400, 100), 'flugpose-1-aufschlag.webp': (570, 390), 'flugpose-2-gleiten.webp': (578, 375),
        'flugpose-3-abschlag.webp': (595, 318), 'flugpose-4-landeanflug.webp': (591, 378)}
ALPHA_QUALITY_BIRDS = 90  # deckende Silhouette mit weicher Kante: verlustarmes Alpha, sonst fransen die Ränder


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def source_dir(name: str) -> str:
    return 'assets' if name == 'ast.webp' else BIRD_DIR


def preserve_originals(repo: Path) -> dict:
    checks = {}
    for name, expected in ORIGINALS.items():
        folder = repo / source_dir(name) / 'bestand'
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / name
        data = path.read_bytes() if path.exists() else subprocess.check_output(
            ['git', 'show', f'{ORIGINAL_REF}:assets/{name}'], cwd=repo)
        if digest(data) != expected:
            raise ValueError(f'Bestandsquelle verändert: {path}')
        if not path.exists():
            path.write_bytes(data)
        checks[name] = {'bytes': len(data), 'sha256': expected, 'byte_identical_to_git': True}
    return checks


def white_to_alpha(image: Image.Image) -> Image.Image:
    """GIMP-artig: a=1-min(c)/255; f=(c-(1-a)*255)/a, ohne Maskenhalo."""
    source = np.asarray(image.convert('RGBA'), dtype=np.float32)
    rgb = source[:, :, :3]
    low = rgb.min(axis=2)
    alpha = 1.0 - low / 255.0
    # Neutrales PNG-/WebP-Weißrauschen darf keinen grauen Flächenschleier bilden.
    near_white = (low >= 250.0) & (rgb.max(axis=2) - low <= 5.0)
    alpha[near_white] = 0.0
    foreground = np.zeros_like(rgb)
    np.divide(rgb - (1.0 - alpha[:, :, None]) * 255.0,
              alpha[:, :, None], out=foreground, where=alpha[:, :, None] > 0)
    alpha *= source[:, :, 3] / 255.0
    out = np.dstack((np.clip(foreground, 0, 255), alpha * 255.0))
    return Image.fromarray(np.rint(out).astype(np.uint8), 'RGBA')


def enclosed_holes(low: np.ndarray, exterior: np.ndarray, background: int, keep: tuple = (), dark: float = 160.0) -> np.ndarray:
    """Eingeschlossene weiße Flächen, die die Flutfüllung vom Bildrand nicht erreicht – zwischen Zehen, Beinen und
    Federn (Robin, 23.10.2026: „zwischen seinen Füßen ist weiß“). Loch = weiß (min(R,G,B) >= background) und ringsum
    dunkle Umrisse (min(R,G,B) < dark) statt hellem Bauch: ab 12 Pixeln zu mindestens 30 %, kleine Flecken ab 4 Pixeln
    zu mindestens 50 %; nie am Auge (keep: Augenpunkte; der Lichtpunkt im Auge bleibt)."""
    candidate = (low >= background) & ~exterior
    height, width = low.shape
    seen = np.zeros_like(candidate)
    holes = np.zeros_like(candidate)
    for y0, x0 in zip(*np.nonzero(candidate)):
        if seen[y0, x0]:
            continue
        stack, points = [(y0, x0)], []
        seen[y0, x0] = True
        while stack:
            y, x = stack.pop()
            points.append((y, x))
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < height and 0 <= nx < width and candidate[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        if len(points) < 4:
            continue
        ys, xs = np.array(points).T
        if any((xs.mean() - ex) ** 2 + (ys.mean() - ey) ** 2 < 30 ** 2 for ex, ey in keep):
            continue
        top, left = max(ys.min() - 3, 0), max(xs.min() - 3, 0)
        bottom, right = min(ys.max() + 4, height), min(xs.max() + 4, width)
        part = np.zeros((bottom - top, right - left), dtype=np.uint8)
        part[ys - top, xs - left] = 255
        ring = (np.asarray(Image.fromarray(part).filter(ImageFilter.MaxFilter(5))) == 255) & (part == 0)
        share = (low[top:bottom, left:right][ring] < dark).mean()
        if share >= (0.3 if len(points) >= 12 else 0.5):
            holes[ys, xs] = True
    return holes


def opaque_cutout(image: Image.Image, background: int = 246, rim: int = 2, reach: float = 3.0, keep: tuple = ()) -> Image.Image:
    """Deckende Freistellung für Figuren (Vögel, Ast). Weiß-zu-Alpha allein macht helle Flächen wie den
    Bauch durchsichtig; hier wird die Silhouette per Flutfüllung vom Bildrand bestimmt (Hintergrund =
    min(R,G,B) >= background, 4er-Nachbarschaft). Innen: Alpha 1, Originalfarbe. Außen: Alpha 0.
    Kantensaum (rim Pixel breit): Deckung aus der nahen Innenfarbe geschätzt (c = f·d + 255·(1−d),
    kleinste Quadrate über RGB, f = Innenfarbe im Umkreis reach), nach unten durch Weiß-zu-Alpha
    begrenzt; die Saumfarbe wird vom eingemischten Weiß befreit. So entsteht vor dunklem Grund weder
    ein heller Saum noch ein Geisterbild."""
    source = np.asarray(image.convert('RGBA'), dtype=np.float32)
    rgb = source[:, :, :3]
    low = rgb.min(axis=2)
    height, width = low.shape
    mask = Image.new('L', (width+2, height+2), 255)  # ein Pixel Rand, damit die Füllung überall ansetzt
    mask.paste(Image.fromarray(np.where(low >= background, 255, 0).astype(np.uint8)), (1, 1))
    ImageDraw.floodfill(mask, (0, 0), 128)
    exterior = np.asarray(mask)[1:-1, 1:-1] == 128
    exterior = exterior | enclosed_holes(low, exterior, background, keep)  # eingeschlossenes Weiß zählt als Hintergrund
    inside = Image.fromarray(np.where(exterior, 0, 255).astype(np.uint8))
    core = np.asarray(inside.filter(ImageFilter.MinFilter(2*rim+1))) == 255  # sicher voll bedeckt
    lower = 1.0 - low / 255.0  # Weiß-zu-Alpha ist eine harte Untergrenze der Deckung
    near_white = (low >= 250.0) & (rgb.max(axis=2) - low <= 5.0)
    lower[near_white] = 0.0
    # Innenfarbe im Umkreis: vorgewichtete Mittelung (Farbe·Kern) / Kern, 8-Bit-Gauß genügt.
    blur = lambda a: np.asarray(Image.fromarray(np.rint(a).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(reach)), dtype=np.float32)
    weight = blur(core * 255.0) / 255.0
    local = np.dstack([blur(rgb[:, :, i] * core) for i in range(3)]) / np.maximum(weight, 1e-6)[:, :, None]
    contrast = 255.0 - local
    fit = ((255.0 - rgb) * contrast).sum(axis=2) / np.maximum((contrast * contrast).sum(axis=2), 1.0)
    known = weight > 0.02  # ohne Innenfarbe in Reichweite bleibt nur die Untergrenze
    coverage = np.where(known, np.clip(fit, 0.0, 1.0), lower)
    alpha = np.where(exterior, 0.0, np.where(core, 1.0, np.maximum(coverage, lower)))
    foreground = np.zeros_like(rgb)
    np.divide(rgb - (1.0 - alpha[:, :, None]) * 255.0,
              alpha[:, :, None], out=foreground, where=alpha[:, :, None] > 0)
    alpha *= source[:, :, 3] / 255.0
    out = np.dstack((np.clip(foreground, 0, 255), alpha * 255.0))
    return Image.fromarray(np.rint(out).astype(np.uint8), 'RGBA')


def remove_white_fringe(image: Image.Image, rim: int = 3) -> Image.Image:
    """Nur der Alpha-Randsaum wird vom eingemischten Weiß befreit; deckende Innenfarben bleiben.

    Die alte Astquelle enthält bereits einen weißen Saum in ihrem Alpha. Darum nach dem
    Zusammensetzen anwenden, auch auf das Originalpräfix. Geometrie und Landepunkt ändern sich nicht.
    """
    pixels = np.asarray(image.convert('RGBA'), dtype=np.float32)
    rgb, alpha = pixels[:, :, :3], pixels[:, :, 3] / 255.0
    solid = Image.fromarray(np.where(alpha >= .98, 255, 0).astype(np.uint8))
    core = np.asarray(solid.filter(ImageFilter.MinFilter(2*rim+1))) == 255
    edge = (~core) & (alpha > 0)
    coverage = 1.0 - rgb.min(axis=2) / 255.0
    unmatted = np.zeros_like(rgb)
    np.divide(rgb - (1-coverage[:, :, None])*255, coverage[:, :, None],
              out=unmatted, where=coverage[:, :, None] > 0)
    result = np.dstack((np.where(edge[:, :, None], np.clip(unmatted, 0, 255), rgb),
                       np.where(edge, alpha*coverage, alpha)*255))
    return Image.fromarray(np.rint(result).astype(np.uint8), 'RGBA')


def bbox_below_white(image: Image.Image, threshold: int = 245) -> tuple[int, int, int, int]:
    rgb = np.asarray(image.convert('RGB'))
    y, x = np.where(rgb.min(axis=2) < threshold)
    if len(x) == 0:
        raise ValueError('Quelle enthält keinen Bildinhalt unter dem Weiß-Schwellwert.')
    return int(x.min()), int(y.min()), int(x.max()) + 1, int(y.max()) + 1


# Ebenen eines Satzes: Größen und Budgets wie LAYERS in landscape.js (dort führend). Die Talebenen (mitte = Höhenzüge,
# hang, grund = Talgrund) liegen unterhalb der Bühne („Ein Tal“, 11.11.2026).
KINDS = {'krone': ([1000, 560], 120000), 'ferne': ([1400, 800], 150000),
         'mitte': ([1400, 900], 200000), 'hang': ([1400, 900], 200000), 'grund': ([1400, 900], 200000)}
TAL = ('mitte', 'hang', 'grund')


def crop_for(image: Image.Image, kind: str) -> tuple[int, int, int, int]:
    left, top, right, bottom = bbox_below_white(image)
    width, height = image.size
    if kind == 'krone':
        # Randkontakt oben/rechts bleibt erhalten, Blattspitzen links/unten mit Luft.
        pad = max(4, round(height * 0.008))
        return max(0, left-pad), max(0, top-pad), min(width, right+pad), min(height, bottom+pad)
    # Sehr blasse seitliche Höhenzüge bleiben erhalten; nur leeren Himmel entfernen.
    pad = max(8, round(height * 0.024))
    crop_top = max(0, top-pad)
    crop_height = max(round(width/(2.58 if kind in TAL else 3.8)), bottom + pad - crop_top)
    if crop_top + crop_height > height:
        crop_top = max(0, height-crop_height)
    return 0, crop_top, width, min(height, crop_top+crop_height)


def soften_edges(image: Image.Image, horizontal: float = 0.025, vertical: float = 0.025) -> Image.Image:
    """Nur den Auslauf der Ferne zur transparenten Begrenzung weich schließen."""
    pixels = np.array(image)
    width, height = image.size
    x = np.minimum(np.arange(width), np.arange(width)[::-1]) / max(1, round(width*horizontal))
    y = np.minimum(np.arange(height), np.arange(height)[::-1]) / max(1, round(height*vertical))
    sx = np.clip(x, 0, 1); sy = np.clip(y, 0, 1)
    sx = sx*sx*(3-2*sx); sy = sy*sy*(3-2*sy)
    pixels[:, :, 3] = np.rint(pixels[:, :, 3] * sy[:, None] * sx[None, :]).astype(np.uint8)
    pixels[pixels[:, :, 3] == 0, :3] = 0
    return Image.fromarray(pixels, 'RGBA')


def soften_bottom(image: Image.Image, fraction: float = 0.28) -> Image.Image:
    """Talebenen laufen nur unten aus; die Kammlinie oben und die Seitenränder bleiben, wie sie sind."""
    pixels = np.array(image)
    height = image.size[1]
    fade = max(1, round(height*fraction))
    t = np.clip((height - 1 - np.arange(height)) / fade, 0, 1)
    pixels[:, :, 3] = np.rint(pixels[:, :, 3] * (t*t*(3-2*t))[:, None]).astype(np.uint8)
    pixels[pixels[:, :, 3] == 0, :3] = 0
    return Image.fromarray(pixels, 'RGBA')


def source_stats(path: Path, image: Image.Image) -> dict:
    rgb = np.asarray(image.convert('RGB'))
    white = rgb.min(axis=2) >= 250
    try:
        label = str(path.relative_to(REPO))
    except ValueError:
        label = path.name
    return {
        'source': label,
        'source_sha256': digest(path.read_bytes()),
        'source_bytes': path.stat().st_size,
        'source_size': list(image.size),
        'source_mode': image.mode,
        'white_threshold_rgb_each_channel_at_least': 250,
        'source_white_fraction': round(float(white.mean()), 6),
        'source_white_mean_rgb': np.round(rgb[white].mean(axis=0), 4).tolist() if white.any() else None,
        'content_bbox_threshold_min_channel_below': 245,
        'content_bbox': list(bbox_below_white(image)),
    }


def alpha_stats(image: Image.Image) -> dict:
    alpha = np.asarray(image.convert('RGBA'))[:, :, 3]
    return {
        'alpha_min': int(alpha.min()), 'alpha_max': int(alpha.max()),
        'alpha_mean': round(float(alpha.mean()), 4),
        'transparent_fraction': round(float((alpha == 0).mean()), 6),
        'partial_alpha_fraction': round(float(((alpha > 0) & (alpha < 255)).mean()), 6),
    }


def composite(pixels: np.ndarray, background: np.ndarray) -> np.ndarray:
    alpha = pixels[:, :, 3:] / 255.0
    return pixels[:, :, :3] * alpha + background * (1-alpha)


def export(image: Image.Image, destination: Path, quality: int, byte_limit: int | None = None, alpha_quality: int = 100) -> dict:
    settings = {'format': 'WEBP', 'quality': quality, 'method': 6, 'exact': False, 'alpha_quality': alpha_quality}
    if destination.suffix == '.avif':
        settings = {'format': 'AVIF', 'quality': quality, 'speed': 4, 'subsampling': '4:2:0'}
    buffer = io.BytesIO()
    image.save(buffer, **settings)
    encoded = buffer.getvalue()
    if byte_limit and len(encoded) > byte_limit:
        raise ValueError(f'{destination.name}: {len(encoded)} Bytes überschreiten {byte_limit} Bytes.')
    destination.write_bytes(encoded)
    decoded = Image.open(io.BytesIO(encoded)).convert('RGBA')
    before = np.asarray(image, dtype=np.float32)
    after = np.asarray(decoded, dtype=np.float32)
    paper_error = abs(composite(before, PAPER) - composite(after, PAPER))
    return {
        'file': report_label(destination),
        'size': list(image.size), 'bytes': len(encoded), 'quality': quality,
        'alpha_quality': alpha_quality if destination.suffix == '.webp' else 'AVIF quality',
        'sha256': digest(encoded), 'byte_limit': byte_limit,
        'paper_composite_mean_abs_error_rgb': round(float(paper_error.mean()), 5),
        **alpha_stats(decoded),
    }


def report_label(path: Path) -> str:
    try:
        return str(path.resolve().relative_to(REPO))
    except ValueError:
        return 'assets/' + path.name


def register_layers(set_dir: Path, slug: str, season: str, images: list, avif: bool) -> None:
    """Krone und Ferne in landschaft.json des Satzes eintragen (Datei anlegen, falls neu) – wie die Redaktion."""
    path = set_dir / 'landschaft.json'
    data = {}
    if path.exists():
        try:
            data = json.loads(path.read_text(encoding='utf-8'))
        except ValueError:
            data = {}
    data.setdefault('name', slug.replace('-', ' ').title())
    data.setdefault('ebenen', {})
    data.setdefault('blaetter', {'herbst': 'blaetter', 'winter': 'schnee', 'fruehling': 'blueten', 'sommer': 'keine'})
    data.setdefault('himmel', {'nacht': ['#172137', '#242C38', '#242C38'], 'daemmerung': ['#4E6378', '#D4B8A0', '#D99B69'],
                               'tief': ['#CFDEE2', '#F2DDC1', '#E5B282'], 'tag': ['#E2ECEC', '#F6EEDF', '#F6EEDF']})
    for entry in images:
        for out in entry['outputs']:
            name = Path(out['file']).name
            m = re.fullmatch(r'(' + '|'.join(KINDS) + r')-([a-z0-9-]+)-(\d+)\.webp', name)
            if m and m.group(2) == season and int(m.group(3)) == KINDS[m.group(1)][0][0]:
                data['ebenen'].setdefault(season, {})[m.group(1)] = {'avif': bool(avif), 'bytes': out['bytes']}
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def build_landscape(path: Path, kind: str, season: str, output: Path, avif: bool) -> dict:
    source = Image.open(path)
    report = source_stats(path, source)
    crop = crop_for(source, kind)
    cropped = source.crop(crop)
    report.update({'crop': list(crop), 'cropped_size': list(cropped.size),
                   'horizontal_edge_fade_fraction': 0.025 if kind == 'ferne' else 0,
                   'vertical_edge_fade_fraction': 0.025 if kind == 'ferne' else 0,
                   'bottom_fade_fraction': 0.28 if kind in TAL else 0,
                   'outputs': []})
    sizes, budget = KINDS[kind]
    for width in sizes:
        height = round(width * cropped.height / cropped.width)
        radius = (1.0 if width == 1000 else 0.5) if kind == 'krone' else 0.0
        # Ein Pixel Vorfilter ist bei 450–550 CSS-Pixeln ca. ein halber Bildschirmpixel.
        resized_source = cropped.resize((width, height), Image.Resampling.LANCZOS)
        if radius:
            resized_source = resized_source.filter(ImageFilter.GaussianBlur(radius))
        cutout = white_to_alpha(resized_source)
        if kind == 'ferne':
            cutout = soften_edges(cutout)
        elif kind in TAL:
            cutout = soften_bottom(cutout)
        for ext in ['webp', *(['avif'] if avif else [])]:
            name = f'{kind}-{season}-{width}.{ext}'
            entry = export(cutout, output/name, 82 if ext == 'avif' else 83,
                           budget, 40 if kind == 'krone' else 100)
            entry['source_prefilter_gaussian_radius_px_at_export_size'] = radius
            report['outputs'].append(entry)
    return report


def build_birds(repo: Path, output: Path) -> list[dict]:
    reports = []
    for name in ORIGINALS:
        if name == 'ast.webp':
            continue
        path = repo / BIRD_DIR / 'bestand' / name
        source = Image.open(path)
        keep = (EYES[name],) if name in EYES else ()
        cutout = remove_white_fringe(opaque_cutout(source, keep=keep))  # deckend: der helle Bauch darf Blätter und Nachthimmel nicht durchscheinen lassen
        report = source_stats(path, source)
        report['matte'] = 'opaque_cutout + remove_white_fringe: deckende Innenfläche, 3px Saum vom Weiß befreit'
        report['crop'] = [0, 0, *source.size]
        report['outputs'] = [export(cutout, output/name, 81, alpha_quality=ALPHA_QUALITY_BIRDS)]  # 81: mit freien Löchern zwischen den Zehen bleibt die Summe unter 600 KB
        reports.append(report)
    total = sum(r['outputs'][0]['bytes'] for r in reports)
    if total > 600000:
        raise ValueError(f'Vögel überschreiten 600000 Bytes: {total}')
    return reports


def build_branch(path: Path, repo: Path, output: Path) -> dict:
    source=Image.open(path)
    original_path = repo/'assets/bestand/ast.webp'
    original=np.asarray(Image.open(original_path).convert('RGBA'),dtype=np.float32)
    start=864; blend=136; width=2800; height=167
    crop=(round(source.width*950/2172),round(source.height*270/724),source.width,round(source.height*410/724))
    cut=opaque_cutout(source).crop(crop)  # deckend wie der Bestandsast links
    scale=(width-start)/cut.width
    cut=cut.resize((width-start,round(cut.height*scale)),Image.Resampling.LANCZOS)
    new=np.asarray(cut,dtype=np.float32)
    def center(column):
     weight=column[:,3]/255.0*(1-column[:,:3].mean(1)/255.0)
     smooth=np.convolve(weight,np.ones(15),'same'); peak=np.argmax(smooth)
     lo=max(0,peak-11); hi=min(len(weight),peak+12)
     return float(np.average(np.arange(lo,hi),weights=weight[lo:hi]))
    old_center=np.array([center(original[:,x]) for x in range(start,start+blend)])
    new_center=np.array([center(new[:,x]) for x in range(new.shape[1])])
    base_shift=old_center[0]-new_center[0]
    shift=np.full(new.shape[1],base_shift)
    shift[:blend]=old_center-new_center[:blend]
    end=min(new.shape[1],blend+250)
    t=np.linspace(0,1,end-blend); t=t*t*(3-2*t)
    shift[blend:end]=shift[blend-1]*(1-t)+base_shift*t
    rows=np.arange(height)
    extension=np.zeros((height,width-start,4),dtype=np.float32)
    for x in range(new.shape[1]):
     # Die Anschlussstärke nähert sich innerhalb des Übergangs der neuen Zeichnung an.
     strength=0.65+0.35*min(1,x/250)
     sample=(rows-shift[x]-new_center[x])/strength+new_center[x]
     for channel in range(4):
      extension[:,x,channel]=np.interp(sample,np.arange(new.shape[0]),new[:,x,channel],left=0,right=0)
    result=np.zeros((height,width,4),dtype=np.float32)
    result[:,:start]=original[:,:start]
    result[:,start:]=extension
    # Farb- und Alphablende in vormultiplizierter Darstellung vermeidet doppelte Astkanten.
    left=original[:,start:start+blend].copy()/255.0;right=extension[:,:blend].copy()/255.0
    left[:,:,:3]*=left[:,:,3:];right[:,:,:3]*=right[:,:,3:]
    t=np.linspace(0,1,blend)[None,:,None]; t=t*t*(3-2*t)
    mix=left*(1-t)+right*t
    np.divide(mix[:,:,:3],mix[:,:,3:],out=mix[:,:,:3],where=mix[:,:,3:]>0)
    result[:,start:start+blend]=mix*255
    result=np.rint(np.clip(result,0,255)).astype(np.uint8)
    result[:,:start]=original[:,:start].astype(np.uint8)
    image = remove_white_fringe(Image.fromarray(result, 'RGBA'))
    destination = output/'ast.webp'
    image.save(destination, lossless=True, quality=100, method=6, exact=True)
    decoded = Image.open(destination).convert('RGBA')
    original_prefix = original[:, :start].astype(np.uint8).tobytes()
    output_prefix = np.asarray(decoded)[:, :start].tobytes()
    if np.asarray(decoded).tobytes() != np.asarray(image).tobytes():
        raise ValueError('Ast wurde beim verlustfreien Export verändert.')
    report = source_stats(path, source)
    report.update({
        'generation_provenance': 'OpenAI Imagegen, 20.09.2026, exec-4f13beb2-c737-4585-8a67-9ac03f1016d9',
        'source_storage': 'tools/landschaft-ast-quelle.webp: verlustfreie RGB-Kopie der generierten PNG-Quelle',
        'crop': list(crop), 'extension_uniform_scale': scale,
        'original_prefix_width': start, 'original_prefix_height': height,
        'blend_x_start_inclusive': start, 'blend_x_end_exclusive': start+blend,
        'join': 'Hauptlinie spaltenweise ausgerichtet, lokale Aststärke 0.65→1 über 250px, vormultiplizierte Alphablende.',
        'original_prefix_rgba_sha256': digest(original_prefix),
        'output_prefix_rgba_sha256': digest(output_prefix),
        'prefix_pixels_identical_fraction': float(np.all(np.asarray(decoded)[:, :start] == original[:, :start], axis=2).mean()),
        'prefix_edge_correction': '22.09.2026: Weißsaum auch im bisherigen Präfix entfernt; Pixelpositionen und deckende Innenflächen bleiben erhalten.',
        'outputs': [{
            'file': report_label(destination), 'size': [width, height],
            'bytes': destination.stat().st_size, 'sha256': digest(destination.read_bytes()),
            'lossless': True, 'exact': True, **alpha_stats(decoded),
        }, *build_branch_sizes(output)],
    })
    return report


# Kleinere Fassungen des langen Asts für srcset auf der Startseite (03.12.2026): Am Rechner mit einfacher Pixeldichte und am Handy
# bis etwa 1,75-facher Dichte genügen 1677 px; ast.webp (2800 px) bleibt größte Fassung für dichte Bildschirme. Gleiches
# Seitenverhältnis wie 2800 × 167 (height: auto), Verkleinerung vormultipliziert, damit kein heller Saum an der Kante entsteht.
BRANCH_SIZES = ((1677, 100), (838, 50))


def build_branch_sizes(output: Path) -> list[dict]:
    source = Image.open(output/'ast.webp').convert('RGBa')
    entries = []
    for width, height in BRANCH_SIZES:
        small = source.resize((width, height), Image.Resampling.LANCZOS).convert('RGBA')
        entries.append(export(small, output/f'ast-{width}.webp', 90))
    return entries


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--season', default='herbst', help='ASCII-Jahreszeit im Ausgabedateinamen')
    parser.add_argument('--set', dest='landscape_set', default='burgberg-herbst', help='Satz-Ordner unter assets/landschaften/ für Krone und Ferne')
    parser.add_argument('--crown', type=Path, help='Original-PNG der Krone')
    parser.add_argument('--distance', type=Path, help='Original-PNG der Ferne')
    parser.add_argument('--mid', type=Path, help='Original-PNG der Höhenzüge (Talebene mitte); nur mit Angabe gebaut')
    parser.add_argument('--slope', type=Path, help='Original-PNG des Hangs (Talebene hang); nur mit Angabe gebaut')
    parser.add_argument('--valley', type=Path, help='Original-PNG des Talgrunds (Talebene grund); nur mit Angabe gebaut')
    parser.add_argument('--branch', type=Path, help='Quellbild der rechten Astverlängerung')
    parser.add_argument('--skip-branch', action='store_true')
    parser.add_argument('--skip-crown', action='store_true')
    parser.add_argument('--skip-distance', action='store_true')
    parser.add_argument('--skip-birds', action='store_true')
    parser.add_argument('--no-avif', action='store_true')
    parser.add_argument('--repo', type=Path, default=REPO, help=argparse.SUPPRESS)
    parser.add_argument('--output-dir', type=Path, help='QA-Ausgabeordner; Standard: assets/')
    parser.add_argument('--report', type=Path, help='Standard: tools/landschaft-bilder.json')
    args = parser.parse_args()
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', args.season):
        parser.error('--season benötigt Kleinbuchstaben/Ziffern und optionale Bindestriche.')
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', args.landscape_set) or len(args.landscape_set) > 40:
        parser.error('--set benötigt Kleinbuchstaben/Ziffern und optionale Bindestriche (höchstens 40 Zeichen).')
    if args.season != 'herbst':
        if not args.skip_crown and not args.crown:
            parser.error('Andere Jahreszeiten benötigen --crown oder --skip-crown.')
        if not args.skip_distance and not args.distance:
            parser.error('Andere Jahreszeiten benötigen --distance oder --skip-distance.')
    repo = args.repo.resolve()
    output = args.output_dir or repo/'assets'
    set_dir = output if args.output_dir else repo/'assets/landschaften'/args.landscape_set  # Krone und Ferne
    report_path = args.report or repo/'tools/landschaft-bilder.json'
    crown = args.crown or SOURCE_DIR/'16_Krone_Herbst.png'
    distance = args.distance or SOURCE_DIR/'17_Ferne_Herbst.png'
    branch = args.branch or repo/'tools/landschaft-ast-quelle.webp'
    for path, skip in [(crown, args.skip_crown), (distance, args.skip_distance), (branch, args.skip_branch)]:
        if not skip and not path.is_file():
            parser.error(f'Quelldatei fehlt: {path}')
    output.mkdir(parents=True, exist_ok=True)
    set_dir.mkdir(parents=True, exist_ok=True)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    avif = not args.no_avif and features.check('avif')
    report = {
        'pipeline_version': 4, 'season': args.season,
        'runtime': {'pillow': pillow_version, 'numpy': np.__version__, 'avif_encoder': avif},
        'method': {
            'color_to_alpha': 'a = 1 - min(R,G,B)/255; f = (rgb - (1-a)*255)/a',
            'near_white_cleanup': 'min(R,G,B) >= 250 und max(rgb)-min(rgb) <= 5 → Alpha 0',
            'figure_matte': 'Vögel und Ast-Verlängerung: Silhouette per Flutfüllung vom Bildrand (min(R,G,B) >= 246 = Hintergrund), innen Alpha 1 mit Originalfarbe, Saum 2 px: Deckung aus naher Innenfarbe geschätzt (kleinste Quadrate, Umkreis 3 px), Untergrenze Farbe-zu-Alpha, Saumfarbe vom Weiß befreit. Krone und Ferne bleiben Farbe-zu-Alpha (Papier scheint durch).',
            'fringe_cleanup': '3px Alpha-Randsaum bei Vögeln und gesamtem Ast zusätzlich Farbe-zu-Alpha; deckende Innenflächen unverändert.',
            'existing_alpha': 'Ausgangsalpha wird multipliziert; Vögel immer aus unverändertem Bestand.',
            'resampling': 'Lanczos; source RGB vor CTA; Ast RGBA/Pillow (vorgewichtetes Alpha)',
            'prefilter': 'Krone 1px bei 1000px, 0.5px bei 560px; Vögel und Ferne ohne Vorfilter.',
            'webp_alpha_quality': f'40 für Krone, {ALPHA_QUALITY_BIRDS} für Vögel, 100 für Ferne; Ast vollständig verlustfrei.',
            'avif': 'Qualität 82, speed 4, YUV 4:2:0',
            'webp_rgb_quality': {'landscape': 83, 'birds': 82}, 'paper_rgb': PAPER.astype(int).tolist(),
            'crop_coordinates': '[links, oben, rechts exklusiv, unten exklusiv]',
            'fallback': f'bestand/ (assets/ für den Ast, {BIRD_DIR}/ für den Vogel) enthält byteidentische Originale aus Git {ORIGINAL_REF}.',
        },
        'originals': preserve_originals(repo), 'images': [],
    }
    if not args.skip_crown:
        report['images'].append(build_landscape(crown, 'krone', args.season, set_dir, avif))
    if not args.skip_distance:
        report['images'].append(build_landscape(distance, 'ferne', args.season, set_dir, avif))
    tal = [(k, p) for k, p in (('mitte', args.mid), ('hang', args.slope), ('grund', args.valley)) if p]
    for kind, source_path in tal:
        report['images'].append(build_landscape(source_path, kind, args.season, set_dir, avif))
    if not args.output_dir and (tal or not (args.skip_crown and args.skip_distance)):
        register_layers(set_dir, args.landscape_set, args.season, report['images'], avif)
    if not args.skip_birds:
        report['images'].extend(build_birds(repo, args.output_dir or repo/BIRD_DIR))
    if not args.skip_branch:
        report['images'].append(build_branch(branch, repo, output))
    # Teilläufe (--skip-…) behalten die Einträge früherer Läufe für nicht neu gebaute Dateien.
    built = {o['file'] for entry in report['images'] for o in entry['outputs']}
    if report_path.exists():
        try:
            previous = json.loads(report_path.read_text(encoding='utf-8')).get('images', [])
        except (OSError, ValueError):
            previous = []
        keep = lambda e: not any(o['file'] in built for o in e.get('outputs', [])) and all((repo / o['file']).exists() for o in e.get('outputs', []))
        report['images'] = [e for e in previous if keep(e)] + report['images']  # verschwundene Dateien fallen aus dem Bericht
    report['landscape_set'] = args.landscape_set
    report['available_seasons'] = sorted({p.name[len('krone-'):-len('-1000.webp')] for p in set_dir.glob('krone-*-1000.webp')} & {p.name[len('ferne-'):-len('-1400.webp')] for p in set_dir.glob('ferne-*-1400.webp')})
    outputs = [o for entry in report['images'] for o in entry['outputs']]
    report['total_output_bytes'] = sum(o['bytes'] for o in outputs)
    report['bird_webp_bytes'] = sum(o['bytes'] for o in outputs if Path(o['file']).name in ORIGINALS and Path(o['file']).name != 'ast.webp')
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for item in outputs:
        print(f"{item['file']}: {item['size'][0]}×{item['size'][1]}, {item['bytes']} Bytes")
    print(f"Gesamt: {report['total_output_bytes']} Bytes; Bericht: {report_path}")


if __name__ == '__main__':
    main()
