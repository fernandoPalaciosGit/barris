// Corta en teselas los dibujos de generar-detalle.mjs, para que el mapa solo cargue lo que se ve.
//
//   node scripts/generar-teselas.mjs
//
// - public/mapa/hoja.webp: la isla entera, siempre puesta debajo.
// - public/mapa/teselas/{media,fina}/<columna>-<fila>.webp: dos niveles, el segundo al doble de tamaño.
// - src/mapa/teselas.json: cuáles hay; las que son solo mar no se guardan.
//
// Cada tesela mide 512×768: arriba el dibujo, y debajo el mismo a 256, 128 y 64 píxeles, ya reducido para verlo de
// lejos sin que centellee. Lleva un margen repetido de las vecinas para que no se note la junta.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import sharp from 'sharp'
import { ALTO, ANCHO } from './marco.mjs'

const ruta = (r) => new URL(`../${r}`, import.meta.url)
const { pueblos } = JSON.parse(readFileSync(ruta('src/pueblos/pueblos.json')))
// Teselas.ts usa estos mismos números.
const LADO = 512 // píxeles de una tesela con su margen
const MARGEN = 8
const FINA = 24 // unidades del mapa que mide una tesela fina; la media, el doble
const UTIL = LADO - MARGEN * 2
const HOJA = 2048 // píxeles de ancho de la hoja

// ---------- triángulos de cada municipio: el formato está en src/mapa/piezas.ts ----------
const leerPiezas = () => {
  const datos = gunzipSync(readFileSync(ruta('public/mapa/piezas.bin')))
  let cursor = 4
  const enteros = (n) => Array.from({ length: n }, () => datos.readUInt16LE((cursor += 2) - 2))
  return pueblos.map(() => {
    const [puntos, caras, lados] = [0, 4, 8].map((d) => datos.readUInt32LE(cursor + d))
    cursor += 12
    const p = enteros(puntos * 3)
    const c = enteros(caras)
    enteros(lados)
    const sitio = (i) => [p[i * 3] / 60 - 5, p[i * 3 + 1] / 60 - 5]
    return Array.from({ length: caras / 3 }, (_, i) => [sitio(c[i * 3]), sitio(c[i * 3 + 1]), sitio(c[i * 3 + 2])])
  })
}
const triangulos = leerPiezas()

// ---------- la isla entera en un solo lienzo ----------
const POR_UNIDAD = UTIL / FINA
const [W, H] = [Math.ceil(ANCHO * POR_UNIDAD), Math.ceil(ALTO * POR_UNIDAD)]
const isla = Buffer.alloc(W * H * 3, Buffer.from([207, 210, 151]))

const encaje = ({ id, caja }, porUnidad) => {
  const [x0, y0, x1, y1] = caja.map((n) => Math.round(n * porUnidad))
  return { x0, y0, ancho: x1 - x0, alto: y1 - y0, imagen: sharp(ruta(`node_modules/.cache/detalle/dibujo/${id}.webp`).pathname) }
}
const pintar = async (pueblo, i, soloSuyo) => {
  const { x0, y0, ancho, alto, imagen } = encaje(pueblo, POR_UNIDAD)
  const dibujo = await imagen.resize(ancho, alto, { fit: 'fill' }).removeAlpha().raw().toBuffer()
  let suyo
  if (soloSuyo) {
    const punto = ([x, z]) => `${(x * POR_UNIDAD - x0).toFixed(1)} ${(z * POR_UNIDAD - y0).toFixed(1)}`
    const forma = triangulos[i].map((t) => `M${t.map(punto).join('L')}Z`).join('')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}"><rect width="100%" height="100%"/><path d="${forma}" fill="#fff" stroke="#fff" stroke-width="2"/></svg>`
    suyo = await sharp(Buffer.from(svg), { unlimited: true }).extractChannel(0).raw().toBuffer()
  }
  for (let y = Math.max(0, -y0); y < alto && y0 + y < H; y++) {
    const [a, b] = [Math.max(0, -x0), Math.min(ancho, W - x0)]
    const [de, en] = [y * ancho, (y0 + y) * W + x0]
    if (!suyo) dibujo.copy(isla, (en + a) * 3, (de + a) * 3, (de + b) * 3)
    else for (let x = a; x < b; x++) if (suyo[de + x] > 127) dibujo.copy(isla, (en + x) * 3, (de + x) * 3, (de + x + 1) * 3)
  }
}
// Primero las cajas enteras, que llenan los márgenes; después cada término con su propio dibujo.
for (const [i, p] of pueblos.entries()) await pintar(p, i, false)
for (const [i, p] of pueblos.entries()) await pintar(p, i, true)

// ---------- niveles ----------
const mitad = (origen, w, h) => {
  const [w2, h2] = [w >> 1, h >> 1]
  const sale = Buffer.alloc(w2 * h2 * 3)
  for (let y = 0; y < h2; y++)
    for (let x = 0; x < w2; x++)
      for (let c = 0; c < 3; c++) {
        const i = (y * 2 * w + x * 2) * 3 + c
        sale[(y * w2 + x) * 3 + c] = (origen[i] + origen[i + 3] + origen[i + w * 3] + origen[i + w * 3 + 3] + 2) >> 2
      }
  return { datos: sale, w: w2, h: h2 }
}
const conTierra = (lado) => {
  const [columnas, filas] = [Math.ceil(ANCHO / lado), Math.ceil(ALTO / lado)]
  const hay = Array.from({ length: filas }, () => Array(columnas).fill(0))
  const celda = (n, tope) => Math.min(tope - 1, Math.max(0, Math.floor(n / lado)))
  pueblos.forEach(({ caja: [x0, z0, x1, z1] }, i) => {
    for (const t of triangulos[i]) {
      const [xs, zs] = [t.map((p) => p[0]), t.map((p) => p[1])]
      // Un islote fuera de la caja, como Cabrera, no tiene dibujo.
      if (Math.max(...xs) < x0 || Math.min(...xs) > x1 || Math.max(...zs) < z0 || Math.min(...zs) > z1) continue
      for (let f = celda(Math.min(...zs), filas); f <= celda(Math.max(...zs), filas); f++)
        for (let c = celda(Math.min(...xs), columnas); c <= celda(Math.max(...xs), columnas); c++) hay[f][c] = 1
    }
  })
  return hay
}
const cortar = async (nombre, { datos, w, h }, lado) => {
  const carpeta = `public/mapa/teselas/${nombre}/`
  rmSync(ruta(carpeta), { recursive: true, force: true })
  mkdirSync(ruta(carpeta), { recursive: true })
  const hay = conTierra(lado)
  const cola = hay.flatMap((fila, f) => fila.flatMap((n, c) => (n ? [[c, f]] : [])))
  let bytes = 0
  const hacer = async ([c, f]) => {
    const tesela = Buffer.alloc(LADO * LADO * 3)
    for (let y = 0; y < LADO; y++) {
      const oy = Math.min(h - 1, Math.max(0, f * UTIL - MARGEN + y))
      for (let x = 0; x < LADO; x++) {
        const ox = Math.min(w - 1, Math.max(0, c * UTIL - MARGEN + x))
        datos.copy(tesela, (y * LADO + x) * 3, (oy * w + ox) * 3, (oy * w + ox) * 3 + 3)
      }
    }
    const niveles = [{ datos: tesela, w: LADO, h: LADO }]
    for (let n = 1; n < 4; n++) niveles.push(mitad(niveles[n - 1].datos, niveles[n - 1].w, niveles[n - 1].h))
    const sitios = [[0, 0], [0, 512], [256, 512], [384, 512]]
    const { size } = await sharp({ create: { width: LADO, height: LADO * 1.5, channels: 3, background: '#cfd297' } })
      .composite(niveles.map((n, i) => ({ input: n.datos, raw: { width: n.w, height: n.h, channels: 3 }, left: sitios[i][0], top: sitios[i][1] })))
      .webp({ quality: 74 })
      .toFile(ruta(`${carpeta}${c}-${f}.webp`).pathname)
    bytes += size
  }
  await Promise.all(Array.from({ length: 6 }, async () => { while (cola.length) await hacer(cola.pop()) }))
  console.log(`${nombre}: ${hay.flat().filter(Boolean).length} teselas, ${(bytes / 1e6).toFixed(1)} MB`)
  return hay.map((fila) => fila.join(''))
}
const fina = { datos: isla, w: W, h: H }
const media = mitad(isla, W, H)
writeFileSync(ruta('src/mapa/teselas.json'), `${JSON.stringify({ media: await cortar('media', media, FINA * 2), fina: await cortar('fina', fina, FINA) }, null, 1)}\n`)

const { size } = await sharp(media.datos, { raw: { width: media.w, height: media.h, channels: 3 } })
  .resize(HOJA, Math.round((HOJA * ALTO) / ANCHO), { fit: 'fill' })
  .webp({ quality: 80 })
  .toFile(ruta('public/mapa/hoja.webp').pathname)
console.log(`hoja: ${Math.round(size / 1024)} KB`)
