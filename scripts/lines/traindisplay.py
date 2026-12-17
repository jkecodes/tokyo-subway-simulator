"""Read station order, codes, names and readings from the Train-Display data files (text only, nothing is executed).

Source: https://github.com/jkecodes/Train-Display  src/data/*.ts and public/tracks/*.json
The .ts files are parsed with regular expressions; the track files are JSON polylines per station pair.
"""
import json, re
from pathlib import Path

def parse_file(text):
    """Return {id: {meta..., 'stations': [...]}} for every `id: '...'` line block in one data file."""
    out = {}
    blocks = [m.start() for m in re.finditer(r"^export const \w+: TrainLine = \{", text, re.M)]
    blocks.append(len(text))
    for a, b in zip(blocks, blocks[1:]):
        body = text[a:b]
        def g(key, cast=str):
            m = re.search(r"^\s{2}%s: '([^']*)'" % key, body, re.M) if cast is str else re.search(r"^\s{2}%s: ([\w.]+)" % key, body, re.M)
            return m.group(1) if m else None
        lid = g('id')
        if not lid: continue
        stations = []
        s0 = body.find('stations:')
        seg = body[s0:]
        marks = [m for m in re.finditer(r"\bid: '([A-Za-z]+\d+[A-Za-z]?)'", seg)]
        for i, m in enumerate(marks):
            chunk = seg[m.start(): marks[i + 1].start() if i + 1 < len(marks) else len(seg)]
            def f(k):
                mm = re.search(r"\b%s: '([^']*)'" % k, chunk)
                return mm.group(1) if mm else ''
            lat = re.search(r"\blat: ([\d.]+)", chunk); lng = re.search(r"\blng: ([\d.]+)", chunk)
            stations.append({'id': m.group(1), 'code': f('code') or m.group(1), 'ja': f('ja') or f('nameJa'),
                             'furi': f('furi') or f('furigana'), 'en': f('en') or f('nameEn'),
                             'lat': float(lat.group(1)) if lat else None, 'lng': float(lng.group(1)) if lng else None})
        out[lid] = {'id': lid, 'lineCode': g('lineCode'), 'nameJa': g('nameJa'), 'nameEn': g('nameEn'), 'color': g('color'),
                    'series': g('vehicleSeries'), 'cars': int(g('carCount', int) or 0), 'loop': g('isLoop', int) == 'true',
                    'stations': stations}
    return out

def load_all(folder):
    lines = {}
    for p in sorted(Path(folder).glob('*.ts')):
        try: lines.update(parse_file(p.read_text(encoding='utf-8')))
        except Exception as e: print('skip', p.name, e)
    return lines

if __name__ == '__main__':
    import sys
    for lid, l in load_all(sys.argv[1]).items():
        bad = [s['id'] for s in l['stations'] if s['lat'] is None]
        print(f"{lid:22} {l['lineCode']:4} {len(l['stations']):3} cars={l['cars']:2} {l['stations'][0]['ja'] if l['stations'] else '-'} -> {l['stations'][-1]['ja'] if l['stations'] else '-'} nolatlng={len(bad)}")
