import datos from './pueblos.json'

/** Medidas en unidades del mapa: una son unos 100 m. */
export type Pueblo = {
  id: string
  nombre: string
  centro: [x: number, z: number]
  caja: Caja
  area: number
  /** Metros sobre el mar en el centro del término. */
  altura: number
  /** Trazo SVG del término en un cuadro de 40×40. */
  silueta: string
}
export type Caja = [x0: number, z0: number, x1: number, z1: number]

export const PUEBLOS = datos.pueblos as Pueblo[]

const porId = new Map(PUEBLOS.map((p) => [p.id, p]))
const porNombre = new Map(PUEBLOS.map((p) => [p.nombre, p]))
export const pueblo = (id: string) => porId.get(id)!
export const puebloLlamado = (nombre: string) => porNombre.get(nombre)
