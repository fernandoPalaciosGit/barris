import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { suelo, type Camara, type Punto } from '../mapa/camara.ts'
import { leerRelieve } from '../mapa/relieve.ts'
import { ocupadas, situar, visibles } from '../mapa/rotulos.ts'
import { PUEBLOS } from '../pueblos/pueblos.ts'
import { areaEn } from './areas.ts'
import { colocar, emparejar, vecinoEn, type Pareja } from './vecinos.ts'

const { buffer, byteOffset, byteLength } = gunzipSync(readFileSync('public/mapa/piezas.bin'))
const { fronteras, piezas } = leerRelieve({ datos: buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer, ids: PUEBLOS.map((p) => p.id) })
const lienzo = { ancho: 390, alto: 844 }

const dentro = (linde: Float32Array, x: number, z: number) => {
  let si = false
  for (let i = 0; i < linde.length; i += 6) {
    const [ax, az, bx, bz] = [linde[i], linde[i + 2], linde[i + 3], linde[i + 5]]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) si = !si
  }
  return si
}
const ver = (camara: Camara, antes: Pareja[] = []) => {
  const areaBajo = (p: Punto) => {
    const { x, z } = suelo(camara, lienzo, p)
    const pieza = piezas.find(({ linde }) => dentro(linde, x, z))
    return pieza ? areaEn(pieza.id, x, z) : null
  }
  const rotulos = situar(camara, lienzo, 1, () => 0)
  const ocupado = ocupadas(rotulos, visibles(rotulos, { d: camara.d, elegido: null, antes: new Set() }), camara.d, null)
  return { ocupado, parejas: emparejar(fronteras, { camara, lienzo, ocupado, areaBajo, antes }) }
}
const MEDIA = { x: 290, z: 420, d: 1050 }

describe('los nombres junto a los límites', () => {
  it('a media altura salen, y cada uno en su lado', () => {
    const { parejas } = ver(MEDIA)
    expect(parejas.length).toBeGreaterThan(0)
    for (const { lados } of parejas) expect(lados[0]).not.toBe(lados[1])
    // Nord está encima de Ponent.
    const norte = ver({ x: 240, z: 340, d: 900 }).parejas.find(({ lados }) => lados.includes('nord') && lados.includes('ponent'))
    expect(norte?.lados).toEqual(['nord', 'ponent'])
  })
  it('no pisan los de las barriadas ni se salen de la pantalla', () => {
    for (const d of [300, 500, 1050, 1600]) {
      for (const x of [200, 290, 380]) {
        const camara = { x, z: 420, d }
        const { ocupado, parejas } = ver(camara)
        for (const { x: px, y: py } of parejas.flatMap((p) => colocar(p, camara, lienzo))) {
          expect(ocupado.some(([x0, y0, x1, y1]) => px > x0 && px < x1 && py > y0 && py < y1)).toBe(false)
          expect(px > 0 && px < lienzo.ancho && py > 84 && py < lienzo.alto).toBe(true)
        }
      }
    }
  })
  it('al arrastrar un poco, se quedan en su sitio', () => {
    const { parejas } = ver(MEDIA)
    const [primera] = ver({ ...MEDIA, x: MEDIA.x + 4 }, parejas).parejas
    expect(primera.sitio).toEqual(parejas[0].sitio)
  })
  it('cada nombre responde en su lado, y lejos de ellos no responde ninguno', () => {
    const { parejas } = ver(MEDIA)
    for (const { id, x, y } of parejas.flatMap((p) => colocar(p, MEDIA, lienzo))) expect(vecinoEn(parejas, MEDIA, lienzo, { x, y })).toBe(id)
    expect(vecinoEn(parejas, MEDIA, lienzo, { x: 5, y: 840 })).toBe(null)
  })
  it('donde no hay límites, no hay nombres', () => {
    expect(ver({ x: 700, z: 560, d: 300 }).parejas).toEqual([])
  })
})
