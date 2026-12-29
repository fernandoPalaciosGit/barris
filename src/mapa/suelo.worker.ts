// Dibuja el suelo de cerca y levanta la ciudad a partir de las celdas. Va aparte para no parar el gesto.
import { ShapeUtils, Vector2 } from 'three'
import { abrir, CELDA, rutaCelda, type Celda } from './celda.ts'
import type { Entrega } from './cortes.worker.ts'
import { dibujar } from './dibujo.ts'
import { esquina, levantar, type Bloque } from './levantar.ts'

/** Una tesela: dónde empieza y cuánto mide, en unidades del mapa. */
export type PedidoSuelo = { ruta: string; x: number; z: number; mide: number; lado: number; margen: number; niveles: number }
/** Los edificios y los árboles de una celda. */
export type PedidoCiudad = { celda: string; c: number; f: number }
export type EntregaCiudad = { celda: string; bloques: Bloque[] | null }

/** Celdas que se recuerdan abiertas: cada una da varias teselas. */
const RECUERDA = 12
const abiertas = new Map<string, Promise<Celda>>()
const traer = (c: number, f: number) => {
  const ruta = rutaCelda(c, f)
  const celda = abiertas.get(ruta) ?? fetch(ruta).then(abrir)
  celda.catch(() => abiertas.delete(ruta))
  // La más usada pasa al final; sale la primera.
  abiertas.delete(ruta)
  abiertas.set(ruta, celda)
  if (abiertas.size > RECUERDA) abiertas.delete(abiertas.keys().next().value!)
  return celda
}

const pintar = async ({ ruta, x, z, mide, lado, margen, niveles }: PedidoSuelo) => {
  const [c, f] = [Math.floor(x / CELDA), Math.floor(z / CELDA)]
  const celda = await traer(c, f)
  const lienzos = Array.from({ length: niveles }, (_, i) => new OffscreenCanvas(lado >> i, lado >> i))
  const g = lienzos[0].getContext('2d', { alpha: false })!
  const k = (lado - margen * 2) / mide
  const [ox, oz] = [x - c * CELDA, z - f * CELDA]
  g.setTransform(k, 0, 0, k, margen - ox * k, margen - oz * k)
  const aire = margen / k
  dibujar(g, celda, k / 25, esquina(c, f), [ox - aire, oz - aire, ox + mide + aire, oz + mide + aire])
  for (let i = 1; i < niveles; i++) {
    const menor = lienzos[i].getContext('2d', { alpha: false })!
    menor.imageSmoothingQuality = 'high'
    menor.drawImage(lienzos[i - 1], 0, 0, lado >> i, lado >> i)
  }
  const trozos = lienzos.map((l) => l.transferToImageBitmap())
  postMessage({ ruta, trozos } satisfies Entrega, { transfer: trozos })
}

const enVector = (p: [number, number][]) => p.map(([x, y]) => new Vector2(x, y))
const alzar = async ({ celda, c, f }: PedidoCiudad) => {
  const bloques = levantar(await traer(c, f), esquina(c, f), (contorno, huecos) => ShapeUtils.triangulateShape(enVector(contorno), huecos.map(enVector)))
  const transfer = bloques.flatMap((b) => [b.posiciones, b.fachada, b.tinta, b.indices, b.arboles, b.tonos].map((a) => a.buffer))
  postMessage({ celda, bloques } satisfies EntregaCiudad, { transfer })
}

addEventListener('message', ({ data }: MessageEvent<PedidoSuelo | PedidoCiudad>) => {
  if ('celda' in data) alzar(data).catch(() => postMessage({ celda: data.celda, bloques: null } satisfies EntregaCiudad))
  else pintar(data).catch(() => postMessage({ ruta: data.ruta, trozos: null } satisfies Entrega))
})
