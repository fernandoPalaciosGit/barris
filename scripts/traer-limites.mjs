// Aligera los límites de las barriadas de Palma sin separar a las vecinas.
//
//   node scripts/traer-limites.mjs     escribe scripts/limites-ideib-2021.json
//
// Barriadas: elaboración propia a partir de las zonas estadísticas del Ajuntament de Palma (IMI, 2018).
import { readFileSync, writeFileSync } from 'node:fs'
import { feature } from 'topojson-client'
import { topology } from 'topojson-server'
import { presimplify, simplify } from 'topojson-simplify'

const ruta = (r) => new URL(`../${r}`, import.meta.url)
const RADIO = 6378137 * (Math.PI / 180)
const COS = Math.cos((39.6 * Math.PI) / 180)
/** Quita los puntos que forman triángulos menores que esto, en m². Se prueban por orden. */
const AFINAR = [35, 50, 40, 70, 30, 20, 10]

const { features } = JSON.parse(readFileSync(ruta('scripts/palma/barriadas.geojson')))

const municipios = {
  type: 'FeatureCollection',
  features,
}
// La topología guarda una sola vez cada linde, así que al aligerarla los dos vecinos reciben los mismos puntos.
const completa = presimplify(topology({ municipios }))
const cinco = (n) => Math.round(n * 1e6) / 1e6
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
console.log(`${salida.features.length} barriadas, ${puntos} puntos`)
