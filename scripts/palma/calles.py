"""Junta los nombres de las calles en public/mapa/calles.bin (JSON con gzip). Lo lee src/calles/calles.ts.

  python calles.py <carpeta de datos>

Usa ov/calles.parquet (Overture Maps, de OpenStreetMap), el mismo trazado que dibuja celdas.py: cada nombre cae sobre su calle.
"""
import collections, gzip, json, os, re, sys
import numpy as np, pyarrow.parquet as pq, shapely
from shapely.geometry import shape

D = sys.argv[1] + '/'
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../')
M = dict(re.findall(r'export const (\w+) = (-?[\d.]+)', open(RAIZ + 'scripts/marco.mjs').read()))
LON0, MER0, E = float(M['LON0']), float(M['MER0']), float(M['ESCALA'])
PASO = 50  # pasos por unidad del mapa: medio metro
# De más a menos importante: con poco sitio, sale antes el nombre de una avenida que el de un callejón.
RANGO = {'motorway': 0, 'trunk': 0, 'primary': 0, 'secondary': 1, 'tertiary': 2, 'pedestrian': 2, 'living_street': 3, 'residential': 3, 'unclassified': 3, 'steps': 4, 'service': 4, 'footway': 4, 'track': 4, 'path': 4}

def al_mapa(g):
    return shapely.transform(g, lambda a: np.c_[(a[:, 0] - LON0) * E, (-180 / np.pi * np.log(np.tan(np.pi / 4 + np.radians(a[:, 1]) / 2)) - MER0) * E])

palma = al_mapa(shapely.union_all([shapely.make_valid(shape(f['geometry'])) for f in json.load(open(RAIZ + 'scripts/palma/barriadas.geojson'))['features']])).buffer(.4)
shapely.prepare(palma)
por = collections.defaultdict(list)
for r in pq.read_table(D + 'ov/calles.parquet').to_pylist():
    nombre = ((r['names'] or {}).get('primary') or '').strip()
    vale = [v for x in (r['road_flags'] or []) for v in x['values']]
    if r['subtype'] != 'road' or not nombre or r['class'] not in RANGO or 'is_tunnel' in vale: continue
    g = al_mapa(shapely.from_wkb(r['geometry']))
    if palma.intersects(g): por[nombre[0].upper() + nombre[1:]].append((RANGO[r['class']], g))

sale = []
for nombre, partes in sorted(por.items()):
    lineas = shapely.line_merge(shapely.union_all([g for _, g in partes]))
    cadenas = []
    for l in shapely.get_parts(lineas):
        q = np.round(shapely.get_coordinates(l.simplify(.03)) * PASO).astype(int)
        cadenas.append(np.r_[q[:1], np.diff(q, axis=0)].ravel().tolist())
    rango = min(collections.Counter(r for r, _ in partes).most_common(), key=lambda x: (-x[1], x[0]))[0]
    sale.append([nombre, rango, *cadenas])
b = gzip.compress(json.dumps(sale, separators=(',', ':'), ensure_ascii=False).encode(), 9, mtime=0)
open(RAIZ + 'public/mapa/calles.bin', 'wb').write(b)
print('calles', len(sale), 'KB', len(b) // 1024)
