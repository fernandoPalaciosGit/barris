import datos from './pueblos.json' with { type: 'json' }

/** Una barriada de Palma. Medidas en unidades del mapa: una son 25 m. */
export type Pueblo = {
  id: string
  nombre: string
  /** Zonas estadísticas del Ayuntamiento que la forman. */
  zonas: string[]
  centro: [x: number, z: number]
  caja: Caja
  area: number
  /** Metros sobre el mar en el centro. */
  altura: number
  /** Trazo SVG del contorno en un cuadro de 40×40. */
  silueta: string
}
export type Caja = [x0: number, z0: number, x1: number, z1: number]

export const PUEBLOS = datos.pueblos as Pueblo[]
/** Las 36 barriadas. El aeropuerto y el puerto también se eligen, pero no son barrios. */
export const BARRIADAS = PUEBLOS.filter(({ id }) => id !== 'aeroport' && id !== 'port')

const porId = new Map(PUEBLOS.map((p) => [p.id, p]))
const porNombre = new Map(PUEBLOS.map((p) => [p.nombre, p]))
export const pueblo = (id: string) => porId.get(id)!
export const puebloLlamado = (nombre: string) => porNombre.get(nombre)
