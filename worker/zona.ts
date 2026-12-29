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
  return [Number((x / ESCALA + X0).toFixed(4)), Number(lat.toFixed(4))]
}

const areaConSigno = (anillo: number[][]) =>
  anillo.reduce((suma, [ax, ay], i) => {
    const [bx, by] = anillo[(i + 1) % anillo.length]
    return suma + (ax * by - bx * ay) / 2
  }, 0)

/** Quita, uno a uno, los puntos que menos cambian el contorno. */
const aligerar = (anillo: number[][]) => {
  const puntos = [...anillo]
  while (puntos.length > MAX_PUNTOS) {
    const peso = puntos.map((p, i) => Math.abs(areaConSigno([puntos.at(i - 1)!, p, puntos[(i + 1) % puntos.length]])))
    puntos.splice(peso.indexOf(Math.min(...peso)), 1)
  }
  return puntos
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
