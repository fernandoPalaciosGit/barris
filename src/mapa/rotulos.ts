import type { Camara, Lienzo, Punto } from './camara.ts'
import { proyectar, suelo } from './camara.ts'
import { aUnidades, type Volumen } from './relieve.ts'
import { PUEBLOS, type Pueblo } from '../pueblos/pueblos.ts'
import { centroDe, corto, esCabeza, type Nucleo } from '../nucleos/nucleos.ts'

/** Más cerca que esto, cada pueblo enseña su escudo sobre el nombre. */
export const CON_ESCUDO = 1750
/** Más cerca que esto, los nombres pasan delante de los escudos: ya se espera ver todos los pueblos. */
const TODOS = 650
/** Desde aquí el escudo ya no crece más. */
const JUNTO = 450
/** Anchos en píxeles. El del elegido y el mayor deben coincidir con index.css. */
const MENOR = 42
export const MAYOR = 84
const ELEGIDO = 104
const PROPORCION = 284 / 232

export type Rotulo = { id: string; x: number; y: number }
/** Nombres que se ven; el valor dice si llevan escudo. */
export type Vistos = ReadonlyMap<string, boolean>
type Recuadro = [number, number, number, number]

/** Ancho del escudo: crece a medida que uno se acerca. */
export const anchoEscudo = (d: number) => {
  const cerca = Math.log(CON_ESCUDO / d) / Math.log(CON_ESCUDO / JUNTO)
  return MENOR + (MAYOR - MENOR) * Math.min(1, Math.max(0, cerca))
}

/** Dónde cae cada nombre, según la cámara y lo levantada que esté su pieza. */
export const situar = (camara: Camara, lienzo: Lienzo, alza: number, levantado: (id: string) => number): Rotulo[] =>
  PUEBLOS.map(({ id, centro: [x, z], altura }) => ({
    id,
    ...proyectar(camara, lienzo, x, aUnidades(altura) * alza + levantado(id), z),
  }))

/** Altura de la pantalla, desde arriba, cuya escala decide si dos rótulos se pisan. */
const REFERENCIA = 0.3

/** Lleva un punto del espacio a un plano sin perspectiva, con la escala que tiene la pantalla a la altura de `REFERENCIA`. */
const plano = (d: number, lienzo: Lienzo) => {
  const camara = { x: 0, z: 0, d }
  const { x, z } = suelo(camara, lienzo, { x: lienzo.ancho / 2, y: lienzo.alto * REFERENCIA })
  const en = (dx: number, dy: number, dz: number) => proyectar(camara, lienzo, x + dx, dy, z + dz)
  const [origen, este, arriba, sur] = [en(0, 0, 0), en(1, 0, 0), en(0, 1, 0), en(0, 0, 1)]
  const [porX, porY, porZ] = [este.x - origen.x, arriba.y - origen.y, sur.y - origen.y]
  return (px: number, py: number, pz: number): Punto => ({ x: px * porX, y: pz * porZ + py * porY })
}

/**
 * Los mismos rótulos sobre un plano sin perspectiva, del que solo importa lo que distan unos de otros. No depende de
 * dónde se mira: si los que caben se eligieran sobre la pantalla, irían saliendo y entrando al arrastrar.
 */
export const enPlano = (d: number, lienzo: Lienzo, levantado: (id: string) => number): Rotulo[] => {
  const en = plano(d, lienzo)
  return PUEBLOS.map(({ id, centro: [x, z], altura }) => ({ id, ...en(x, aUnidades(altura) + levantado(id), z) }))
}

const cajaNombre = ({ x, y }: Rotulo, { nombre }: Pueblo, cerca: boolean, elegido: boolean): Recuadro => {
  const medio = (nombre.length * (elegido ? 11.5 : cerca ? 8.6 : 7.4)) / 2 + 5
  const alto = elegido ? 18 : 11
  return [x - medio, y - alto, x + medio, y + alto]
}
const cajaEscudo = ({ x, y }: Rotulo, ancho: number, elegido: boolean): Recuadro => {
  const w = elegido ? ELEGIDO : ancho
  const pie = y - (elegido ? 18 : 11)
  return [x - w / 2, pie - w * PROPORCION, x + w / 2, pie]
}

const libre = (puestas: Recuadro[], c: Recuadro) => !puestas.some((o) => c[0] < o[2] && o[0] < c[2] && c[1] < o[3] && o[1] < c[3])

/** Aire que se deja entre un rótulo y la pieza levantada, en píxeles. */
const AIRE = 4
export type Pisados = ReadonlyMap<string, { nombre: boolean; escudo: boolean }>

/** Si el triángulo que empieza en `i` toca un recuadro: no hay ningún eje que los separe. Se prueba miles de veces seguidas. */
const toca = (xs: Float32Array, ys: Float32Array, caras: ArrayLike<number>, i: number, [x0, y0, x1, y1]: Recuadro) => {
  const [ia, ib, ic] = [caras[i], caras[i + 1], caras[i + 2]]
  const [ax, ay, bx, by, cx, cy] = [xs[ia], ys[ia], xs[ib], ys[ib], xs[ic], ys[ic]]
  if ((ax < x0 && bx < x0 && cx < x0) || (ax > x1 && bx > x1 && cx > x1) || (ay < y0 && by < y0 && cy < y0) || (ay > y1 && by > y1 && cy > y1)) return false
  /** El recuadro entero queda al otro lado de la recta p-q que el vértice r. */
  const fuera = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => {
    const [dx, dy] = [qx - px, qy - py]
    const dentro = Math.sign(dx * (ry - py) - dy * (rx - px))
    // De las cuatro esquinas basta la que más se mete hacia r.
    const x = dy * dentro > 0 ? x0 : x1
    const y = dx * dentro > 0 ? y1 : y0
    return dentro !== 0 && (dx * (y - py) - dy * (x - px)) * dentro < 0
  }
  return !fuera(ax, ay, bx, by, cx, cy) && !fuera(bx, by, cx, cy, ax, ay) && !fuera(cx, cy, ax, ay, bx, by)
}

/** Rótulos de los vecinos que caerían sobre la pieza levantada de `elegido`, vistos desde `camara`. */
export const pisados = (camara: Camara, lienzo: Lienzo, elegido: string, { puntos, caras, alto }: Volumen): Pisados => {
  const xs = new Float32Array(puntos.length / 3)
  const ys = new Float32Array(puntos.length / 3)
  const borde: Recuadro = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < xs.length; i++) {
    const { x, y } = proyectar(camara, lienzo, puntos[i * 3], puntos[i * 3 + 1] + alto, puntos[i * 3 + 2])
    xs[i] = x
    ys[i] = y
    borde[0] = Math.min(borde[0], x)
    borde[1] = Math.min(borde[1], y)
    borde[2] = Math.max(borde[2], x)
    borde[3] = Math.max(borde[3], y)
  }
  const pisa = ([x0, y0, x1, y1]: Recuadro) => {
    const caja: Recuadro = [x0 - AIRE, y0 - AIRE, x1 + AIRE, y1 + AIRE]
    if (libre([borde], caja)) return false
    for (let i = 0; i < caras.length; i += 3) if (toca(xs, ys, caras, i, caja)) return true
    return false
  }
  const { d } = camara
  return new Map(
    situar(camara, lienzo, 1, () => 0).flatMap((r, i) => {
      if (r.id === elegido) return []
      const nombre = pisa(cajaNombre(r, PUEBLOS[i], d < CON_ESCUDO, false))
      return [[r.id, { nombre, escudo: nombre || (d < CON_ESCUDO && pisa(cajaEscudo(r, anchoEscudo(d), false))) }]]
    }),
  )
}

/**
 * La misma distancia, con el pueblo en el centro de lo que se ve. Lo que pisa su pieza se decide desde aquí, y no desde
 * donde se mira, para que arrastrar no quite ni ponga nombres.
 */
export const centrada = (id: string, { d }: Camara, lienzo: Lienzo, centro: Punto): Camara => {
  const [x0, z0, x1, z1] = PUEBLOS.find((p) => p.id === id)!.caja
  const c = suelo({ x: 0, z: 0, d }, lienzo, centro)
  return { x: (x0 + x1) / 2 - c.x, z: (z0 + z1) / 2 - c.z, d }
}

type Opciones = { d: number; elegido: string | null; antes: { has: (id: string) => boolean }; nucleos?: Recuadro[]; pisados?: Pisados }

/**
 * Lo que cabe sin pisarse: primero el elegido, después los que ya se veían y los más grandes. De cerca, los escudos se
 * reparten cuando ya están todos los nombres: si no, el de un pueblo grande borra del mapa a su vecino pequeño.
 */
export const visibles = (rotulos: Rotulo[], { d, elegido, antes, nucleos, pisados }: Opciones): Vistos => {
  const peso = (p: Pueblo) => (p.id === elegido ? Infinity : p.area * (antes.has(p.id) ? 1.6 : 1))
  const cerca = d < CON_ESCUDO
  const orden = rotulos
    .map((r, i) => {
      const p = PUEBLOS[i]
      const suyo = p.id === elegido
      return { p, suyo, nombre: cajaNombre(r, p, cerca, suyo), escudo: cajaEscudo(r, anchoEscudo(d), suyo) }
    })
    .sort((a, b) => peso(b.p) - peso(a.p))
  // Los núcleos del elegido hablan por él, y sus vecinos les dejan sitio.
  const puestas: Recuadro[] = [...(nucleos ?? [])]
  const vistos = new Map<string, boolean>()
  const ponerEscudo = ({ p, suyo, escudo }: (typeof orden)[number]) => {
    // El del elegido no espera a nadie.
    if (!suyo && (!cerca || pisados?.get(p.id)?.escudo || !libre(puestas, escudo))) return
    puestas.push(escudo)
    vistos.set(p.id, true)
  }
  const despues: typeof orden = []
  for (const uno of orden) {
    const { p, suyo, nombre } = uno
    if ((suyo && nucleos) || pisados?.get(p.id)?.nombre || !libre(puestas, nombre)) continue
    puestas.push(nombre)
    vistos.set(p.id, false)
    if (suyo || d > TODOS) ponerEscudo(uno)
    else despues.push(uno)
  }
  despues.forEach(ponerEscudo)
  return vistos
}

/** Pueblo cuyo escudo está bajo el dedo: sobresale de su término, y sin esto el toque iría al vecino. */
export const escudoEn = (rotulos: Rotulo[], vistos: Vistos, d: number, elegido: string | null, { x, y }: Punto) =>
  rotulos.find((r) => {
    if (!vistos.get(r.id)) return false
    const [x0, y0, x1, y1] = cajaEscudo(r, anchoEscudo(d), r.id === elegido)
    return x > x0 && x < x1 && y > y0 && y < y1
  })?.id ?? null

/** Nombre de un núcleo sobre el mapa. */
export type RotuloNucleo = { nombre: string; cabeza: boolean; x: number; y: number; z: number }

/** Por orden de preferencia: el que da nombre al municipio y después los más grandes, que ya vienen antes. */
export const rotularNucleos = (id: string, nucleos: Nucleo[]): RotuloNucleo[] =>
  nucleos
    .map((n) => {
      const { x, z, altura } = centroDe(n)
      return { nombre: corto(n), cabeza: esCabeza(id, n), x, y: aUnidades(altura), z }
    })
    .sort((a, b) => Number(b.cabeza) - Number(a.cabeza))

/** Los que caben sin pisarse a esta distancia. Al acercarse caben más. */
export const nucleosVisibles = (nucleos: RotuloNucleo[], d: number, lienzo: Lienzo, alto: number) => {
  const en = plano(d, lienzo)
  const puestas: Recuadro[] = []
  const vistos = nucleos.map(({ nombre, cabeza, x, y, z }) => {
    const p = en(x, y + alto, z)
    // Medidas de .nucleo en index.css.
    const [medio, medioAlto] = [(nombre.length * (cabeza ? 10.5 : 7.4)) / 2 + 4, cabeza ? 13 : 9]
    const caja: Recuadro = [p.x - medio, p.y - medioAlto, p.x + medio, p.y + medioAlto]
    const cabe = libre(puestas, caja)
    if (cabe) puestas.push(caja)
    return cabe
  })
  return { vistos, puestas }
}
