import type { IdArea } from '@pobles/textos/areas'
import fortiYCamp from '../nucleos/datos/el-forti-i-el-camp-d-en-serralta.json'
import fonersYNouLlevant from '../nucleos/datos/foners-i-nou-llevant.json'
import { entreZonas } from '../nucleos/entreZonas.ts'

type Sitio = [x: number, z: number]
export type Area = {
  id: IdArea
  nombre: string
  /** Lo que se lee sobre el mapa. */
  rotulo: string
  /** El nombre se escribe centrado entre estos dos sitios, en unidades del mapa. */
  de: Sitio
  a: Sitio
  suyos: string[]
}

/** Los cinco distritos del Ayuntamiento, zona a zona (BOIB núm. 172, del 21-11-2015). */
export const AREAS: Area[] = [
  // Es tan pequeño que su nombre va en la bahía.
  { id: 'centre', nombre: 'Centre', rotulo: 'Centre', de: [262, 482], a: [337, 482], suyos: ['la-llotja-i-el-puig-de-sant-pere', 'sant-jaume-i-sant-nicolau', 'cort-i-la-seu', 'la-calatrava', 'sindicat-mercat-i-missio', 'port'] },
  { id: 'ponent', nombre: 'Ponent', rotulo: 'Ponent', de: [100, 372], a: [200, 372], suyos: ['cala-major-i-portopi', 'genova-i-la-bonanova', 'el-terreno-i-bellver', 'son-armadans', 'son-espanyolet', 'santa-catalina-i-el-jonquet', 'la-vileta', 'son-roca', 'son-rapinya-i-son-vida', 'el-forti-i-el-camp-d-en-serralta'] },
  { id: 'nord', nombre: 'Nord', rotulo: 'Nord', de: [215, 165], a: [345, 165], suyos: ['el-secar-de-la-real', 'establiments', 'son-sardina-i-son-espanyol', 'el-camp-redo', 'bons-aires-i-arxiduc', 'son-oliva', 'la-indioteria'] },
  { id: 'llevant', nombre: 'Llevant', rotulo: 'Llevant', de: [375, 358], a: [455, 358], suyos: ['el-viver-i-son-cladera', 'el-rafal', 'els-hostalets', 'son-gotleu', 'pere-garau', 'la-soledat', 'foners-i-nou-llevant'] },
  { id: 'platja', nombre: 'Platja de Palma i Pla de Sant Jordi', rotulo: 'Pla de Sant Jordi', de: [625, 440], a: [805, 440], suyos: ['el-molinar', 'el-coll-d-en-rabassa', 'can-pastilla', 'l-arenal-i-les-meravelles', 'el-pillari', 'son-ferriol', 'sant-jordi', 'aeroport'] },
]
const porBarriada = new Map(AREAS.flatMap(({ id, suyos }) => suyos.map((suyo) => [suyo, id] as const)))
/** El distrito de una barriada o, si cae en dos, el de la mayor parte. */
export const areaDe = (barriada: string) => porBarriada.get(barriada)!

/** Nuestras barriadas que caen en dos distritos, con la zona que se aparta. */
export const PARTIDAS = (
  [
    ['el-forti-i-el-camp-d-en-serralta', 'Plaça dels Patins', 'centre', fortiYCamp],
    ['foners-i-nou-llevant', 'Can Pere Antoni', 'platja', fonersYNouLlevant],
  ] as const
).map(([barriada, nombre, area, zonas]) => ({ barriada, area, aparte: zonas.find((z) => z.nombre === nombre)!, resto: zonas.filter((z) => z.nombre !== nombre) }))

/** Por dónde se parten, tramo a tramo: x, metros de altitud y z de cada extremo. */
export const CORTES = PARTIDAS.flatMap(({ aparte, resto }) => entreZonas([aparte, { ...resto[0], anillos: resto.flatMap((z) => z.anillos) }]))
  .flat()
  .flatMap(([x, z, metros]) => [x / 100, metros, z / 100])

/** Lo que se separa un punto del contorno de la zona apartada: negativo, por dentro. */
const alBorde = (a: number[], x: number, z: number) => {
  let [dentro, minimo] = [false, Infinity]
  for (let i = 0; i < a.length; i += 3) {
    const j = (i + 3) % a.length
    const [px, pz, qx, qz] = [a[i] / 100, a[i + 1] / 100, a[j] / 100, a[j + 1] / 100]
    if (pz > z !== qz > z && x < ((qx - px) * (z - pz)) / (qz - pz) + px) dentro = !dentro
    const t = Math.min(1, Math.max(0, ((x - px) * (qx - px) + (z - pz) * (qz - pz)) / ((qx - px) ** 2 + (qz - pz) ** 2 || 1)))
    minimo = Math.min(minimo, Math.hypot(px + (qx - px) * t - x, pz + (qz - pz) * t - z))
  }
  return dentro ? -minimo : minimo
}
/** Los contornos de piezas.bin y los de las zonas se redondean por separado. */
const HOLGURA = 0.1

/** El distrito de un sitio de esa barriada, contando su borde. */
export const areaEn = (barriada: string, x: number, z: number): IdArea => {
  const partida = PARTIDAS.find((p) => p.barriada === barriada)
  return partida?.aparte.anillos.some((a) => alBorde(a, x, z) < HOLGURA) ? partida.area : areaDe(barriada)
}

/** Hasta dónde se leen las barriadas y entre qué distancias salen los distritos. En veces el mapa entero. */
const BANDA = { fin: 1.25, entra: 1.16, sale: 1.9 }
/** Desde aquí se enseñan cuando se pide una. */
export const MIRADOR = 1.3

const entre = (n: number) => Math.min(1, Math.max(0, n))
/** Cuánto se ven los nombres de las barriadas. `k` son las veces que se ha alejado la vista desde el mapa entero. */
export const nitidezPueblos = (k: number) => entre((BANDA.fin - k) / 0.12)
/** Cuánto mandan las áreas: entran cuando las barriadas se van, y dejan sitio a «sa Roqueta». */
export const fuerzaAreas = (k: number) => entre((k - BANDA.entra) / 0.12) * entre((BANDA.sale - k) / 0.12)
