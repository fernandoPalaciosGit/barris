// Geometría de la cámara, sin three ni React, para poder probarla sola.
import type { Caja } from '../pueblos/pueblos.ts'

/** Punto del suelo que se mira y distancia desde la que se mira. */
export type Camara = { x: number; z: number; d: number }
export type Punto = { x: number; y: number }
/** Tamaño del lienzo en píxeles. */
export type Lienzo = { ancho: number; alto: number }
/** Rectángulo de la pantalla que el panel deja libre. */
export type Zona = { x0: number; y0: number; x1: number; y1: number }

export const CAMPO = 32
const TAN = Math.tan((CAMPO / 2) * (Math.PI / 180))
const LEJOS = 3200
export const CERCA = 14
/** Desde aquí la vista ya no se tumba más, para no mirar a través de las montañas. */
const TUMBADA = 120
/** Desde esta parte de la distancia máxima, se está viendo la isla entera. */
export const DE_LEJOS = 0.8
/** Hasta dónde se puede uno alejar, contando en veces la isla entera. En el mar de alrededor están las leyendas. */
export const MAR_ADENTRO = 2.2

const entre = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))

/** De lejos se mira casi desde arriba; al acercarse, la vista se tumba y aparecen las montañas. */
export const inclinacion = (d: number) => {
  const cerca = 1 - entre(Math.log(d / TUMBADA) / Math.log(LEJOS / TUMBADA), 0, 1)
  return (30 + 25 * cerca) * (Math.PI / 180)
}

/** Unidades del mapa que ocupa un píxel de la pantalla en el centro de la vista. */
export const grano = (d: number, { alto }: Lienzo) => (2 * d * TAN) / alto

export const ojo = ({ x, z, d }: Camara) => {
  const t = inclinacion(d)
  return { x, y: d * Math.cos(t), z: z + d * Math.sin(t) }
}

/** Punto del nivel del mar que hay bajo un píxel. */
export const suelo = (camara: Camara, { ancho, alto }: Lienzo, { x, y }: Punto) => {
  const t = inclinacion(camara.d)
  const e = ojo(camara)
  const dx = ((x * 2) / ancho - 1) * TAN * (ancho / alto)
  const dy = (1 - (y * 2) / alto) * TAN
  const baja = Math.cos(t) - dy * Math.sin(t)
  const k = e.y / baja
  return { x: e.x + dx * k, z: e.z - (Math.sin(t) + dy * Math.cos(t)) * k }
}

/** Píxel en el que cae un punto del espacio. */
export const proyectar = (camara: Camara, { ancho, alto }: Lienzo, x: number, y: number, z: number): Punto => {
  const t = inclinacion(camara.d)
  const e = ojo(camara)
  const [vx, vy, vz] = [x - e.x, y - e.y, z - e.z]
  const fondo = -vy * Math.cos(t) - vz * Math.sin(t)
  const sube = vy * Math.sin(t) - vz * Math.cos(t)
  return { x: (vx / (fondo * TAN) / (ancho / alto) + 1) * (ancho / 2), y: (1 - sube / (fondo * TAN)) * (alto / 2) }
}

/** El suelo que estaba bajo `antes` pasa a estar bajo `ahora`: el dedo nunca se separa del sitio que tocó. */
export const llevar = (camara: Camara, lienzo: Lienzo, antes: Punto, ahora: Punto, d = camara.d): Camara => {
  const agarrado = suelo(camara, lienzo, antes)
  const nueva = { ...camara, d }
  const queda = suelo(nueva, lienzo, ahora)
  return { x: camara.x + agarrado.x - queda.x, z: camara.z + agarrado.z - queda.z, d }
}

/** Cámara que centra una caja del suelo en la zona libre y la deja lo más grande posible. */
export const encuadrar = ([x0, z0, x1, z1]: Caja, lienzo: Lienzo, zona: Zona): Camara => {
  const centro = { x: (zona.x0 + zona.x1) / 2, y: (zona.y0 + zona.y1) / 2 }
  const esquinas = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]
  const desde = (d: number): Camara => {
    const c = suelo({ x: 0, z: 0, d }, lienzo, centro)
    return { x: (x0 + x1) / 2 - c.x, z: (z0 + z1) / 2 - c.z, d }
  }
  const cabe = (camara: Camara) =>
    esquinas.every(([x, z]) => {
      const p = proyectar(camara, lienzo, x, 0, z)
      return p.x >= zona.x0 && p.x <= zona.x1 && p.y >= zona.y0 && p.y <= zona.y1
    })
  let [a, b] = [CERCA, 9000]
  for (let i = 0; i < 24; i++) {
    const medio = Math.sqrt(a * b)
    if (cabe(desde(medio))) b = medio
    else a = medio
  }
  return desde(b)
}

const suave = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)

/** Vuelo entre dos vistas. Si están lejos, sube un poco por el camino para no perder el sitio. */
export const vuelo = (a: Camara, b: Camara) => {
  const salto = Math.hypot(b.x - a.x, b.z - a.z) / Math.max(a.d, b.d)
  const cambio = Math.abs(Math.log(b.d / a.d))
  const rodeo = Math.min(0.5, salto * 0.7)
  return {
    duracion: Math.min(1300, 520 + salto * 700 + cambio * 260),
    en: (t: number): Camara => {
      const s = suave(entre(t, 0, 1))
      return {
        x: a.x + (b.x - a.x) * s,
        z: a.z + (b.z - a.z) * s,
        d: a.d * (b.d / a.d) ** s * (1 + rodeo * Math.sin(Math.PI * s)),
      }
    },
  }
}

/** Dos barriadas que se tocan, o casi: de una a otra se pasea, no se vuela. */
export const vecinas = ([a0, b0, a1, b1]: Caja, [c0, d0, c1, d1]: Caja) => a0 <= c1 + 1 && c0 <= a1 + 1 && b0 <= d1 + 1 && d0 <= b1 + 1

/** Al pasar a una vecina, cuánto más lejos o más cerca que su encuadre se puede seguir mirando. */
const HOLGURA = 1.5
const LUPA = 3.5

/**
 * Vista de una barriada vecina que conserva la altura de ahora siempre que se pueda. Si la persona se había acercado a
 * mano, sigue así de cerca, sobre el centro de la nueva, en vez de alejarse hasta que quepa entera.
 */
export const alLado = (actual: Camara, encuadre: Camara, aMano: boolean, [x, z]: [number, number], lienzo: Lienzo, zona: Zona): Camara => {
  const deCerca = aMano && actual.d < encuadre.d
  const d = deCerca ? Math.max(actual.d, encuadre.d / LUPA) : entre(actual.d, encuadre.d, encuadre.d * HOLGURA)
  const medio = { x: (zona.x0 + zona.x1) / 2, y: (zona.y0 + zona.y1) / 2 }
  const [mira, c] = [suelo(encuadre, lienzo, medio), suelo({ x: 0, z: 0, d }, lienzo, medio)]
  return { x: (deCerca ? x : mira.x) - c.x, z: (deCerca ? z : mira.z) - c.z, d }
}

/** Paseo entre vecinas: sin subir por el camino, con arranque y frenada más largos que los del vuelo. */
export const paseo = (a: Camara, b: Camara) => {
  const salto = Math.hypot(b.x - a.x, b.z - a.z) / Math.max(a.d, b.d)
  const cambio = Math.abs(Math.log(b.d / a.d))
  return {
    duracion: Math.min(1500, 750 + salto * 600 + cambio * 300),
    en: (t: number): Camara => {
      const u = entre(t, 0, 1)
      const s = u ** 3 * (u * (u * 6 - 15) + 10)
      return { x: a.x + (b.x - a.x) * s, z: a.z + (b.z - a.z) * s, d: a.d * (b.d / a.d) ** s }
    },
  }
}

/** `entera` es la distancia a la que se ve toda la isla; `lejos`, el tope. */
export type Limites = { caja: Caja; entera: number; lejos: number; lienzo: Lienzo; zona: Zona }

/** La vista permitida más cercana: el centro de la zona libre nunca sale de la caja. */
export const retener = (camara: Camara, { caja: [x0, z0, x1, z1], lejos, lienzo, zona }: Limites): Camara => {
  const d = entre(camara.d, CERCA, lejos)
  const c = suelo({ x: 0, z: 0, d }, lienzo, { x: (zona.x0 + zona.x1) / 2, y: (zona.y0 + zona.y1) / 2 })
  return { x: entre(camara.x + c.x, x0, x1) - c.x, z: entre(camara.z + c.z, z0, z1) - c.z, d }
}

/** Pasado el límite el mapa cede, pero cada vez menos. */
export const ceder = (camara: Camara, limites: Limites): Camara => {
  const tope = retener(camara, limites)
  const goma = (exceso: number, holgura: number) => (exceso * holgura) / (holgura + Math.abs(exceso))
  return {
    x: tope.x + goma(camara.x - tope.x, camara.d * 0.12),
    z: tope.z + goma(camara.z - tope.z, camara.d * 0.12),
    d: tope.d * Math.exp(goma(Math.log(camara.d / tope.d), 0.22)),
  }
}
