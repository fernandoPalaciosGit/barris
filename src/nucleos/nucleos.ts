import { pueblo } from '../pueblos/pueblos.ts'

/** Un sitio poblado de un término: pueblo, pedanía o barrio. Los genera scripts/traer-nucleos.mjs. */
export type Nucleo = {
  nombre: string
  /** En hectáreas, más o menos. */
  area: number
  /** Contornos, el mayor primero. Cada punto son tres enteros: x·100, z·100 y metros sobre el mar. */
  anillos: number[][]
}

const archivos = import.meta.glob<Nucleo[]>('./datos/*.json', { import: 'default' })

/** Se descargan solo al elegir el pueblo. */
export const nucleosDe = async (id: string): Promise<Nucleo[]> => {
  const lista = await archivos[`./datos/${id}.json`]?.()
  if (!lista) throw new Error(`Sin núcleos: ${id}`)
  return lista
}

/** «Benestar / Sa Cabana» no cabe en el mapa: se queda con el primer nombre. */
export const corto = ({ nombre }: Nucleo) => nombre.split(' / ')[0]

/** El que da nombre al municipio. Marratxí, por ejemplo, no tiene ninguno. */
export const esCabeza = (id: string, { nombre }: Nucleo) => pueblo(id).nombre.toLowerCase().startsWith(nombre.toLowerCase())

/** Centro del contorno mayor, en unidades del mapa, y su altitud media en metros. */
export const centroDe = ({ anillos: [a] }: Nucleo) => {
  let [doble, x, z, altura] = [0, 0, 0, 0]
  for (let i = 0; i < a.length; i += 3) {
    const j = (i + 3) % a.length
    const cruz = a[i] * a[j + 1] - a[j] * a[i + 1]
    doble += cruz
    x += (a[i] + a[j]) * cruz
    z += (a[i + 1] + a[j + 1]) * cruz
    altura += a[i + 2]
  }
  return { x: x / doble / 300, z: z / doble / 300, altura: (altura * 3) / a.length }
}
