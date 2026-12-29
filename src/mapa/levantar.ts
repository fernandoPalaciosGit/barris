// Convierte una celda en mallas: edificios con sus fachadas y árboles. Sin three: corre en suelo.worker.ts.
import { area, CASETA, CELDA, IGLESIA, NAVE, puntos, type Celda, type Edificio } from './celda.ts'
import { aUnidades } from './relieve.ts'

export type Bloque = {
  /** Número de la pieza que los lleva encima. */
  pieza: number
  /** x, y, z y altura del suelo, en unidades. */
  posiciones: Float32Array<ArrayBuffer>
  /** En la fachada, ventanas y plantas contadas desde la esquina; en el tejado, -1. */
  fachada: Float32Array<ArrayBuffer>
  /** Color del muro y, en alfa, la luz que le da. */
  tinta: Uint8Array<ArrayBuffer>
  indices: Uint32Array<ArrayBuffer>
  /** x, suelo, z y radio de cada árbol, en unidades. */
  arboles: Float32Array<ArrayBuffer>
  tonos: Float32Array<ArrayBuffer>
}

/** Las alturas de los edificios llevan la misma exageración que el relieve. */
const alto = (decimetros: number) => aUnidades(decimetros / 10)
const LUZ = [-0.62, 0.52]
// Marés, cal, ocres y rosas: los colores de las fachadas de Palma. Son un reparto al azar, no el de cada casa.
const MUROS = [[244, 228, 196], [248, 238, 216], [238, 210, 164], [243, 217, 186], [250, 244, 230], [232, 200, 158], [240, 222, 190], [246, 226, 206]]
const NAVES = [[226, 224, 214], [214, 216, 210], [232, 226, 210]]
const MARES = [232, 200, 146]

/** Corta un polígono con patios en triángulos. */
export type Cortar = (contorno: [number, number][], huecos: [number, number][][]) => number[][]

export const levantar = ({ e, a }: Celda, [ox, oy]: [number, number], cortar: Cortar): Bloque[] => {
  const piezas = new Map<number, { pos: number[]; fac: number[]; tin: number[]; ind: number[]; arb: number[]; ton: number[] }>()
  const de = (n: number) => piezas.get(n) ?? piezas.set(n, { pos: [], fac: [], tin: [], ind: [], arb: [], ton: [] }).get(n)!

  for (const [pieza, suelo, base, sube, , clase, ...cadenas] of e as Edificio[]) {
    if (pieza < 0) continue
    const { pos, fac, tin, ind } = de(pieza)
    const anillos = cadenas.map(puntos)
    // El exterior gira en un sentido y los patios en el contrario: así todas las paredes miran hacia fuera.
    anillos.forEach((anillo, i) => area(anillo) > 0 !== (i === 0) && anillo.reverse())
    const pie = alto(suelo)
    const techo = pie + alto(Math.max(sube, 22))
    const abajo = base ? pie + alto(base) : pie - alto(50)
    const azar = Math.abs(Math.round(anillos[0][0][0] * 977 + anillos[0][0][1] * 331))
    const muro = clase === IGLESIA ? MARES : clase === NAVE ? NAVES[azar % NAVES.length] : MUROS[azar % MUROS.length]
    const plantas = clase === IGLESIA || clase === CASETA ? 0 : Math.max(1, Math.round((sube - base) / 31))

    const primero = pos.length / 4
    for (const [x, z] of anillos.flat()) {
      pos.push(ox + x, techo, oy + z, pie)
      fac.push(-1, 0)
      tin.push(...muro, 255)
    }
    for (const [i, j, k] of cortar(anillos[0], anillos.slice(1))) ind.push(primero + i, primero + k, primero + j)

    for (const anillo of anillos)
      anillo.forEach(([ax, az], i) => {
        const [bx, bz] = anillo[(i + 1) % anillo.length]
        const largo = Math.hypot(bx - ax, bz - az)
        if (largo < 0.004) return
        const luz = Math.max(0, ((bz - az) * LUZ[0] - (bx - ax) * LUZ[1]) / largo / 0.81)
        // Un número entero de ventanas en cada pared, para que ninguna quede cortada.
        const ventanas = plantas ? Math.floor((largo * 25) / (clase === NAVE ? 7 : 3.1)) : 0
        const n = pos.length / 4
        pos.push(ox + ax, abajo, oy + az, pie, ox + bx, abajo, oy + bz, pie, ox + ax, techo, oy + az, pie, ox + bx, techo, oy + bz, pie)
        // Bajo el suelo no hay plantas: la fachada cuenta desde el pie.
        const hondo = base ? 0 : -(50 / Math.max(1, sube)) * plantas
        fac.push(0, hondo, ventanas, hondo, 0, plantas, ventanas, plantas)
        for (let k = 0; k < 4; k++) tin.push(...muro, Math.round(150 + 100 * luz))
        ind.push(n, n + 2, n + 1, n + 1, n + 2, n + 3)
      })
  }
  for (let i = 0; i < a.length; i += 6) {
    const { arb, ton } = de(a[i + 3])
    arb.push(ox + a[i] / 200, alto(a[i + 4]), oy + a[i + 1] / 200, a[i + 2] / 250)
    ton.push(a[i + 5] / 7)
  }
  return [...piezas].map(([pieza, { pos, fac, tin, ind, arb, ton }]) => ({
    pieza,
    posiciones: new Float32Array(pos),
    fachada: new Float32Array(fac),
    tinta: new Uint8Array(tin),
    indices: new Uint32Array(ind),
    arboles: new Float32Array(arb),
    tonos: new Float32Array(ton),
  }))
}
export const esquina = (c: number, f: number): [number, number] => [c * CELDA, f * CELDA]
