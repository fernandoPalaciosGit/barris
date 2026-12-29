"""Prepara el detalle de cerca: una celda de 600 m por archivo, en public/mapa/celdas/<columna>-<fila>.bin (JSON con gzip).

  python celdas.py <carpeta de datos>

La carpeta trae ov/ (Overture Maps), btib/ (IDEIB, 1:5000) y orto/ (PNOA 2024 a 0,5 m, solo para medir: no se publica).
El formato lo lee src/mapa/celda.ts.
"""
import collections, gzip, json, math, os, re, struct, sys
from multiprocessing import Pool
import numpy as np, pyarrow.parquet as pq, shapely
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import LinearNDInterpolator
from shapely.geometry import box, shape, Point
from shapely.strtree import STRtree

D = sys.argv[1] + '/'
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../')
M = dict(re.findall(r'export const (\w+) = (-?[\d.]+)', open(RAIZ + 'scripts/marco.mjs').read()))
LON0, MER0, E = float(M['LON0']), float(M['MER0']), float(M['ESCALA'])
CELDA, FINO, AIRE = 24, 200, 1.2  # unidades por celda, pasos por unidad (12,5 cm) y margen
METRO = 1 / 25

def al_mapa(g):
    return shapely.transform(g, lambda a: np.c_[(a[:, 0] - LON0) * E, (-180 / np.pi * np.log(np.tan(np.pi / 4 + np.radians(a[:, 1]) / 2)) - MER0) * E])

# ---------- relieve de las piezas: árboles y casas se apoyan en la misma malla que se ve ----------
def relieve():
    b = gzip.decompress(open(RAIZ + 'public/mapa/piezas.bin', 'rb').read()); n, c, P = struct.unpack_from('<I', b)[0], 4, []
    for _ in range(n):
        p, t, l = struct.unpack_from('<3I', b, c); c += 12
        P.append(np.frombuffer(b, '<u2', p * 3, c).reshape(-1, 3)); c += 2 * (p * 3 + t + l)
    P = np.concatenate(P).astype(float); _, i = np.unique(P[:, :2], axis=0, return_index=True); P = P[i]
    return LinearNDInterpolator(P[:, :2] / 60 - 5, P[:, 2], fill_value=0)

def filas(n): return pq.read_table(f'{D}ov/{n}.parquet').to_pylist()
def btib(n):
    for f in json.load(open(f'{D}btib/{n}.json')):
        g = f['geometry']
        if 'rings' in g:
            r = [shapely.polygons(x) for x in g['rings'] if len(x) > 3]
            if not r: continue
            s = r[0]
            for x in r[1:]: s = shapely.symmetric_difference(shapely.make_valid(s), shapely.make_valid(x))
            yield f['attributes'], shapely.make_valid(s)
        else:
            t = [shapely.linestrings(np.array(x)[:, :2]) for x in g['paths'] if len(x) > 1]
            if t: yield f['attributes'], shapely.multilinestrings(t)
def tags(r): return dict(r.get('source_tags') or [])

def caja_en(o, a, s0, t0, s1, t1):
    """Rectángulo en ejes propios: s a lo largo de a, t a su derecha. Medidas en metros."""
    n = (-a[1], a[0])
    return shapely.polygons([(o[0] + (a[0] * s + n[0] * t) * METRO, o[1] + (a[1] * s + n[1] * t) * METRO) for s, t in ((s0, t0), (s1, t0), (s1, t1), (s0, t1))])

def catedral():
    """La Seu en OpenStreetMap es un solo bloque. Aquí se parte en nave, laterales, contrafuertes, arbotantes y torres,
    con la planta tomada de la foto aérea y alturas aproximadas."""
    o, a = (12 * CELDA + (540 + 455 / 3) * .02, 17 * CELDA + (350 + 400 / 3) * .02), (.844, .537)
    P = [((0, -8.5, 77, 29), 0, 30), ((0, 0, 77, 20.5), 0, 44), ((-1, 0, .8, 20.5), 0, 47), ((78, 2, 93, 18.5), 0, 28), ((1, -21, 10, -11.5), 0, 48)]
    P += [((-1.8, t, 2.6, t + 4.4), 0, 53) for t in (-2.6, 18.7)]
    for i in range(8):
        s = 4 + i * 9.4
        for t0, t1, f0, f1 in ((-19, -9, -9, 0), (29.5, 39, 20.5, 29.5)):
            if i or t0 > 0: P += [((s, t0, s + 1.7, t1), 0, 27), ((s - .15, t0 if t0 < 0 else t1 - 1.9, s + 1.85, t0 + 1.9 if t0 < 0 else t1), 0, 35)]
            P.append(((s + .4, f0, s + 1.3, f1), 34, 37.5))
    return [(caja_en(o, a, *c), h, b, 'cathedral', '', 'seu', '') for c, b, h in P]

# Alturas que faltan o no son de fiar en los datos, puestas a mano y aproximadas.
A_MANO = {'La Seu': 18, 'Castell de Bellver': 5, "Torre de l'Homenatge": 29, 'Sa Llotja': 19, "Palau de l'Almudaina": 13}
BELLVER = (203.2, 435.2)

def cargar():
    """Manchas (tipo, extra, orden), líneas y puntos, ya en unidades del mapa."""
    man, lin = [], []
    def mancha(t, g, extra=0): man.append((t, extra, g))
    for a, g in btib(26):
        mancha('uso', g, a['TIPO_1999'])
        # Un parque de pinos se dibuja como pinar.
        if a['TIPO_1999'] in ('PIN', 'BMI', 'ALZ', 'ULL', 'SAV'): mancha('bosque', g, a['TIPO_1999'])
    for a, g in btib(10): mancha('urbano', g)
    for a, g in btib(20): mancha('explanada', g)
    for a, g in btib(22):
        k = a['NOMBRE_OG']
        if 'manzana' in k: mancha('manzana', g)
        elif 'puente' in k: mancha('puente', g)
        elif 'muralla' in k: mancha('muralla', g)
    for a, g in btib(24):
        if 'parquejardin' in a['NOMBRE_OG']: mancha('parque', g)
    for r in filas('usos'):
        g, k = shapely.from_wkb(r['geometry']), r['class']
        if not g.geom_type.endswith('Polygon'): continue
        t = tags(r)
        T = {'park': 'parque', 'garden': 'parque', 'grass': 'hierba', 'golf_course': 'hierba', 'fairway': 'calle_golf', 'green': 'green', 'tee': 'green', 'bunker': 'arena', 'playground': 'juegos', 'pedestrian': 'plaza', 'plaza': 'plaza', 'schoolyard': 'plaza', 'cemetery': 'cementerio', 'track': 'pista', 'dog_park': 'hierba', 'recreation_ground': 'hierba', 'water_hazard': 'agua'}.get(k)
        if k == 'pitch':
            s = (t.get('sport') or '').split(';')[0]
            mancha('campo', g, {'tennis': 'tenis', 'padel': 'padel', 'padle': 'padel', 'paddle_tennis': 'padel', 'soccer': 'futbol', 'basketball': 'basquet'}.get(s, 'otro') + (':v' if t.get('surface') in ('grass', 'artificial_turf') else ''))
        elif T: mancha(T, g)
    for r in filas('tierra'):
        g, k = shapely.from_wkb(r['geometry']), r['class']
        if g.geom_type.endswith('Polygon'):
            T = {'beach': 'arena', 'sand': 'arena', 'bare_rock': 'roca', 'scree': 'roca', 'grass': 'hierba'}.get(k)
            if T: mancha(T, g)
    for r in filas('agua'):
        g, k = shapely.from_wkb(r['geometry']), r['class']
        if g.geom_type.endswith('Polygon') and r['subtype'] not in ('ocean', 'physical') and k != 'fairway': mancha('piscina' if k == 'swimming_pool' else 'agua', g)
        elif g.geom_type.endswith('LineString') and k in ('stream', 'river', 'canal', 'drain'): lin.append(('torrente', 0, g))
    cruces = []
    for r in filas('infra'):
        g, k = shapely.from_wkb(r['geometry']), r['class']; pol = g.geom_type.endswith('Polygon'); rec = g.geom_type.endswith('LineString')
        if pol and k in ('parking', 'parking_space'): mancha('aparcamiento', g)
        elif k in ('pier', 'breakwater', 'quay'): (mancha('muelle', g) if pol else lin.append(('muelle', 0, g)))
        elif k in ('apron', 'runway', 'taxiway', 'helipad') and pol: mancha('pista_avion', g, k)
        elif k in ('runway', 'taxiway') and rec: lin.append((k, 0, g))
        elif rec and k in ('wall', 'retaining_wall', 'city_wall'): lin.append(('muro', 0, g))
        elif rec and k == 'hedge': lin.append(('seto', 0, g))
        elif k == 'crossing' and g.geom_type == 'Point' and tags(r).get('crossing') != 'unmarked' and tags(r).get('crossing:markings') != 'no': cruces.append(g)
        elif k == 'fountain' : mancha('agua', g if pol else g.buffer(2e-5))
    ANCHO = {'motorway': 11, 'trunk': 10, 'primary': 10, 'secondary': 8.5, 'tertiary': 7.5, 'residential': 5.5, 'living_street': 5, 'unclassified': 5.5, 'service': 3.6, 'pedestrian': 4.5, 'footway': 1.8, 'path': 1.3, 'steps': 2.2, 'cycleway': 2, 'track': 2.8, 'bridleway': 1.5}
    for r in filas('calles'):
        g = shapely.from_wkb(r['geometry'])
        f = [v for x in (r['road_flags'] or []) for v in x['values']]
        if r['subtype'] == 'rail':
            if not {'is_tunnel'} & {v for v in f}: lin.append(('tren', 0, g))
            continue
        if r['subtype'] != 'road' or 'is_tunnel' in f or 'is_indoor' in f or r['class'] not in ANCHO: continue
        w = next((x['value'] for x in (r['width_rules'] or [])), None)
        lin.append((r['class'], round(min(25, w or ANCHO[r['class']] * (0.6 if 'is_link' in f else 1)) * 10), g))
    for a, g in btib(15): lin.append(('muro', 0, g))
    man = [(t, e, al_mapa(g)) for t, e, g in man]; lin = [(t, e, al_mapa(g)) for t, e, g in lin]
    # Entre manzanas vecinas todo es calle, aunque la base no lo diga.
    todas = shapely.union_all([g for t, _, g in man if t == 'manzana'])
    for g in shapely.get_parts(todas.buffer(.75).buffer(-.6)): man.append(('calzada', 0, g))
    # ----- edificios, con sus patios -----
    edi = []
    con = {p['building_id'] for p in filas('partes') if p['height']}
    for r in filas('edificios') + [dict(p, es=1) for p in filas('partes') if p['height']]:
        if r.get('is_underground') or (r['id'] in con): continue
        h = r['height'] or (r['num_floors'] or 0) * 3.1
        n = (r['names'] or {}).get('primary', '')
        c = r.get('class') or ''
        for g in shapely.get_parts(shapely.from_wkb(r['geometry'])):
            if g.geom_type != 'Polygon': continue
            m = al_mapa(g); p = m.centroid
            if n in A_MANO: h, c = A_MANO[n], 'cathedral'
            elif math.hypot(p.x - BELLVER[0], p.y - BELLVER[1]) < 2.6: h, c = (14 if m.area > 1 else 19), 'cathedral'
            edi.append((m, h, r.get('min_height') or 0, c, n, r['id'], r.get('sources')[0]['dataset']))
    return man, lin, [al_mapa(g) for g in cruces], edi + catedral()

ORDEN = ['uso', 'urbano', 'calzada', 'explanada', 'pista_avion', 'muelle', 'hierba', 'calle_golf', 'green', 'arena', 'roca', 'puente', 'manzana', 'plaza', 'cementerio', 'parque', 'bosque', 'agua', 'aparcamiento', 'juegos', 'pista', 'campo', 'piscina', 'muralla']

def entero(c, x0, y0):
    q = np.round((np.asarray(c)[:, :2] - (x0, y0)) * FINO).astype(int)
    q = q[np.r_[True, np.any(np.diff(q, axis=0) != 0, axis=1)]]
    return q
def cadena(c, x0, y0, cerrado):
    q = entero(c, x0, y0)
    if cerrado and len(q) > 1 and (q[0] == q[-1]).all(): q = q[:-1]
    if len(q) < (3 if cerrado else 2): return None
    return np.r_[q[:1], np.diff(q, axis=0)].ravel().tolist()
def anillos(p, x0, y0, tol=.006):
    p = p.simplify(tol); s = []
    if p.is_empty or p.geom_type != 'Polygon': return s
    for i, r in enumerate([p.exterior, *p.interiors]):
        c = cadena(r.coords, x0, y0, True)
        if c is None:
            if i == 0: return []
            continue
        s.append(c)
    return s

def arboles(rgb, prohibido):
    """Copas en la foto aérea: manchas verdes y oscuras. Devuelve fila, columna y radio en píxeles de 0,5 m."""
    a = nd.gaussian_filter(rgb.astype(float), (1.2, 1.2, 0)); r, g, b = a[..., 0], a[..., 1], a[..., 2]; s = r + g + b + 1
    v = (2 * g - r - b) / s
    m = (v > .018) & (g > r * .995) & (b < r * 1.07) & (s < 400) & ~prohibido  # el mar es verde azulado
    m = nd.binary_opening(m, iterations=2)
    d = nd.distance_transform_edt(np.pad(m, 1))[1:-1, 1:-1]
    # En una masa cerrada, cada copa es un bulto más claro.
    f = np.minimum(d, 9) + nd.gaussian_filter(s, 3) / 60
    top = (nd.maximum_filter(f, 9) == f) & (d > 2.4)
    y, x = np.nonzero(top); R = np.minimum(d[y, x] * 1.12, 9.5); o = np.argsort(-R); sale = []
    malla = collections.defaultdict(list)
    for k in o:
        i, j, q = y[k], x[k], R[k]; c = (i // 20, j // 20)
        if any((i - a) ** 2 + (j - b) ** 2 < (max(q, e) * .92 + 1) ** 2 for u in (-1, 0, 1) for w in (-1, 0, 1) for a, b, e in malla[c[0] + u, c[1] + w]): continue
        malla[c].append((i, j, q)); sale.append((i, j, q))
    return sale

def trazar(g, x0, y0):
    for l in shapely.get_parts(shapely.line_merge(g) if g.geom_type == 'MultiLineString' else g):
        if l.geom_type == 'LineString':
            c = cadena(l.simplify(.008).coords, x0, y0, False)
            if c: yield c

def celda(k):
    c, f = k; x0, y0 = c * CELDA, f * CELDA
    B = box(x0, y0, x0 + CELDA, y0 + CELDA); A = B.buffer(AIRE, join_style='mitre')
    rgb = np.array(Image.open(f'{D}orto/{c}-{f}.jpg').convert('RGB')); N = len(rgb); px = N / CELDA
    sale = dict(m=[], l=[], z=[], e=[], a=[])
    cs = [(ORDEN.index(MAN[i][0]), i) for i in TM.query(A, predicate='intersects')]
    nada = []
    for o, i in sorted(cs):
        t, e, g = MAN[i]; g = shapely.intersection(shapely.make_valid(g), A)
        for p in shapely.get_parts(g):
            if p.geom_type != 'Polygon' or p.area < .002: continue
            r = anillos(p, x0, y0)
            if r: sale['m'].append([t, e, *r])
            if t in ('campo', 'piscina', 'agua', 'green'): nada.append(p)
    por = collections.defaultdict(list)
    for i in TL.query(A, predicate='intersects'):
        t, e, g = LIN[i]; g = shapely.intersection(g, A)
        por[t, e] += [p for p in shapely.get_parts(g) if p.geom_type == 'LineString']
    for (t, e), g in sorted(por.items(), key=lambda x: x[0][1]):
        for r in trazar(shapely.multilinestrings(g), x0, y0): sale['l'].append([t, e, r])
    # Cada paso de cebra, cruzado con la calle más próxima.
    for i in TC.query(A, predicate='intersects'):
        p = CRU[i]; j = [q for q in TV.query(p.buffer(.25)) if VIA[q][2].distance(p) < .12]
        if not j: continue
        t, w, g = VIA[max(j, key=lambda q: VIA[q][1])]; s = g.project(p); a, b = g.interpolate(max(0, s - .1)), g.interpolate(s + .1)
        ang = math.atan2(b.y - a.y, b.x - a.x)
        sale['z'] += [round((p.x - x0) * FINO), round((p.y - y0) * FINO), round(ang * 100), w]
    # ----- edificios -----
    for i in TE.query(box(x0 - .1, y0 - 3, x0 + CELDA + 3, y0 + CELDA + .1), predicate='intersects'):
        g, h, base, cl, nom, _, _ = EDI[i]; q = PUNTO[i]; suyo = x0 <= q.x < x0 + CELDA and y0 <= q.y < y0 + CELDA
        r = anillos(g, x0, y0, .008)
        if not r: continue
        nada.append(g.buffer(.02))
        sale['e'].append([PIEZA[i] if suyo else -1, SUELO[i], round(base * 10), round(h * 10), COLOR.get(i, 0), CLASE[i], *r])
    sale['e'].sort(key=lambda e: e[3])  # el más alto se dibuja encima
    # ----- árboles -----
    im = Image.new('L', (N, N)); from PIL import ImageDraw; dib = ImageDraw.Draw(im)
    for p in nada: dib.polygon([((x - x0) * px, (y - y0) * px) for x, y in p.exterior.coords], fill=1)
    ar = arboles(rgb, np.array(im) > 0)
    if ar:
        P = np.array([(x0 + (j + .5) / px, y0 + (i + .5) / px) for i, j, _ in ar]); en = {}
        for a, b in zip(*TP.query(shapely.points(P), predicate='within')): en.setdefault(int(a), int(b))
        alt = ALT(P); lum = nd.gaussian_filter(rgb.astype(float), (2, 2, 0))
        for n, (i, j, q) in enumerate(ar):
            if n not in en: continue
            R_, G_, B_ = lum[i, j]; tono = int(np.clip((R_ - B_ + 6) / 34 * 7, 0, 7))
            sale['a'] += [round((j + .5) / px * FINO), round((i + .5) / px * FINO), round(q * 5), en[n], round(float(alt[n])), tono]
    b = gzip.compress(json.dumps(sale, separators=(',', ':')).encode(), 9, mtime=0)
    open(f'{RAIZ}public/mapa/celdas/{c}-{f}.bin', 'wb').write(b)
    return len(b), len(sale['e']), len(sale['a']) // 6, len(sale['m'])

def color(k):
    """Color del tejado: la mediana de la foto dentro de la planta, sin el borde."""
    c, f = k; x0, y0 = c * CELDA, f * CELDA; im = np.array(Image.open(f'{D}orto/{c}-{f}.jpg').convert('RGB')); px = len(im) / CELDA; sale = {}
    from PIL import ImageDraw
    for i in TE.query(box(x0, y0, x0 + CELDA, y0 + CELDA)):
        q = PUNTO[i]
        if not (x0 <= q.x < x0 + CELDA and y0 <= q.y < y0 + CELDA): continue
        g = EDI[i][0]; g = g.buffer(-.04) if g.area > .05 else g
        g = max(shapely.get_parts(g), key=lambda p: p.area) if not g.is_empty else EDI[i][0]
        a, b, u, v = [int(n) for n in ((g.bounds[0] - x0) * px, (g.bounds[1] - y0) * px, (g.bounds[2] - x0) * px + 1, (g.bounds[3] - y0) * px + 1)]
        a, b, u, v = max(0, a), max(0, b), min(len(im), u), min(len(im), v)
        if u - a < 1 or v - b < 1: continue
        m = Image.new('L', (u - a, v - b)); ImageDraw.Draw(m).polygon([((x - x0) * px - a, (y - y0) * px - b) for x, y in g.exterior.coords], fill=1)
        z = im[b:v, a:u][np.array(m) > 0]
        if len(z): r = np.median(z, axis=0).astype(int); sale[int(i)] = int(r[0]) << 16 | int(r[1]) << 8 | int(r[2])
    return sale

if __name__ == '__main__':
    pueblos = json.load(open(RAIZ + 'src/pueblos/pueblos.json'))['pueblos']; nid = {p['id']: i for i, p in enumerate(pueblos)}
    L = json.load(open(RAIZ + 'scripts/limites-ideib-2021.json'))['features']
    pz = [al_mapa(shape(f['geometry'])).buffer(0) for f in L]; orden = sorted(range(len(L)), key=lambda i: nid[L[i]['properties']['ID']]); pz = [pz[i] for i in orden]
    TP = STRtree(pz)
    MAN, LIN, CRU, EDI = cargar()
    VIAS = {'primary', 'secondary', 'tertiary', 'residential', 'living_street', 'unclassified', 'service', 'trunk'}
    VIA = [l for l in LIN if l[0] in VIAS]; TV = STRtree([v[2] for v in VIA])
    TM, TL, TC = STRtree([m[2] for m in MAN]), STRtree([l[2] for l in LIN]), STRtree(CRU)
    PUNTO = shapely.point_on_surface([e[0] for e in EDI]); en = dict(zip(*[x.tolist() for x in TP.query(PUNTO, predicate='within')]))
    ids = sorted(en); EDI = [EDI[i] for i in ids]; PUNTO = [PUNTO[i] for i in ids]; PIEZA = [en[i] for i in ids]
    # Dos fuentes dibujan a veces la misma casa: se queda la primera, que es la de OpenStreetMap.
    TE = STRtree([e[0] for e in EDI]); ALT = relieve(); alt = ALT([(p.x, p.y) for p in PUNTO])
    SUELO = [round(float(a)) if a == a else 0 for a in alt]
    seu = [i for i, e in enumerate(EDI) if e[5] == 'seu' or e[4] == 'La Seu']
    for i in seu: SUELO[i] = SUELO[seu[0]]
    # Sin altura conocida: la mediana de sus vecinos.
    con = [(i, e[1]) for i, e in enumerate(EDI) if e[1] and e[3] != 'cathedral']; from scipy.spatial import cKDTree
    kd = cKDTree([(PUNTO[i].x, PUNTO[i].y) for i, _ in con]); H = np.array([h for _, h in con]); falta = [i for i, e in enumerate(EDI) if not e[1]]
    _, v = kd.query([(PUNTO[i].x, PUNTO[i].y) for i in falta], k=5)
    for i, n in zip(falta, v):
        m = float(np.median(H[n])); a = EDI[i][0].area * 625
        EDI[i] = (EDI[i][0], min(m, 4) if a < 40 else m, *EDI[i][2:])
    CLASE = [2 if (e[3] in ('industrial', 'warehouse', 'hangar', 'retail', 'supermarket') or (e[0].area * 625 > 1800 and e[1] < 11)) else 3 if e[3] in ('cathedral', 'church', 'chapel', 'monastery') else 4 if e[0].area * 625 < 25 or e[3] in ('shed', 'greenhouse', 'roof', 'garage') else 1 for e in EDI]
    KS = sorted((int(a), int(b)) for a, b in (n[:-4].split('-') for n in os.listdir(D + 'orto')))
    if len(sys.argv) > 2: KS = [tuple(map(int, s.split('-'))) for s in sys.argv[2:]]
    print('edificios', len(EDI), 'sin altura', len(falta), 'pasos', len(CRU), flush=True)
    os.makedirs(RAIZ + 'public/mapa/celdas', exist_ok=True); COLOR = {}
    with Pool(4) as p:
        for d in p.imap_unordered(color, KS): COLOR.update(d)
    with Pool(4) as p: R = p.map(celda, KS, chunksize=4)
    R = np.array(R); print('celdas', len(R), 'MB', round(R[:, 0].sum() / 1e6, 2), 'mayor KB', R[:, 0].max() // 1024, 'árboles', R[:, 2].sum(), 'manchas', R[:, 3].sum())
