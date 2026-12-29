import { describe, expect, it } from 'vitest'
import { encuadrar } from '../mapa/camara.ts'
import { pueblo, PUEBLOS } from '../pueblos/pueblos.ts'
import { nucleosVisibles, rotularNucleos, visibles, enPlano } from '../mapa/rotulos.ts'
import { centroDe, esCabeza, nucleosDe } from './nucleos.ts'

const lienzo = { ancho: 390, alto: 844 }

describe('núcleos', () => {
  it('cada municipio tiene los suyos, dentro de su término y sin nombres repetidos', async () => {
    for (const { id, caja: [x0, z0, x1, z1] } of PUEBLOS) {
      const lista = await nucleosDe(id)
      expect(lista.length, id).toBeGreaterThan(0)
      expect(new Set(rotularNucleos(id, lista).map((n) => n.nombre)).size, id).toBe(lista.length)
      for (const n of lista) {
        const { x, z } = centroDe(n)
        expect(x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1, `${id} ${n.nombre}`).toBe(true)
      }
    }
  })

  it('Pòrtol es de Marratxí, y ningún núcleo se llama como el municipio', async () => {
    const lista = await nucleosDe('07036')
    expect(pueblo('07036').nombre).toBe('Marratxí')
    expect(lista.map((n) => n.nombre)).toContain('Pòrtol')
    expect(lista.some((n) => esCabeza('07036', n))).toBe(false)
  })

  it('al acercarse caben más nombres, y sustituyen al rótulo del municipio', async () => {
    const rotulos = rotularNucleos('07036', await nucleosDe('07036'))
    const { d } = encuadrar(pueblo('07036').caja, lienzo, { x0: 24, y0: 100, x1: 366, y1: 400 })
    const cuantos = (d: number) => nucleosVisibles(rotulos, d, lienzo, 0).vistos.filter(Boolean).length
    expect(cuantos(d)).toBeGreaterThan(3)
    expect(cuantos(d / 3)).toBeGreaterThan(cuantos(d))
    const { puestas } = nucleosVisibles(rotulos, d, lienzo, 0)
    expect(visibles(enPlano(d, lienzo, () => 0), { d, elegido: '07036', antes: new Set(), nucleos: puestas }).has('07036')).toBe(false)
  })
})
