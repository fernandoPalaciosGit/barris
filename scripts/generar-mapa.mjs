// Convierte Mallorca en una maqueta: una pieza 3D por municipio, con su relieve.
//
// Límites y costa: IDEIB, a escala 1:5000; los trae scripts/traer-limites.mjs.
// Altitudes: Terrain Tiles en AWS (formato terrarium, https://registry.opendata.aws/terrain-tiles/).
//
// Salida:
//   src/pueblos/pueblos.json      nombre, centro, caja y altitud de cada pueblo
//   public/mapa/piezas.bin     mallas (gzip); el formato se explica en src/mapa/relieve.ts
//   public/mapa/relieve.webp   color del terreno con su sombreado
//   public/mapa/lindes.webp   distancia al linde, para la sombra de la junta
//   public/mapa/costa.webp     distancia a la costa, para teñir el mar
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import cdt2d from 'cdt2d'
import sharp from 'sharp'
import { ALTO, ANCHO, ESCALA as escala, LON0 as lon0, MER0 as mer0, mercator } from './marco.mjs'

const PASO = 2.6 // separación de la malla, en unidades de mapa (1 unidad ≈ 100 m)
const ZOOM = 13
const TESELA = 256
const raiz = new URL('..', import.meta.url)
const ruta = (r) => new URL(r, raiz)

// ---------- límites ----------
const { features } = JSON.parse(readFileSync(ruta('scripts/limites-ideib-2021.json')))
const crudos = features.map(({ properties, geometry }) => ({
  id: properties.ID,
  zonas: properties.ZONAS,
  // Encabeza rótulos: va con mayúscula.
  nombre: properties.NOM[0].toUpperCase() + properties.NOM.slice(1),
  poligonos: geometry.coordinates.map((anillos) =>
    anillos.map((anillo) => anillo.map(mercator)),
  ),
}))
const caja = (puntos) => {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of puntos) {
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  }
  return [x0, y0, x1, y1]
}
const redondo = (n) => Math.round(n * 10) / 10
const centesima = (n) => Math.round(n * 100) / 100
const aMapa = ([x, y]) => [centesima((x - lon0) * escala), centesima((y - mer0) * escala)]

// ---------- altitudes ----------
const pixeles = 2 ** ZOOM * TESELA
const aPixel = (x, y) => [((x / escala + lon0 + 180) / 360) * pixeles, ((y / escala + mer0 + 180) / 360) * pixeles]
const MARGEN = 60 // unidades de mar alrededor de la isla
const [px0, py0] = aPixel(-MARGEN, -MARGEN).map((p) => Math.floor(p / TESELA))
const [px1, py1] = aPixel(ANCHO + MARGEN, ALTO + MARGEN).map((p) => Math.floor(p / TESELA))
const demAncho = (px1 - px0 + 1) * TESELA
const demAlto = (py1 - py0 + 1) * TESELA
const dem = new Float32Array(demAncho * demAlto)
const cache = ruta('node_modules/.cache/terreno/')
mkdirSync(cache, { recursive: true })
const teselas = []
for (let tx = px0; tx <= px1; tx++) for (let ty = py0; ty <= py1; ty++) teselas.push([tx, ty])
const traer = async ([tx, ty]) => {
  const archivo = new URL(`${ZOOM}_${tx}_${ty}.png`, cache)
  if (!existsSync(archivo)) {
    const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${tx}/${ty}.png`)
    if (!r.ok) throw new Error(`Tesela ${tx}/${ty}: ${r.status}`)
    writeFileSync(archivo, Buffer.from(await r.arrayBuffer()))
  }
  const { data, info } = await sharp(readFileSync(archivo)).raw().toBuffer({ resolveWithObject: true })
  for (let i = 0; i < TESELA * TESELA; i++) {
    const o = i * info.channels
    const fila = (ty - py0) * TESELA + Math.floor(i / TESELA)
    dem[fila * demAncho + (tx - px0) * TESELA + (i % TESELA)] = data[o] * 256 + data[o + 1] + data[o + 2] / 256 - 32768
  }
}
// De ocho en ocho, para no abrir cientos de conexiones a la vez.
await Promise.all(Array.from({ length: 8 }, async () => {
  while (teselas.length) await traer(teselas.pop())
}))
/** Altitud en metros en un punto del mapa. */
const altitud = (x, y) => {
  const [ax, ay] = aPixel(x, y)
  const px = Math.min(demAncho - 2, Math.max(0, ax - px0 * TESELA - 0.5))
  const py = Math.min(demAlto - 2, Math.max(0, ay - py0 * TESELA - 0.5))
  const i = Math.floor(px)
  const j = Math.floor(py)
  const [fx, fy] = [px - i, py - j]
  const v = (a, b) => dem[(j + b) * demAncho + i + a]
  return Math.max(0, (v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) + (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy)
}

// ---------- piezas ----------
const medir = (anillo) => {
  let [area, cx, cy] = [0, 0, 0]
  for (let i = 0; i < anillo.length; i++) {
    const [ax, ay] = anillo[i]
    const [bx, by] = anillo[(i + 1) % anillo.length]
    const cruz = ax * by - bx * ay
    area += cruz / 2
    cx += (ax + bx) * cruz
    cy += (ay + by) * cruz
  }
  return { area: Math.abs(area), centro: [redondo(cx / (6 * area)), redondo(cy / (6 * area))] }
}
/** Parte los lados largos igual en los dos pueblos que los comparten. */
const densificar = (anillo) => {
  const salida = []
  for (let i = 0; i < anillo.length; i++) {
    const a = anillo[i]
    const b = anillo[(i + 1) % anillo.length]
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / PASO))
    for (let k = 0; k < n; k++) salida.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  return salida
}
const dentro = ([x, y], anillos) => {
  let si = false
  for (const anillo of anillos) {
    for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      const [ax, ay] = anillo[i]
      const [bx, by] = anillo[j]
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) si = !si
    }
  }
  return si
}

const pueblos = crudos
  .map(({ id, nombre, zonas, poligonos }) => {
    const partes = poligonos.map((anillos) => anillos.map((anillo) => densificar(anillo.slice(0, -1).map(aMapa).filter(([x, y], i, t) => { const [a, b] = t.at(i - 1); return x !== a || y !== b }))))
    // El polígono mayor: así el nombre de Palma cae en Palma y no en Cabrera.
    const mayor = partes.map(([exterior]) => exterior).sort((a, b) => medir(b).area - medir(a).area)[0]
    const puntos = []
    const triangulos = []
    const bordes = []
    for (const anillos of partes) {
      const base = puntos.length
      const locales = anillos.flat()
      const lados = []
      let inicio = 0
      for (const anillo of anillos) {
        anillo.forEach((_, i) => lados.push([inicio + i, inicio + ((i + 1) % anillo.length)]))
        inicio += anillo.length
      }
      const celdas = new Set(locales.map(([x, y]) => `${Math.floor(x / PASO)},${Math.floor(y / PASO)}`))
      const [x0, y0, x1, y1] = caja(locales)
      const altoFila = (PASO * Math.sqrt(3)) / 2
      for (let f = Math.ceil(y0 / altoFila); f * altoFila < y1; f++) {
        for (let c = Math.ceil(x0 / PASO); c * PASO < x1; c++) {
          const p = [c * PASO + (f % 2 ? PASO / 2 : 0), f * altoFila]
          if (celdas.has(`${Math.floor(p[0] / PASO)},${Math.floor(p[1] / PASO)}`)) continue
          if (dentro(p, anillos)) locales.push(p)
        }
      }
      for (const [a, b, c] of cdt2d(locales, lados, { exterior: false })) {
        const [p, q, r] = [locales[a], locales[b], locales[c]]
        const giro = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
        // Todas las caras miran hacia arriba.
        triangulos.push(base + a, base + (giro > 0 ? c : b), base + (giro > 0 ? b : c))
      }
      for (const [a, b] of lados) bordes.push(base + a, base + b)
      puntos.push(...locales)
    }
    const { area, centro } = medir(mayor)
    return { id, nombre, zonas, centro, area, caja: caja(mayor).map((n, i) => (i < 2 ? Math.floor(n * 10) : Math.ceil(n * 10)) / 10), altura: Math.round(altitud(...centro)), mayor, puntos, triangulos, bordes }
  })
  .sort((a, b) => a.nombre.localeCompare(b.nombre, 'ca'))

// Por pieza: nº de puntos, de índices de cara y de borde; después x, z (+5, ×60) y altitud (m, ×10), y los índices.
const trozos = [Uint32Array.of(pueblos.length)]
for (const p of pueblos) {
  const v = new Uint16Array(p.puntos.length * 3)
  p.puntos.forEach(([x, y], i) => v.set([Math.round((x + 5) * 60), Math.round((y + 5) * 60), Math.round(altitud(x, y) * 10)], i * 3))
  trozos.push(Uint32Array.of(p.puntos.length, p.triangulos.length, p.bordes.length), v, Uint16Array.from(p.triangulos), Uint16Array.from(p.bordes))
}
mkdirSync(ruta('public/mapa/'), { recursive: true })
const bin = gzipSync(Buffer.concat(trozos.map((t) => Buffer.from(t.buffer))), { level: 9 })
writeFileSync(ruta('public/mapa/piezas.bin'), bin)

/** Silueta del término en un cuadro de 40×40, con solo los puntos que se notan. */
const silueta = (anillo, [x0, y0, x1, y1]) => {
  const k = 40 / Math.max(x1 - x0, y1 - y0)
  const [mx, my] = [(40 - (x1 - x0) * k) / 2, (40 - (y1 - y0) * k) / 2]
  const puntos = anillo.map(([x, y]) => [(x - x0) * k + mx, (y - y0) * k + my])
  const podar = (a, b) => {
    const [p, q] = [puntos[a], puntos[b % puntos.length]]
    const largo = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    let [lejos, cual] = [0.45, -1]
    for (let i = a + 1; i < b; i++) {
      const [x, y] = puntos[i]
      const d = largo === 1 ? Math.hypot(x - p[0], y - p[1]) : Math.abs((q[0] - p[0]) * (p[1] - y) - (p[0] - x) * (q[1] - p[1])) / largo
      if (d > lejos) [lejos, cual] = [d, i]
    }
    return cual < 0 ? [p] : [...podar(a, cual), ...podar(cual, b)]
  }
  const mitad = Math.floor(puntos.length / 2)
  return `M${[...podar(0, mitad), ...podar(mitad, puntos.length)].map((p) => p.map(redondo).join(' ')).join('L')}Z`
}
const ficha = ({ id, nombre, zonas, centro, area, caja, altura, mayor }) => ({
  id,
  nombre,
  zonas,
  centro,
  caja,
  area: Math.round(area),
  altura,
  silueta: silueta(mayor, caja),
})
writeFileSync(ruta('src/pueblos/pueblos.json'), JSON.stringify({ ancho: ANCHO, alto: ALTO, pueblos: pueblos.map(ficha) }))

// ---------- color del terreno ----------
const LADO = 3072
const ladoAlto = Math.round((LADO * ALTO) / ANCHO)
// El tono dice la altura: arena, verdes en las laderas, ocre más arriba y piedra clara en las cimas.
const RAMPA = [
  [0, [238, 226, 182]],
  [30, [222, 220, 152]],
  [80, [188, 206, 122]],
  [160, [150, 186, 98]],
  [300, [112, 160, 84]],
  [450, [134, 162, 88]],
  [620, [196, 180, 116]],
  [820, [226, 208, 164]],
  [1050, [246, 238, 218]],
  [1440, [255, 254, 250]],
]
const SOMBRA = [48, 86, 92] // azulada: una sombra negra se confunde con altura
const mezcla = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const colorDe = (m) => {
  const i = Math.max(1, RAMPA.findIndex(([h]) => h >= m))
  const [h0, c0] = RAMPA[i - 1]
  const [h1, c1] = RAMPA[i]
  return mezcla(c0, c1, Math.min(1, (m - h0) / (h1 - h0)))
}
// La luz principal llega del noroeste, la convención de los mapas de relieve; las otras dos abren las sombras.
const LUCES = [[315, 42, 0.62], [270, 50, 0.23], [10, 50, 0.15]].map(([rumbo, alza, peso]) => {
  const [a, e] = [rumbo, alza].map((g) => (g * Math.PI) / 180)
  return { x: Math.sin(a) / Math.tan(e), y: -Math.cos(a) / Math.tan(e), peso }
})
const lienzo = Buffer.alloc(LADO * ladoAlto * 3)
const u = ANCHO / LADO
for (let j = 0; j < ladoAlto; j++) {
  for (let i = 0; i < LADO; i++) {
    const x = (i + 0.5) * u
    const y = (j + 0.5) * u
    let dx = (altitud(x + u, y) - altitud(x - u, y)) / (50 * u)
    let dy = (altitud(x, y + u) - altitud(x, y - u)) / (50 * u)
    // Realza más las lomas del llano que los barrancos de la sierra.
    const realce = 1.11 * Math.max(Math.hypot(dx, dy), 1e-4) ** -0.25
    dx *= realce
    dy *= realce
    const luz = LUCES.reduce((s, l) => s + l.peso * (1 - dx * l.x - dy * l.y), 0) / Math.sqrt(1 + dx * dx + dy * dy)
    const oscuro = Math.min(1, Math.max(0, 1 - luz)) * 0.78
    const claro = Math.min(0.5, Math.max(0, luz - 1)) * 0.75
    const tono = mezcla(mezcla(colorDe(altitud(x, y)), SOMBRA, oscuro), [255, 255, 255], claro)
    for (let c = 0; c < 3; c++) lienzo[(j * LADO + i) * 3 + c] = tono[c]
  }
}
await sharp(lienzo, { raw: { width: LADO, height: ladoAlto, channels: 3 } }).sharpen({ sigma: 0.9 }).webp({ quality: 88 }).toFile(ruta('public/mapa/relieve.webp').pathname)

// ---------- lindes ----------
// Distancia al linde más cercano entre dos municipios: 255 en el linde y 0 a ALCANCE_LINDE unidades.
// materiales.ts saca de aquí la sombra de la junta con el mismo grosor en pantalla a cualquier distancia.
const LINDES = 1536
const lindesAlto = Math.round((LINDES * ALTO) / ANCHO)
const ALCANCE_LINDE = 16
const lados = new Map()
for (const { poligonos } of crudos) {
  for (const anillo of poligonos.flat()) {
    for (let i = 1; i < anillo.length; i++) {
      const [a, b] = [anillo[i - 1], anillo[i]]
      const clave = [a.join(), b.join()].sort().join('|')
      lados.set(clave, { a: aMapa(a), b: aMapa(b), veces: (lados.get(clave)?.veces ?? 0) + 1 })
    }
  }
}
const distancias = new Float32Array(LINDES * lindesAlto).fill(ALCANCE_LINDE)
const px = LINDES / ANCHO
for (const { a, b, veces } of lados.values()) {
  if (veces < 2) continue
  const [vx, vy] = [b[0] - a[0], b[1] - a[1]]
  const largo2 = vx * vx + vy * vy || 1
  const [i0, i1] = [Math.min(a[0], b[0]) - ALCANCE_LINDE, Math.max(a[0], b[0]) + ALCANCE_LINDE].map((n) => Math.min(LINDES, Math.max(0, Math.floor(n * px))))
  const [j0, j1] = [Math.min(a[1], b[1]) - ALCANCE_LINDE, Math.max(a[1], b[1]) + ALCANCE_LINDE].map((n) => Math.min(lindesAlto, Math.max(0, Math.floor(n * px))))
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const [x, y] = [(i + 0.5) / px - a[0], (j + 0.5) / px - a[1]]
      const t = Math.min(1, Math.max(0, (x * vx + y * vy) / largo2))
      const k = j * LINDES + i
      distancias[k] = Math.min(distancias[k], Math.hypot(x - vx * t, y - vy * t))
    }
  }
}
await sharp(Buffer.from(distancias.map((d) => 255 * (1 - d / ALCANCE_LINDE))), { raw: { width: LINDES, height: lindesAlto, channels: 1 } })
  .webp({ lossless: true })
  .toFile(ruta('public/mapa/lindes.webp').pathname)

// ---------- costa ----------
const COSTA = 1024
const MAR = 300 // unidades de mar alrededor
const lado = ANCHO + MAR * 2
const mascara = Buffer.alloc(COSTA * COSTA)
const anillosMar = crudos.flatMap((p) => p.poligonos.map((anillos) => anillos.map((a) => a.map(aMapa))))
const cajasMar = anillosMar.map((a) => caja(a.flat()))
for (let j = 0; j < COSTA; j++) {
  for (let i = 0; i < COSTA; i++) {
    const p = [((i + 0.5) / COSTA) * lado - MAR, ((j + 0.5) / COSTA) * lado - MAR]
    const enTierra = anillosMar.some((a, k) => p[0] > cajasMar[k][0] && p[0] < cajasMar[k][2] && p[1] > cajasMar[k][1] && p[1] < cajasMar[k][3] && dentro(p, a))
    mascara[j * COSTA + i] = enTierra ? 255 : 0
  }
}
// Distancia a la costa: 255 en la orilla y 0 a ALCANCE unidades mar adentro.
const ALCANCE = 260
const orilla = []
for (let j = 1; j < COSTA - 1; j++) {
  for (let i = 1; i < COSTA - 1; i++) {
    const k = j * COSTA + i
    if (mascara[k] && !(mascara[k - 1] && mascara[k + 1] && mascara[k - COSTA] && mascara[k + COSTA])) orilla.push([i, j])
  }
}
const mar = Buffer.alloc(COSTA * COSTA)
for (let k = 0; k < mar.length; k++) {
  const [i, j] = [k % COSTA, Math.floor(k / COSTA)]
  let cerca = mascara[k] ? 0 : Infinity
  if (cerca) for (const [a, b] of orilla) cerca = Math.min(cerca, (a - i) ** 2 + (b - j) ** 2)
  mar[k] = Math.max(0, 255 - (Math.sqrt(cerca) * (lado / COSTA) * 255) / ALCANCE)
}
await sharp(mar, { raw: { width: COSTA, height: COSTA, channels: 1 } }).blur(1.6).webp({ lossless: true }).toFile(ruta('public/mapa/costa.webp').pathname)

const total = pueblos.reduce((s, p) => s + p.triangulos.length / 3, 0)
console.log(`${pueblos.length} piezas, ${total} triángulos, ${(bin.length / 1024).toFixed(0)} KB, mapa ${ANCHO}×${ALTO}`)
