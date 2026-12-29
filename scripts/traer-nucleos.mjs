// Descarga los núcleos de población de Mallorca (pueblos, pedanías y barrios) y los deja listos para dibujarlos.
//
//   node scripts/traer-nucleos.mjs     escribe src/nucleos/datos/<código>.json
//
// Va después de generar-mapa.mjs, porque apoya cada punto en el relieve de piezas.bin. Delimitación aproximada, no
// oficial, de los núcleos del INE: IBESTAT e ICGIB, servida por IDEIB, CC BY. No reparte el término entero: solo lo poblado.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { feature } from 'topojson-client'
import { topology } from 'topojson-server'
import { presimplify, simplify } from 'topojson-simplify'
import { ESCALA, LON0, MER0, mercator } from './marco.mjs'

const URL_NUCLEOS = 'https://ideib.caib.es/geoserveis/rest/services/public/GOIB_UnitatsEstadist_IB/MapServer/0/query'
const ruta = (r) => new URL(`../${r}`, import.meta.url)
/** Lo que no es un sitio donde vive gente. */
const NO_ES_PUEBLO = /^(Aereport|Aeròdrom|Polígon)/
/** En unidades cuadradas del mapa, que son hectáreas: triángulos que se quitan al aligerar y trozos que no se verían. */
const AFINAR = 0.08
const TROZO = 0.4

const { pueblos } = JSON.parse(readFileSync(ruta('src/pueblos/pueblos.json')))
const consulta = new URLSearchParams({ f: 'geojson', where: '1=1', outFields: 'NOM,ID_MUNICIPI', outSR: 4326, geometryPrecision: 6 })
const r = await fetch(`${URL_NUCLEOS}?${consulta}`)
const { features } = await r.json()
if (!features?.length) throw new Error('No llegan los núcleos')

const enMapa = (punto) => {
  const [x, y] = mercator(punto)
  return [(x - LON0) * ESCALA, (y - MER0) * ESCALA]
}
const area = (anillo) => Math.abs(anillo.reduce((s, [ax, ay], i) => s + (ax * anillo[(i + 1) % anillo.length][1] - anillo[(i + 1) % anillo.length][0] * ay) / 2, 0))

/** Caras de cada pieza, para saber la altitud de cualquier punto. El formato se explica en src/mapa/piezas.ts. */
const relieves = () => {
  const bin = gunzipSync(readFileSync(ruta('public/mapa/piezas.bin')))
  let cursor = 4
  const enteros = (n) => Array.from({ length: n }, () => bin.readUInt16LE((cursor += 2) - 2))
  return new Map(
    pueblos.map(({ id }) => {
      const [puntos, indices, lados] = [0, 4, 8].map((d) => bin.readUInt32LE(cursor + d))
      cursor += 12
      const p = enteros(puntos * 3)
      const caras = enteros(indices)
      cursor += lados * 2
      return [id, { vertices: Array.from({ length: puntos }, (_, i) => [p[i * 3] / 60 - 5, p[i * 3 + 1] / 60 - 5, p[i * 3 + 2] / 10]), caras }]
    }),
  )
}
/** Metros de altitud sobre la malla. Fuera de ella, por aligerar el linde o la costa, vale el vértice más cercano. */
const altitud = ({ vertices, caras }, [x, z]) => {
  for (let i = 0; i < caras.length; i += 3) {
    const [a, b, c] = [vertices[caras[i]], vertices[caras[i + 1]], vertices[caras[i + 2]]]
    const total = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (z - c[1])) / total
    const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (z - c[1])) / total
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return u * a[2] + v * b[2] + (1 - u - v) * c[2]
  }
  return vertices.reduce((m, p) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(m[0] - x, m[1] - z) ? p : m))[2]
}

const nucleos = {
  type: 'FeatureCollection',
  features: features
    .filter(({ properties: { NOM, ID_MUNICIPI } }) => pueblos.some((p) => p.id === ID_MUNICIPI) && !NO_ES_PUEBLO.test(NOM))
    .map(({ properties, geometry }) => {
      const poligonos = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
      return { type: 'Feature', properties, geometry: { type: 'MultiPolygon', coordinates: poligonos.map((p) => p.map((a) => a.map(enMapa))) } }
    }),
}
const ligera = simplify(presimplify(topology({ nucleos })), AFINAR)
const cien = (n) => Math.round(n * 100)
const mallas = relieves()
const porPueblo = Map.groupBy(feature(ligera, ligera.objects.nucleos).features, (f) => f.properties.ID_MUNICIPI)

rmSync(ruta('src/nucleos/datos/'), { recursive: true, force: true })
mkdirSync(ruta('src/nucleos/datos/'), { recursive: true })
for (const { id } of pueblos) {
  const suyos = (porPueblo.get(id) ?? []).map(({ properties, geometry }) => {
    // Solo contornos exteriores. El trozo mayor se queda siempre, por pequeño que sea.
    const trozos = geometry.coordinates.map(([a]) => a.slice(0, -1)).filter((a) => a.length > 2).sort((a, b) => area(b) - area(a))
    const anillos = trozos.filter((a, i) => i === 0 || area(a) > TROZO)
    if (!anillos.length) throw new Error(`${properties.NOM} se queda sin contorno`)
    return {
      nombre: properties.NOM,
      area: Math.round(anillos.reduce((s, a) => s + area(a), 0) * 10) / 10,
      anillos: anillos.map((a) => a.flatMap((p) => [cien(p[0]), cien(p[1]), Math.round(altitud(mallas.get(id), p))])),
    }
  })
  if (!suyos.length) throw new Error(`${id} no tiene núcleos`)
  writeFileSync(ruta(`src/nucleos/datos/${id}.json`), `${JSON.stringify(suyos.sort((a, b) => b.area - a.area))}\n`)
}
