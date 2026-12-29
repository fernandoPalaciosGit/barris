// De grados a unidades del mapa, con el mismo encaje que usa el generador: si el mapa cambia, esto cambia con él.
import { ESCALA, LON0, MER0, mercator } from '../../scripts/marco.mjs'

/** Un sitio del mapa. */
export type Sitio = { x: number; z: number }

export const aMapa = (lon: number, lat: number): Sitio => {
  const [x, y] = mercator([lon, lat])
  return { x: (x - LON0) * ESCALA, z: (y - MER0) * ESCALA }
}

const ECUADOR = 111_319.49 // metros que mide un grado de longitud en el ecuador
/** Metros que mide una unidad del mapa. La latitud apenas cambia dentro de él. */
export const METROS = (ECUADOR * Math.cos((39.6 * Math.PI) / 180)) / ESCALA
