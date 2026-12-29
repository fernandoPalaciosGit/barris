import mapa from '../src/pueblos/pueblos.json' with { type: 'json' }

// Origen y escala con que scripts/marco.mjs pasa de grados a unidades del mapa.
const X0 = 2.5604
const Y0 = -43.27003355
const ESCALA = 3450
/** Puntos que caben en una petición a GBIF, que va en la dirección. */
const MAX_PUNTOS = 70

const aGrados = ([x, y]: number[]): [lon: number, lat: number] => {
  const mercator = (-(y / ESCALA + Y0) * Math.PI) / 180
  const lat = (Math.atan(Math.exp(mercator)) * 360) / Math.PI - 90
  return [Number((x / ESCALA + X0).toFixed(5)), Number(lat.toFixed(5))]
}

const areaConSigno = (anillo: number[][]) =>
  anillo.reduce((suma, [ax, ay], i) => {
    const [bx, by] = anillo[(i + 1) % anillo.length]
    return suma + (ax * by - bx * ay) / 2
  }, 0)

const giro = (a: number[], b: number[], c: number[]) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
const seCortan = (a: number[], b: number[], c: number[], d: number[]) => giro(a, b, c) * giro(a, b, d) <= 0 && giro(c, d, a) * giro(c, d, b) <= 0

/** Si el lado que sale del punto `i` toca a otro que no sea su vecino. */
const cruza = (puntos: number[][], i: number) => {
  const n = puntos.length
  const en = (k: number) => puntos[(k + n) % n]
  if (String(en(i)) === String(en(i + 1)) || String(en(i)) === String(en(i + 2)) || String(en(i - 1)) === String(en(i + 1))) return true
  return puntos.some((p, k) => {
    const pasos = (k - i + n) % n
    return pasos > 1 && pasos < n - 1 && seCortan(en(i), en(i + 1), p, en(k + 1))
  })
}

/**
 * Quita, uno a uno, los puntos que menos cambian el contorno. Primero los que lo cruzan consigo mismo, que salen
 * del redondeo de la silueta: GBIF no admite un contorno así, y tampoco puede aparecer uno al aligerar.
 */
const aligerar = (anillo: number[][]) => {
  let puntos = anillo
  for (;;) {
    const cruzados = puntos.map((_, i) => cruza(puntos, i))
    const enredado = cruzados.includes(true)
    if (!enredado && puntos.length <= MAX_PUNTOS) return puntos
    const n = puntos.length
    const candidatos = puntos
      .map((p, i) => ({ i, peso: Math.abs(areaConSigno([puntos.at(i - 1)!, p, puntos[(i + 1) % n]])) }))
      .filter(({ i }) => !enredado || cruzados[i] || cruzados[(i - 1 + n) % n])
      .sort((a, b) => a.peso - b.peso)
      .map(({ i }) => ({ i, sin: puntos.toSpliced(i, 1) }))
    const limpio = enredado ? candidatos[0] : candidatos.find(({ i, sin }) => !cruza(sin, (i - 1 + sin.length) % sin.length))
    puntos = (limpio ?? candidatos[0]).sin
  }
}

/**
 * Contorno de la barriada en grados, cerrado y en sentido antihorario, que es como lo pide GBIF.
 * Viene de la silueta, un trazo simplificado: en los límites puede desviarse unas decenas de metros.
 */
export const contorno = (pueblo: string): [lon: number, lat: number][] => {
  const { silueta, caja } = mapa.pueblos.find((p) => p.nombre === pueblo)!
  const [x0, y0, x1, y1] = caja
  // La silueta ocupa un cuadro de 40×40, centrada en su lado corto.
  const k = 40 / Math.max(x1 - x0, y1 - y0)
  const [mx, my] = [(40 - (x1 - x0) * k) / 2, (40 - (y1 - y0) * k) / 2]
  const anillo = aligerar(
    silueta
      .slice(1, -1)
      .split('L')
      .map((punto) => punto.split(' ').map(Number)),
  )
    .map(([x, y]) => aGrados([(x - mx) / k + x0, (y - my) / k + y0]))
  const orientado = areaConSigno(anillo) > 0 ? anillo : anillo.toReversed()
  return [...orientado, orientado[0]]
}

export const dentro = (anillo: [lon: number, lat: number][], [x, y]: [lon: number, lat: number]) =>
  anillo.slice(1).reduce((si, [bx, by], i) => {
    const [ax, ay] = anillo[i]
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !si : si
  }, false)
