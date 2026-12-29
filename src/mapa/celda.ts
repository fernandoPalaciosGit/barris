// Lectura de una celda de detalle, sin three ni React: la usan los lectores aparte y scripts/generar-teselas.mjs.
// Las escribe scripts/palma/celdas.py.

/** Unidades del mapa por lado de una celda: 600 m. */
export const CELDA = 24
/** Pasos por unidad del mapa: 12,5 cm. */
export const FINO = 200

/** Primer punto y después saltos: x, y, dx, dy… en pasos. */
type Cadena = number[]
export type Mancha = [tipo: string, extra: string | number, ...anillos: Cadena[]]
export type Linea = [tipo: string, decimetros: number, cadena: Cadena]
/** `pieza` es -1 si el edificio lo levanta la celda vecina. `color` es el de su tejado en la foto aérea. Alturas en decímetros. */
export type Edificio = [pieza: number, suelo: number, base: number, alto: number, color: number, clase: number, ...anillos: Cadena[]]
export type Celda = {
  m: Mancha[]
  l: Linea[]
  /** Pasos de cebra: x, y, rumbo de la calle en centésimas de radián y ancho en dm. */
  z: number[]
  e: Edificio[]
  /** Árboles: x, y, radio en dm, pieza, suelo en dm y tono de 0 a 7. */
  a: number[]
}
/** Clases de edificio. */
export const NAVE = 2
export const IGLESIA = 3
export const CASETA = 4

export const rutaCelda = (c: number, f: number) => `/mapa/celdas/${c}-${f}.bin`

export const abrir = async (respuesta: Response): Promise<Celda> => {
  if (!respuesta.ok || !respuesta.body) throw new Error(`celda: ${respuesta.status}`)
  return new Response(respuesta.body.pipeThrough(new DecompressionStream('gzip'))).json()
}

/** Los puntos de una cadena, en unidades del mapa desde la esquina de la celda. */
export const puntos = (cadena: Cadena): [number, number][] => {
  let [x, y] = [0, 0]
  return Array.from({ length: cadena.length / 2 }, (_, i) => [(x += cadena[i * 2]) / FINO, (y += cadena[i * 2 + 1]) / FINO])
}

export const area = (anillo: [number, number][]) => {
  let suma = 0
  for (let i = 0; i < anillo.length; i++) {
    const [[ax, ay], [bx, by]] = [anillo[i], anillo[(i + 1) % anillo.length]]
    suma += ax * by - bx * ay
  }
  return suma / 2
}

const mezcla = (a: number, b: number, t: number) => a + (b - a) * t
/** El color de la foto, llevado a la paleta del mapa: más cálido, más claro y sin velo. */
export const tintaTejado = (color: number, clase: number): [number, number, number] => {
  if (!color) return [214, 160, 122]
  // La foto tira a lila: se compensa.
  const [r, g, b] = [color >> 16, ((color >> 8) & 255) * 1.012, (color & 255) * 0.975]
  const gris = r * 0.3 + g * 0.59 + b * 0.11
  // La foto trae velo: se recupera el color y se abre la luz.
  const vivo = clase === NAVE ? 1.2 : 2
  const luz = mezcla(gris, 205, 0.42)
  const calor = clase === NAVE ? 0.02 : 0.05
  const tope = (n: number) => Math.round(Math.min(246, Math.max(70, n)))
  return [tope(luz + (r - gris) * vivo + 255 * calor), tope(luz + (g - gris) * vivo), tope(luz + (b - gris) * vivo - 255 * calor)]
}
