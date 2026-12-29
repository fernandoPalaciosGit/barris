import datos from '../pueblos/pueblos.json'
import type { Caja } from '../pueblos/pueblos.ts'

export const ANCHO = datos.ancho
export const ALTO = datos.alto
export const MAPA: Caja = [0, 0, ANCHO, ALTO]
/** Mallorca sin Cabrera, que alejaría la vista solo para enseñar mar. */
export const ISLA: Caja = [0, 0, ANCHO, ALTO]
