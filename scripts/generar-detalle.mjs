// Dibuja el detalle que aparece al acercarse: una imagen por municipio, encajada en su `caja` de pueblos.json.
// Quedan en node_modules/.cache/detalle/dibujo/; después, generar-teselas.mjs las corta para la web.
//
//   node scripts/generar-detalle.mjs [id…]     sin ids, todos los municipios
//
// Cultivos, bosques, caminos, torrentes y edificios: BTIB 2021 a escala 1:5000. Sombras: modelo LIDAR.
// Todo del Institut Cartogràfic i Geogràfic de les Illes Balears, servido por IDEIB.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { ESCALA as escala, LON0 as lon0, MER0 as mer0, mercator } from './marco.mjs'

const raiz = new URL('..', import.meta.url)
const ruta = (r) => new URL(r, raiz)
const SERVICIO = 'https://ideib.caib.es/geoserveis/rest/services/'
const BTIB = `${SERVICIO}public/2021BTIB5000/MapServer/`
const LADO = 7000 // tope de píxeles por lado
const DETALLE = 1.25 // metros por píxel, si cabe

const pedidos = process.argv.slice(2)
const { pueblos } = JSON.parse(readFileSync(ruta('src/pueblos/pueblos.json')))

// ---------- del mapa a la Tierra: lo inverso de aMapa en generar-mapa.mjs ----------
const RADIO = 6378137 * (Math.PI / 180)
/** Metros reales que mide una unidad del mapa a esta latitud. */
const METROS = (RADIO * Math.cos((39.6 * Math.PI) / 180)) / escala

const cache = ruta('node_modules/.cache/detalle/')
mkdirSync(cache, { recursive: true })
/** Las respuestas se guardan: repetir el dibujo no vuelve a molestar al servicio. */
const pedir = async (nombre, url, datos) => {
  const archivo = new URL(nombre, cache)
  if (existsSync(archivo)) return readFileSync(archivo)
  for (let intento = 1; ; intento++) {
    try {
      const r = await fetch(`${url}?${new URLSearchParams(datos)}`, { signal: AbortSignal.timeout(120_000) })
      const cuerpo = Buffer.from(await r.arrayBuffer())
      // ArcGIS responde 200 también a los errores.
      if (!r.ok || cuerpo.subarray(0, 9).toString() === '{"error":') throw new Error(`${nombre}: ${r.status} ${cuerpo.subarray(0, 200)}`)
      writeFileSync(archivo, cuerpo)
      return cuerpo
    } catch (error) {
      if (intento === 3) throw error
    }
  }
}

// ---------- estilo ----------
// Fondo de cada uso del suelo y, si se planta en hileras o a manchas, su trama: color, separación y tamaño en metros.
const USOS = {
  HSE: ['#dbd994'],
  HRE: ['#b9cf7c'],
  HOR: ['#b4cc82', ['hilera', '#8fb064', 34, 9]],
  ERI: ['#cfd297'],
  PAS: ['#c8d391'],
  GGA: ['#a9b87c', ['mata', '#8a9f63', 46, 10]],
  ROQ: ['#c9c5b4'],
  ARE: ['#f0e3bb'],
  TLF: ['#cdc79a'],
  ARU: ['#d5d6b0'],
  AME: ['#d6d191', ['arbol', '#a9b06a', 44, 12]],
  GRS: ['#cdca88', ['arbol', '#6f8a4c', 56, 16]],
  AFR: ['#cbcf87', ['arbol', '#7f9c58', 40, 11]],
  CIT: ['#bccb7b', ['arbol', '#5e8c46', 34, 11]],
  OLI: ['#c3cb8f', ['arbol', '#7d9071', 44, 14]],
  VIN: ['#d0c481', ['hilera', '#8d9a52', 26, 8]],
  ULL: ['#93a76b', ['mata', '#748b55', 40, 12]],
  SAV: ['#93a76b', ['mata', '#6c8550', 40, 12]],
  PIN: ['#7fa25d', ['mata', '#658a49', 36, 13]],
  BMI: ['#769a5a', ['mata', '#5d8247', 36, 13]],
  ALZ: ['#668b50', ['mata', '#4f743e', 36, 14]],
  BRI: ['#7dae66', ['mata', '#5f9150', 30, 11]],
}
const SUELO = '#cfd297'

const tramas = (m) =>
  Object.entries(USOS)
    .filter(([, [, trama]]) => trama)
    .map(([uso, [fondo, [tipo, tinta, separa, mide]]]) => {
      const [s, r] = [separa * m, (mide * m) / 2]
      const punto = (x, y, k = 1) => `<circle cx="${x * s}" cy="${y * s}" r="${r * k}" fill="${tinta}"/>`
      const dibujo = {
        arbol: punto(0.25, 0.25) + punto(0.75, 0.75),
        mata: punto(0.2, 0.3) + punto(0.65, 0.15, 0.7) + punto(0.8, 0.7, 1.1) + punto(0.35, 0.8, 0.8),
        hilera: `<rect y="${s / 2 - r / 2}" width="${s}" height="${r}" fill="${tinta}"/>`,
      }[tipo]
      const giro = tipo === 'hilera' ? 28 : 12
      return `<pattern id="${uso}" width="${s}" height="${s}" patternUnits="userSpaceOnUse" patternTransform="rotate(${giro})"><rect width="${s}" height="${s}" fill="${fondo}"/>${dibujo}</pattern>`
    })
    .join('')

// Clases de vía de la BTIB: autopista o autovía, carretera, calle y camino. El resto no lleva clase y no se dibuja.
const VIAS = [
  { es: ({ CLASE }) => CLASE === '3001', tinta: '#fbf6e2', ancho: 3.5, opaco: 0.7 },
  { es: ({ CLASE }) => CLASE === '2000', tinta: '#fffdf3', ancho: 7, opaco: 0.95 },
  { es: ({ CLASE }) => CLASE === '1003', tinta: '#fffdf3', ancho: 10, borde: 13 },
  { es: ({ CLASE }) => CLASE === '1001', tinta: '#ffe9ad', ancho: 13, borde: 17 },
]

const dibujar = async ({ id, caja }, W, H, m) => {
  const [x0, z0, x1, z1] = caja
  const lon = (x) => x / escala + lon0
  const lat = (z) => (Math.atan(Math.exp((-(z / escala + mer0) * Math.PI) / 180)) * 360) / Math.PI - 90
  const marco = [lon(x0), lat(z1), lon(x1), lat(z0)].join(',')
  const capa = async (n, campos) => {
    const cuerpo = await pedir(`${id}-${n}-${caja.join('_')}.json`, `${BTIB}${n}/query`, {
      f: 'json', where: '1=1', geometry: marco, geometryType: 'esriGeometryEnvelope', inSR: 4326, outSR: 4326,
      maxAllowableOffset: 0.000004, geometryPrecision: 6, outFields: campos,
    })
    const { features, exceededTransferLimit } = JSON.parse(cuerpo)
    if (exceededTransferLimit) throw new Error(`${id}: la capa ${n} llega cortada`)
    return features.filter((f) => f.geometry)
  }
  const [usos, urbano, vias, tren, torrentes, agua, casas, obras, servicios] = await Promise.all([
    capa(26, 'TIPO_1999'), capa(10, 'TIPO_1999'), capa(11, 'CLASE'), capa(13, 'ESTADOFIS'),
    capa(18, 'CATE_0012B'), capa(21, 'NOMBRE_OG'), capa(19, 'OBJECTID'), capa(22, 'NOMBRE_OG'), capa(24, 'NOMBRE_OG'),
  ])
  const punto = ([a, b]) => `${(((a - lon0) * escala - x0) / (x1 - x0) * W).toFixed(1)} ${(((mercator([a, b])[1] - mer0) * escala - z0) / (z1 - z0) * H).toFixed(1)}`
  const trazo = (features) =>
    features.map(({ geometry: { rings, paths } }) => (rings ?? paths).map((t) => `M${t.map(punto).join('L')}${rings ? 'Z' : ''}`).join('')).join('')
  const mancha = (features, tinta, mas = '') => `<path d="${trazo(features)}" fill="${tinta}" fill-rule="evenodd" ${mas}/>`
  const linea = (features, tinta, metros, mas = '') =>
    `<path d="${trazo(features)}" fill="none" stroke="${tinta}" stroke-width="${Math.max(0.9, metros * m).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" ${mas}/>`

  const de = (lista, cual) => lista.filter((f) => cual.test(f.attributes.NOMBRE_OG))
  const porUso = Object.groupBy(usos, (f) => f.attributes.TIPO_1999)
  const clases = VIAS.map((v) => ({ ...v, tramos: vias.filter((f) => v.es(f.attributes)) }))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>${tramas(m)}</defs>
    <rect width="${W}" height="${H}" fill="${SUELO}"/>
    ${Object.entries(porUso).map(([uso, f]) => mancha(f, USOS[uso]?.[1] ? `url(#${uso})` : (USOS[uso]?.[0] ?? SUELO))).join('')}
    ${mancha(urbano, '#f3e9d0')}
    ${linea(torrentes, '#5aa9ad', 9, 'opacity="0.85"')}
    ${mancha(agua.filter((f) => !/piscina|mar_s/.test(f.attributes.NOMBRE_OG)), '#5fb0b3')}
    ${clases.filter((c) => c.borde).map((c) => linea(c.tramos, '#a58a5c', c.borde)).join('')}
    ${clases.map((c) => linea(c.tramos, c.tinta, c.ancho, c.opaco ? `opacity="${c.opaco}"` : '')).join('')}
    ${mancha(de(obras, /manzana/), '#e7d7b2')}
    ${mancha(de(servicios, /parquejardin/), '#a3c07a')}
    ${mancha(de(servicios, /deportiva|educativa/), '#d9d3a0')}
    ${mancha(de(obras, /pistadeportiva/), '#8fb98a', 'stroke="#fffdf3" stroke-width="1"')}
    ${mancha(de(obras, /muralla/), '#8c6b48')}
    ${mancha(de(obras, /puente/), '#fffdf3')}
    ${linea(tren, '#6d5a43', 7, `stroke-dasharray="${40 * m} ${26 * m}"`)}
    ${mancha(casas, '#cb8f69', `stroke="#a86a45" stroke-width="${0.7 * m}"`)}
  </svg>`
  return sharp(Buffer.from(svg), { unlimited: true }).removeAlpha().raw().toBuffer()
}

const enMercator = ([x0, z0, x1, z1]) =>
  [x0 / escala + lon0, -(z1 / escala + mer0), x1 / escala + lon0, -(z0 / escala + mer0)].map((g) => g * RADIO).join(',')
const imagen = (caja, W, H) => ({ bbox: enMercator(caja), bboxSR: 3857, imageSR: 3857, size: `${W},${H}`, f: 'image' })

const hacer = async (pueblo) => {
  const [x0, z0, x1, z1] = pueblo.caja
  const m = 1 / Math.max(DETALLE, (Math.max(x1 - x0, z1 - z0) * METROS) / LADO) // píxeles por metro
  const [W, H] = [x1 - x0, z1 - z0].map((n) => Math.round(n * METROS * m))
  const g = Math.min(1, 2000 / Math.max(W, H))
  const medidas = `${Math.round(W * g)}x${Math.round(H * g)}`
  const [color, luz] = await Promise.all([
    dibujar(pueblo, W, H, m),
    pedir(`${pueblo.id}-luz-${pueblo.caja.join('_')}-${medidas}.png`, `${SERVICIO}public/GOIB_Altimetria_IB/MapServer/export`, { ...imagen(pueblo.caja, Math.round(W * g), Math.round(H * g)), layers: 'show:15', format: 'png24' })
      .then((b) => sharp(b).removeAlpha().greyscale().resize(W, H, { fit: 'fill' }).raw().toBuffer()),
  ])
  if (color.length !== W * H * 3 || luz.length !== W * H) throw new Error(`${pueblo.nombre}: medidas inesperadas`)
  // El llano da un gris de 160: ahí el color queda como está.
  for (let i = 0; i < luz.length; i++) {
    const brillo = Math.min(1.18, 1 + (luz[i] / 160 - 1) * 0.62)
    for (let c = 0; c < 3; c++) color[i * 3 + c] = Math.min(255, color[i * 3 + c] * brillo)
  }
  const { size } = await sharp(color, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 95 }).toFile(new URL(`dibujo/${pueblo.id}.webp`, cache).pathname)
  console.log(`${pueblo.nombre}: ${medidas}, ${(1 / m).toFixed(1)} m por píxel, ${Math.round(size / 1024)} KB`)
}

mkdirSync(new URL('dibujo/', cache), { recursive: true })
const cola = pueblos.toReversed().filter((p) => !pedidos.length || pedidos.includes(p.id))
// De dos en dos: cada pueblo ya hace ocho peticiones.
await Promise.all([0, 1, 2].map(async () => {
  while (cola.length) await hacer(cola.shift())
}))
