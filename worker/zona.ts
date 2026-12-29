import mapa from '../src/pueblos/pueblos.json' with { type: 'json' }

// Origen y escala con que scripts/generar-mapa.mjs pasa de grados a unidades del mapa.
const X0 = 2.303657654
const Y0 = -43.660919313
const ESCALA = 851.913998631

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

/**
 * Contorno del término en grados, cerrado y en sentido antihorario, que es como lo pide GBIF.
 * Viene de la silueta, un trazo simplificado: en los límites puede desviarse unos cientos de metros.
 */
export const contorno = (pueblo: string): [lon: number, lat: number][] => {
  const { silueta, caja } = mapa.pueblos.find((p) => p.nombre === pueblo)!
  const [x0, y0, x1, y1] = caja
  // La silueta ocupa un cuadro de 40×40, centrada en su lado corto.
  const k = 40 / Math.max(x1 - x0, y1 - y0)
  const [mx, my] = [(40 - (x1 - x0) * k) / 2, (40 - (y1 - y0) * k) / 2]
  const anillo = silueta
    .slice(1, -1)
    .split('L')
    .map((punto) => punto.split(' ').map(Number))
    .map(([x, y]) => aGrados([(x - mx) / k + x0, (y - my) / k + y0]))
  const orientado = areaConSigno(anillo) > 0 ? anillo : anillo.toReversed()
  return [...orientado, orientado[0]]
}
