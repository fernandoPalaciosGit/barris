import { ojo, suelo, type Camara, type Lienzo } from './camara.ts'
import type { Corte } from './cortes.worker.ts'
import type { Caja } from '../pueblos/pueblos.ts'
import datos from './teselas.json'

// Estos números son los de scripts/generar-teselas.mjs.
/** Píxeles de una tesela, con el margen que repite de las vecinas. */
export const LADO = 512
export const MARGEN = 8
/** La isla entera, que se pasa a la gráfica por franjas. */
export const HOJA = { ruta: '/mapa/hoja.webp', ancho: 2048, alto: 1466, franja: 733 }
/** El dibujo viene a cuatro tamaños en la misma imagen. */
export const CORTES: Corte[] = [
  { x: 0, y: 0, ancho: 512, alto: 512 },
  { x: 0, y: 512, ancho: 256, alto: 256 },
  { x: 256, y: 512, ancho: 128, alto: 128 },
  { x: 384, y: 512, ancho: 64, alto: 64 },
]
/** El mismo mapa de tierra, con cada casilla partida en `n` por lado. */
const partir = (hay: string[], n: number) => hay.flatMap((fila) => Array<string>(n).fill([...fila].map((x) => x.repeat(n)).join('')))
/**
 * `mide` son unidades del mapa por lado; `hay`, una cadena por fila con un 1 donde hay tierra; `alcanza`, la distancia
 * al ojo desde la que ya no se distingue del nivel anterior.
 */
export const NIVELES = {
  media: { mide: 48, hay: datos.media, alcanza: 860 },
  fina: { mide: 24, hay: datos.fina, alcanza: 280 },
  /** Estas dos no se descargan: las dibuja suelo.worker.ts con los datos de la celda, a 40 y 20 cm por píxel. */
  calle: { mide: 8, hay: partir(datos.fina, 3), alcanza: 100 },
  acera: { mide: 4, hay: partir(datos.fina, 6), alcanza: 46 },
}
export const DIBUJADAS: ReadonlySet<string> = new Set(['calle', 'acera'])
export type Nivel = keyof typeof NIVELES
export type Tesela = { nivel: Nivel; c: number; f: number; ruta: string }

/**
 * Distancias entre las que el relieve se vuelve dibujo: nada desde la primera, entero desde la segunda. Más cerca,
 * relieve.webp ya tendría que ampliarse y se vería borroso.
 */
export const ASOMA = 800
export const PLENO = 560
/** Parte de la pantalla que se prepara alrededor de lo que se ve. */
const ALREDEDOR = 0.15

/** Columnas y filas de huecos en la gráfica. Un móvil necesita como mucho 72; cada hueco ocupa 1,4 MB. */
export const huecos = ({ ancho }: Lienzo) => (ancho < 860 ? { columnas: 8, filas: 10 } : { columnas: 12, filas: 15 })

/** Teselas con tierra que caen en la pantalla, primero las más cercanas al centro. `aire` añade las de alrededor. */
export const enPantalla = (camara: Camara, lienzo: Lienzo, nivel: Nivel, aire = 0): Tesela[] => {
  const { mide, hay, alcanza } = NIVELES[nivel]
  const mira = ojo(camara)
  const en = (x: number, y: number) => suelo(camara, lienzo, { x: x * lienzo.ancho, y: y * lienzo.alto })
  const [a, b, c, d, medio] = [en(-aire, -aire), en(1 + aire, -aire), en(-aire, 1 + aire), en(1 + aire, 1 + aire), en(0.5, 0.5)]
  const salen: (Tesela & { lejos: number })[] = []
  for (let f = Math.max(0, Math.floor(a.z / mide)); f < hay.length && f * mide < c.z; f++) {
    // Lo que se ve es un trapecio, más ancho al fondo: cada fila se mide por su lado norte.
    const t = Math.max(0, (f * mide - a.z) / (c.z - a.z))
    const [x0, x1] = [a.x + (c.x - a.x) * t, b.x + (d.x - b.x) * t]
    for (let col = Math.max(0, Math.floor(x0 / mide)); col < hay[f].length && col * mide < x1; col++) {
      if (hay[f][col] !== '1') continue
      const [x, z] = [(col + 0.5) * mide, (f + 0.5) * mide]
      if (Math.hypot(x - mira.x, mira.y, z - mira.z) > alcanza) continue
      const lejos = Math.hypot(x - medio.x, z - medio.z)
      salen.push({ nivel, c: col, f, ruta: `/mapa/teselas/${nivel}/${col}-${f}.webp`, lejos })
    }
  }
  return salen.sort((p, q) => p.lejos - q.lejos)
}

const toca = ({ nivel, c, f }: Tesela, [x0, z0, x1, z1]: Caja) => {
  const { mide } = NIVELES[nivel]
  return c * mide < x1 && (c + 1) * mide > x0 && f * mide < z1 && (f + 1) * mide > z0
}

/** Las que conviene tener puestas, por orden de urgencia: lo que se ve, su nivel fino y lo que está a punto de verse. */
export const quererTeselas = (camara: Camara, lienzo: Lienzo, elegido: Caja | null, caben: number): Tesela[] => {
  // De lejos solo enseña su dibujo el pueblo elegido.
  if (camara.d >= ASOMA) return elegido ? enPantalla(camara, lienzo, 'media').filter((t) => toca(t, elegido)).slice(0, caben) : []
  const orden = new Map<string, Tesela>()
  for (const aire of [0, ALREDEDOR])
    for (const nivel of ['media', 'fina', 'calle', 'acera'] as const)
      for (const t of enPantalla(camara, lienzo, nivel, aire)) if (!orden.has(t.ruta)) orden.set(t.ruta, t)
  return [...orden.values()].slice(0, caben)
}
