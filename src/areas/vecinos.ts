import type { IdArea } from '@pobles/textos/areas'
import { proyectar, type Camara, type Lienzo, type Punto } from '../mapa/camara.ts'
import { AREAS } from './areas.ts'

/** Dos distritos que se tocan, con su nombre a cada lado del límite, como en los mapas antiguos. */
export type Pareja = {
  /** Punto del límite, en unidades del mapa. */
  sitio: [x: number, y: number, z: number]
  /** Lo que el límite gira en la pantalla, para leer siempre de izquierda a derecha. */
  giro: number
  /** Píxeles del límite al centro de cada nombre. */
  aparte: number
  /** El de encima del límite y el de debajo; si baja a plomo, el de la derecha y el de la izquierda. */
  lados: [IdArea, IdArea]
}
export type Recuadro = [x0: number, y0: number, x1: number, y1: number]

/** Hasta qué distancia se escriben, en veces el mapa entero: más lejos no caben entre los nombres de las barriadas. */
export const HASTA = 0.42
/** Cuánto puede cambiar el zoom, en logaritmo, sin que se queden descolocados. */
export const AGUANTA = 0.15
const CUANTAS = 2
/** Medidas de .vecinos span en areas.css. */
const LETRA = 14
const POR_LETRA = 8.6
/** Píxeles de límite, a cada lado, sobre los que se apoya un nombre. */
const APOYO = 40
/** Lo que puede separarse el límite de una recta bajo los nombres. */
const TORCIDO = 12
/** Lo que se apartan las parejas entre sí. */
const SEPARA = 170
/** Borde de la pantalla sin nombres: arriba y abajo están los botones. */
const MARGEN = { lado: 10, arriba: 84, abajo: 30 }

const ROTULOS = new Map(AREAS.map(({ id, rotulo }) => [id, rotulo]))
const ancho = (id: IdArea) => ROTULOS.get(id)!.length * POR_LETRA

/** Dónde caen los dos nombres de una pareja. */
export const colocar = ({ sitio, giro, aparte, lados }: Pareja, camara: Camara, lienzo: Lienzo) => {
  const p = proyectar(camara, lienzo, ...sitio)
  return lados.map((id, i) => {
    const s = i ? aparte : -aparte
    return { id, x: p.x - Math.sin(giro) * s, y: p.y + Math.cos(giro) * s, giro }
  })
}
type Puesto = ReturnType<typeof colocar>[number]

/** Un nombre girado, en cuatro trozos rectos: su recuadro entero ocuparía mucho de más. */
const trozos = ({ id, x, y, giro }: Puesto): Recuadro[] =>
  [-3, -1, 1, 3].map((n) => {
    const [dx, dy] = [(Math.cos(giro) * n * ancho(id)) / 8, (Math.sin(giro) * n * ancho(id)) / 8]
    const [medioX, medioY] = [Math.abs(Math.cos(giro) * ancho(id)) / 8, Math.abs(Math.sin(giro) * ancho(id)) / 8]
    return [x + dx - medioX - LETRA / 2, y + dy - medioY - LETRA / 2, x + dx + medioX + LETRA / 2, y + dy + medioY + LETRA / 2]
  })
/** Lo que ocupan en la pantalla los nombres de unas parejas. */
export const ocupan = (parejas: Pareja[], camara: Camara, lienzo: Lienzo) => parejas.flatMap((p) => colocar(p, camara, lienzo).flatMap(trozos))
const pisa = (a: Recuadro, b: Recuadro) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

type Vista = {
  camara: Camara
  lienzo: Lienzo
  /** Lo que ya está escrito en la pantalla. */
  ocupado: Recuadro[]
  /** El distrito que hay bajo un punto de la pantalla. */
  areaBajo: (punto: Punto) => IdArea | null
  /** Las de antes se quedan donde estaban si siguen cabiendo. */
  antes: Pareja[]
}

/** Dónde escribir los nombres para que no pisen nada. `fronteras` lleva seis números por tramo: x, y, z de cada extremo. */
export const emparejar = (fronteras: ArrayLike<number>, { camara, lienzo, ocupado, areaBajo, antes }: Vista): Pareja[] => {
  const cabe = (puesto: Puesto) =>
    trozos(puesto).every(
      (t) => t[0] > MARGEN.lado && t[2] < lienzo.ancho - MARGEN.lado && t[1] > MARGEN.arriba && t[3] < lienzo.alto - MARGEN.abajo && !ocupado.some((o) => pisa(t, o)),
    )
  const puntos: (Punto & { sitio: [number, number, number] })[] = []
  for (let i = 0; i < fronteras.length; i += 6) {
    const sitio: [number, number, number] = [0, 1, 2].map((n) => (fronteras[i + n] + fronteras[i + n + 3]) / 2) as [number, number, number]
    const p = proyectar(camara, lienzo, ...sitio)
    if (p.x > -APOYO && p.x < lienzo.ancho + APOYO && p.y > 0 && p.y < lienzo.alto + APOYO) puntos.push({ ...p, sitio })
  }
  const nuevas = puntos.flatMap((q) => {
    const cerca = puntos.filter((p) => Math.hypot(p.x - q.x, p.y - q.y) < APOYO)
    const media = (de: (p: (typeof puntos)[number]) => number) => cerca.reduce((s, p) => s + de(p), 0) / cerca.length
    const [mx, my] = [media((p) => p.x), media((p) => p.y)]
    const [xx, yy, xy] = [media((p) => (p.x - mx) ** 2), media((p) => (p.y - my) ** 2), media((p) => (p.x - mx) * (p.y - my))]
    const giro = Math.atan2(2 * xy, xx - yy) / 2
    const torcido = Math.max(...cerca.map((p) => Math.abs((p.y - my) * Math.cos(giro) - (p.x - mx) * Math.sin(giro))))
    // Sin límite a los dos lados no hay en qué apoyarse, y muy torcido no se sabe de quién es cada nombre.
    const largo = cerca.map((p) => (p.x - mx) * Math.cos(giro) + (p.y - my) * Math.sin(giro))
    if (torcido > TORCIDO || Math.max(...largo) < APOYO / 2 || Math.min(...largo) > -APOYO / 2) return []
    const sitio = [0, 1, 2].map((n) => media((p) => p.sitio[n])) as Pareja['sitio']
    const pena = torcido * 4 + Math.abs(giro) * 30 + Math.hypot(mx - lienzo.ancho / 2, my - lienzo.alto * 0.4) * 0.15
    return [{ sitio, giro, aparte: torcido + LETRA * 0.9, pena }]
  })
  const elegidas: Pareja[] = []
  for (const { sitio, giro, aparte } of [...antes, ...nuevas.sort((a, b) => a.pena - b.pena)]) {
    if (elegidas.length === CUANTAS) break
    const p = proyectar(camara, lienzo, ...sitio)
    if (elegidas.some((e) => Math.hypot(proyectar(camara, lienzo, ...e.sitio).x - p.x, proyectar(camara, lienzo, ...e.sitio).y - p.y) < SEPARA)) continue
    const lado = (s: number) => areaBajo({ x: p.x - Math.sin(giro) * s, y: p.y + Math.cos(giro) * s })
    // Primero lo barato: mirar qué hay debajo recorre las piezas.
    const corta: Puesto[] = [-aparte, aparte].map((s) => ({ id: 'nord', x: p.x - Math.sin(giro) * s, y: p.y + Math.cos(giro) * s, giro }))
    if (!corta.every(cabe)) continue
    const [uno, otro] = [lado(-aparte), lado(aparte)]
    if (!uno || !otro || uno === otro) continue
    const pareja: Pareja = { sitio, giro, aparte, lados: [uno, otro] }
    if (elegidas.some(({ lados }) => lados.includes(uno) && lados.includes(otro)) || !colocar(pareja, camara, lienzo).every(cabe)) continue
    elegidas.push(pareja)
  }
  return elegidas
}

/** Lo que el dedo puede pasarse de un nombre. */
const HOLGURA = 9
/** El distrito cuyo nombre está bajo el dedo. Nunca llega al otro lado del límite. */
export const vecinoEn = (parejas: Pareja[], camara: Camara, lienzo: Lienzo, { x, y }: Punto): IdArea | null => {
  for (const pareja of parejas) {
    for (const [i, { id, x: cx, y: cy, giro }] of colocar(pareja, camara, lienzo).entries()) {
      const [dx, dy] = [x - cx, y - cy]
      const fuera = (dy * Math.cos(giro) - dx * Math.sin(giro)) * (i ? 1 : -1)
      const suAncho = Math.abs(dx * Math.cos(giro) + dy * Math.sin(giro)) < ancho(id) / 2 + HOLGURA
      if (suAncho && fuera > -pareja.aparte && fuera < LETRA / 2 + HOLGURA) return id
    }
  }
  return null
}
