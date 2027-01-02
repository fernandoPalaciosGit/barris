// La orla que marca siempre los límites entre distritos. Sin three: se calcula al leer el relieve, en relieve.worker.ts.

/** El color de los límites. También está en areas.css, para los nombres que van a cada lado. */
export const COLOR_ORLA = '#7a3b8f'
/** Hasta qué distancia del límite se apunta cuánto falta, en unidades del mapa. */
export const ALCANCE_ORLA = 16
/** Puntos por unidad del mapa: entre ellos se interpola, y la distancia no da saltos. */
const PUNTOS = 1.5

/** Lo que falta hasta el límite más cercano: 255 en el límite y 0 a ALCANCE_ORLA. `caja` es el trozo del mapa que cubre. */
export type Orla = { datos: Uint8Array<ArrayBuffer>; ancho: number; alto: number; caja: [x0: number, z0: number, x1: number, z1: number] }

/** `tramos` lleva seis números por tramo: x, y, z de cada extremo. */
export const medirOrla = (tramos: ArrayLike<number>): Orla => {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < tramos.length; i += 3) {
    ;[x0, x1] = [Math.min(x0, tramos[i]), Math.max(x1, tramos[i])]
    ;[z0, z1] = [Math.min(z0, tramos[i + 2]), Math.max(z1, tramos[i + 2])]
  }
  // Una unidad de más: el borde de la textura queda a cero y fuera de ella no hay orla.
  const margen = ALCANCE_ORLA + 1
  ;[x0, z0] = [Math.floor(x0 - margen), Math.floor(z0 - margen)]
  const [ancho, alto] = [Math.ceil((x1 + margen - x0) * PUNTOS), Math.ceil((z1 + margen - z0) * PUNTOS)]
  const lejos = new Float32Array(ancho * alto).fill(ALCANCE_ORLA ** 2)
  const columna = (x: number) => Math.round((x - x0) * PUNTOS)
  const fila = (z: number) => Math.round((z - z0) * PUNTOS)
  for (let i = 0; i < tramos.length; i += 6) {
    const [ax, az, bx, bz] = [tramos[i], tramos[i + 2], tramos[i + 3], tramos[i + 5]]
    const [vx, vz] = [bx - ax, bz - az]
    const largo = vx * vx + vz * vz || 1
    const [c0, c1] = [columna(Math.min(ax, bx) - ALCANCE_ORLA), columna(Math.max(ax, bx) + ALCANCE_ORLA)]
    const [f0, f1] = [fila(Math.min(az, bz) - ALCANCE_ORLA), fila(Math.max(az, bz) + ALCANCE_ORLA)]
    for (let f = f0; f < f1; f++) {
      const z = z0 + (f + 0.5) / PUNTOS - az
      for (let c = c0; c < c1; c++) {
        // Aquí se pasa cientos de miles de veces al abrir: sin listas de usar y tirar.
        const x = x0 + (c + 0.5) / PUNTOS - ax
        const t = Math.min(1, Math.max(0, (x * vx + z * vz) / largo))
        const dx = x - vx * t
        const dz = z - vz * t
        const d = dx * dx + dz * dz
        if (d < lejos[f * ancho + c]) lejos[f * ancho + c] = d
      }
    }
  }
  const datos = Uint8Array.from(lejos, (d) => Math.round(255 * (1 - Math.sqrt(d) / ALCANCE_ORLA)))
  return { datos, ancho, alto, caja: [x0, z0, x0 + ancho / PUNTOS, z0 + alto / PUNTOS] }
}
