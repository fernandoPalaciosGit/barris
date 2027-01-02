import { areaEn, CORTES } from '../areas/areas.ts'
import { medirOrla, type Orla } from '../areas/orla.ts'

// Lectura del relieve, sin three ni React: la hace relieve.worker.ts, para no parar la página al abrir.

/** El relieve se exagera: a escala real la Tramuntana apenas se levantaría de la mesa. */
export const EXAGERACION = 1.7
/** Metros de altitud a unidades del mapa. */
export const aUnidades = (metros: number) => (metros / 25) * EXAGERACION
/** Grosor de la pieza por debajo de la orilla: fina, para que al levantarse deje ver el hueco. */
export const FONDO = 2.5

/** Malla de una pieza y cuánto se levanta. */
export type Volumen = { puntos: ArrayLike<number>; caras: ArrayLike<number>; alto: number }
export type Trazado = {
  id: string
  posiciones: Float32Array<ArrayBuffer>
  /** -1 en la tapa; en la pared, de 0 arriba a 1 abajo. */
  pared: Float32Array<ArrayBuffer>
  indices: Uint32Array<ArrayBuffer>
  /** Extremos de cada tramo del borde. */
  linde: Float32Array<ArrayBuffer>
}
export type Relieve = { piezas: Trazado[]; interiores: Float32Array<ArrayBuffer>; fronteras: Float32Array<ArrayBuffer>; orilla: Float32Array<ArrayBuffer>; orla: Orla }
export type Encargo = { datos: ArrayBuffer; ids: string[] }

/**
 * Lee piezas.bin, que genera scripts/generar-mapa.mjs. Número de piezas (Uint32) y, por pieza y en el orden de `ids`,
 * que es el de pueblos.json: cuántos puntos, índices de cara e índices de borde (Uint32); los puntos como (x+5)·60,
 * (z+5)·60 y altitud en m·10; las caras y los lados del borde (todo Uint16).
 */
export const leerRelieve = ({ datos, ids }: Encargo): Relieve => {
  const vista = new DataView(datos)
  let cursor = 4
  const enteros = (n: number) => {
    // La copia evita exigir que cada pieza empiece alineada.
    const trozo = new Uint16Array(datos.slice(cursor, cursor + n * 2))
    cursor += n * 2
    return trozo
  }
  const piezas = Array.from({ length: vista.getUint32(0, true) }, (_, i) => {
    const [puntos, indices, lados] = [0, 4, 8].map((d) => vista.getUint32(cursor + d, true))
    cursor += 12
    return trazar(ids[i], enteros(puntos * 3), enteros(indices), enteros(lados))
  })
  const lindes = repartirLindes(piezas)
  return { piezas, ...lindes, orla: medirOrla([...lindes.fronteras, ...CORTES]) }
}

/** Tapa con relieve más las paredes de marés que se ven al levantar la pieza. */
const trazar = (id: string, puntos: Uint16Array, caras: Uint16Array, bordes: Uint16Array): Trazado => {
  const arriba = puntos.length / 3
  const total = arriba + bordes.length * 2
  const posiciones = new Float32Array(total * 3)
  const pared = new Float32Array(total).fill(-1, 0, arriba)
  const indices = new Uint32Array(caras.length + bordes.length * 3)
  indices.set(caras)
  const poner = (i: number, x: number, y: number, z: number) => posiciones.set([x, y, z], i * 3)
  for (let i = 0; i < arriba; i++) {
    poner(i, puntos[i * 3] / 60 - 5, aUnidades(puntos[i * 3 + 2] / 10), puntos[i * 3 + 1] / 60 - 5)
  }
  const linde = new Float32Array(bordes.length * 3)
  for (let i = 0; i < bordes.length; i++) {
    const [x, y, z] = posiciones.subarray(bordes[i] * 3, bordes[i] * 3 + 3)
    const alto = arriba + i * 2
    poner(alto, x, y, z)
    poner(alto + 1, x, -FONDO, z)
    pared[alto] = 0
    pared[alto + 1] = 1
    linde.set([x, y, z], i * 3)
  }
  for (let i = 0; i < bordes.length; i += 2) {
    const a = arriba + i * 2
    indices.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], caras.length + i * 3)
  }
  return { id, posiciones, pared, indices, linde }
}

type Tramo = { tramo: Float32Array; veces: number; area: string; frontera: boolean }

/**
 * Separa los lindes entre dos pueblos, que en las piezas vienen repetidos, de la costa. Los que además separan dos
 * áreas van aparte, en `fronteras`. Cada tramo sale una sola vez:
 * dibujado dos veces, el trazo engorda a trozos.
 */
const repartirLindes = (piezas: Trazado[]) => {
  const tramos = new Map<string, Tramo>()
  for (const { id, linde } of piezas) {
    for (let i = 0; i < linde.length; i += 6) {
      const tramo = linde.subarray(i, i + 6)
      const [a, b] = [`${tramo[0]},${tramo[2]}`, `${tramo[3]},${tramo[5]}`]
      const clave = a < b ? `${a}|${b}` : `${b}|${a}`
      const visto = tramos.get(clave)
      const area = areaEn(id, (tramo[0] + tramo[3]) / 2, (tramo[2] + tramo[5]) / 2)
      if (visto) Object.assign(visto, { veces: visto.veces + 1, frontera: visto.area !== area })
      else tramos.set(clave, { tramo, veces: 1, area, frontera: false })
    }
  }
  const juntar = (vale: (t: Tramo) => boolean) => {
    const suyos = [...tramos.values()].filter(vale)
    const todos = new Float32Array(suyos.length * 6)
    suyos.forEach(({ tramo }, i) => todos.set(tramo, i * 6))
    return todos
  }
  return { interiores: juntar((t) => t.veces > 1 && !t.frontera), fronteras: juntar((t) => t.frontera), orilla: juntar((t) => t.veces === 1) }
}
