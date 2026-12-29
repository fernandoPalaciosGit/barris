// Descarga los límites municipales de Mallorca y los aligera sin separar a los pueblos vecinos.
//
//   node scripts/traer-limites.mjs     escribe scripts/limites-ideib-2021.json
//
// Límites y costa a escala 1:5000: Institut Cartogràfic i Geogràfic de les Illes Balears, servidos por IDEIB.
import { writeFileSync } from 'node:fs'
import { feature } from 'topojson-client'
import { topology } from 'topojson-server'
import { presimplify, simplify } from 'topojson-simplify'

const URL_LIMITES = 'https://ideib.caib.es/geoserveis/rest/services/public/GOIB_UnitAdm_IB/MapServer/1/query'
const ruta = (r) => new URL(`../${r}`, import.meta.url)
const RADIO = 6378137 * (Math.PI / 180)
const COS = Math.cos((39.6 * Math.PI) / 180)
/** Quita los puntos que forman triángulos menores que esto, en m². Se prueban por orden. */
const AFINAR = [900, 1000, 800, 1200, 700, 600, 500, 400]
/** Los islotes más pequeños no se verían, en m². */
const ISLOTE = 40_000

const consulta = new URLSearchParams({ f: 'json', where: "NOM_CONSELL_ILLA='Mallorca'", outFields: 'ID,NOM', outSR: 4326, geometryPrecision: 6 })
const r = await fetch(`${URL_LIMITES}?${consulta}`)
const { features } = await r.json()
if (features?.length !== 53) throw new Error(`Llegan ${features?.length} municipios`)

/** En m², con signo: ArcGIS dibuja los contornos en un sentido y los huecos en el contrario. */
const area = (anillo) =>
  anillo.reduce((s, [ax, ay], i) => {
    const [bx, by] = anillo[(i + 1) % anillo.length]
    return s + (ax * by - bx * ay) / 2
  }, 0) * -(RADIO ** 2) * COS
const dentro = ([x, y], anillo) => {
  let si = false
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [[ax, ay], [bx, by]] = [anillo[i], anillo[j]]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) si = !si
  }
  return si
}
const enPoligonos = (anillos) => {
  const poligonos = anillos.filter((a) => area(a) > ISLOTE).map((a) => [a])
  for (const hueco of anillos.filter((a) => area(a) < -ISLOTE)) poligonos.find(([p]) => dentro(hueco[0], p))?.push(hueco)
  return poligonos
}

const municipios = {
  type: 'FeatureCollection',
  features: features.map(({ attributes, geometry }) => ({
    type: 'Feature',
    properties: attributes,
    geometry: { type: 'MultiPolygon', coordinates: enPoligonos(geometry.rings) },
  })),
}
// La topología guarda una sola vez cada linde, así que al aligerarla los dos vecinos reciben los mismos puntos.
const completa = presimplify(topology({ municipios }))
const cinco = (n) => Math.round(n * 1e5) / 1e5
const aligerar = (metros2) => {
  const ligera = simplify(completa, metros2 / (RADIO ** 2 * COS))
  const salida = feature(ligera, ligera.objects.municipios)
  for (const { geometry } of salida.features) {
    geometry.coordinates = geometry.coordinates
      .map((anillos) => anillos.map((a) => a.map((p) => p.map(cinco)).filter(([x, y], i, t) => !i || x !== t[i - 1][0] || y !== t[i - 1][1])).filter((a) => a.length > 3))
      .filter((anillos) => anillos.length)
  }
  return salida
}

/** Un contorno que se cruza a sí mismo deja la pieza sin caras. */
const seCruza = (anillo) => {
  const n = anillo.length - 1
  const lado = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const [a, b, c, d] = [anillo[i], anillo[i + 1], anillo[j], anillo[j + 1]]
      if (lado(a, b, c) !== lado(a, b, d) && lado(c, d, a) !== lado(c, d, b)) return true
    }
  }
  return false
}
// En los muelles, aligerar mucho puede cruzar el contorno: se afloja hasta que no pase.
const salida = AFINAR.map(aligerar).find(({ features }) => !features.some((f) => f.geometry.coordinates.flat().some(seCruza)))
if (!salida) throw new Error('Algún contorno se cruza con cualquier grado de detalle')
writeFileSync(ruta('scripts/limites-ideib-2021.json'), JSON.stringify(salida))
const puntos = salida.features.flatMap((f) => f.geometry.coordinates.flat(2)).length
console.log(`${salida.features.length} municipios, ${puntos} puntos`)
