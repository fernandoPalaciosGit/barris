import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { ShapeUtils, Vector2 } from 'three'
import { describe, expect, it } from 'vitest'
import { CELDA, puntos, rutaCelda, tintaTejado, type Celda } from './celda.ts'
import { esquina, levantar } from './levantar.ts'
import datos from './teselas.json'
import { PUEBLOS } from '../pueblos/pueblos.ts'

const abrir = (c: number, f: number): Celda => JSON.parse(gunzipSync(readFileSync(`public${rutaCelda(c, f)}`)).toString())
const enVector = (p: [number, number][]) => p.map(([x, y]) => new Vector2(x, y))
const cortar = (contorno: [number, number][], huecos: [number, number][][]) => ShapeUtils.triangulateShape(enVector(contorno), huecos.map(enVector))

describe('celdas', () => {
  it('hay una por cada tesela fina: las de cerca se dibujan con ella', () => {
    const faltan = datos.fina.flatMap((fila, f) => [...fila].flatMap((hay, c) => (hay === '1' && !existsSync(`public${rutaCelda(c, f)}`) ? [`${c}-${f}`] : [])))
    // Un contorno puede rozar una celda sin tierra: ahí queda la tesela fina.
    expect(faltan.length, faltan.join()).toBeLessThan(8)
  })
  it('los puntos se guardan como saltos', () => {
    expect(puntos([200, 400, 100, 0, 0, -200])).toEqual([[1, 2], [1.5, 2], [1.5, 1]])
  })
  it('el color de un tejado queda siempre en la paleta', () => {
    for (const color of [0, 0x000001, 0xffffff, 0xff0000, 0x0000ff]) for (const n of tintaTejado(color, 1)) expect(n >= 70 && n <= 246).toBe(true)
  })
})

describe('edificios', () => {
  const [c, f] = [12, 17]
  const celda = abrir(c, f)
  const bloques = levantar(celda, esquina(c, f), cortar)
  it('cada uno va con su pieza y ninguno queda fuera de su celda y los alrededores', () => {
    for (const { pieza, posiciones, indices } of bloques) {
      expect(PUEBLOS[pieza]).toBeDefined()
      expect(Math.max(...indices)).toBeLessThan(posiciones.length / 4)
      for (let i = 0; i < posiciones.length; i += 4) {
        expect(Math.abs(posiciones[i] - (c + 0.5) * CELDA)).toBeLessThan(CELDA)
        expect(Math.abs(posiciones[i + 2] - (f + 0.5) * CELDA)).toBeLessThan(CELDA)
      }
    }
  })
  it('las paredes llevan un número entero de ventanas y los tejados, ninguna', () => {
    for (const { fachada, posiciones, indices } of bloques) {
      for (let i = 0; i < fachada.length; i += 2) expect(Number.isInteger(fachada[i])).toBe(true)
      // Todos los tejados miran hacia arriba.
      for (let i = 0; i < indices.length; i += 3) {
        const [p, q, r] = [indices[i], indices[i + 1], indices[i + 2]]
        if (fachada[p * 2] !== -1) continue
        const [ax, az, bx, bz, cx, cz] = [p, q, r].flatMap((n) => [posiciones[n * 4], posiciones[n * 4 + 2]])
        expect((bx - ax) * (cz - az) - (bz - az) * (cx - ax)).toBeLessThanOrEqual(1e-4)
      }
    }
  })
  it('las alturas de la Seu bajan de la nave a los laterales', () => {
    const alturas = celda.e.filter(([, , base, , , clase]) => clase === 3 && !base).map(([, , , alto]) => alto)
    expect(Math.max(...alturas)).toBeGreaterThan(400)
    expect(new Set(alturas).size).toBeGreaterThan(4)
  })
})
