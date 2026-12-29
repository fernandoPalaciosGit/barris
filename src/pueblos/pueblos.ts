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
/** El aeropuerto y el puerto se dibujan, pero no se eligen: no tienen ficha. */
export const seElige = (id: string) => id !== 'aeroport' && id !== 'port'
/** Las 36 que se eligen. */
export const BARRIADAS = PUEBLOS.filter(({ id }) => seElige(id))

const porId = new Map(PUEBLOS.map((p) => [p.id, p]))
const porNombre = new Map(PUEBLOS.map((p) => [p.nombre, p]))
export const pueblo = (id: string) => porId.get(id)!
export const puebloLlamado = (nombre: string) => porNombre.get(nombre)
