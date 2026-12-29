import { describe, expect, it } from 'vitest'
import { encuadrar } from '../mapa/camara.ts'
import { pueblo, PUEBLOS } from '../pueblos/pueblos.ts'
import { nucleosVisibles, rotularNucleos, visibles, enPlano } from '../mapa/rotulos.ts'
import { entreZonas } from '../mapa/Nucleos.ts'
import { centroDe, esCabeza, nucleosDe } from './nucleos.ts'

const lienzo = { ancho: 390, alto: 844 }

describe('núcleos', () => {
  it('cada barriada tiene sus zonas, dentro de ella y sin nombres repetidos', async () => {
    for (const { id, zonas, caja: [x0, z0, x1, z1] } of PUEBLOS) {
      const lista = await nucleosDe(id)
      expect(lista.map((n) => n.nombre).sort(), id).toEqual([...zonas].sort())
      expect(new Set(rotularNucleos(id, lista).map((n) => n.nombre)).size, id).toBe(lista.length)
      for (const n of lista) {
        const { x, z } = centroDe(n)
        expect(x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1, `${id} ${n.nombre}`).toBe(true)
      }
    }
  })

  it('la zona que da nombre a la barriada va primero, si la hay', async () => {
    const cabezas = async (id: string) => rotularNucleos(id, await nucleosDe(id)).filter((n) => n.cabeza).map((n) => n.nombre)
    expect(await cabezas('son-gotleu')).toEqual(['Son Gotleu'])
    // Sus zonas llevan artículo: «el Sindicat», «el Mercat» y «la Missió».
    expect((await nucleosDe('sindicat-mercat-i-missio')).some((n) => esCabeza('sindicat-mercat-i-missio', n))).toBe(false)
  })

  it('entre dos zonas hay una sola linde, y una zona sola no tiene ninguna', async () => {
    for (const { id, zonas } of PUEBLOS) {
      const lados = entreZonas(await nucleosDe(id))
      if (zonas.length > 1) expect(lados.length, id).toBeGreaterThan(0)
      else expect(lados, id).toEqual([])
    }
  })

  it('al acercarse caben más nombres, y sustituyen al rótulo de la barriada', async () => {
    const rotulos = rotularNucleos('el-viver-i-son-cladera', await nucleosDe('el-viver-i-son-cladera'))
    const { d } = encuadrar(pueblo('el-viver-i-son-cladera').caja, lienzo, { x0: 24, y0: 100, x1: 366, y1: 400 })
    const cuantos = (d: number) => nucleosVisibles(rotulos, d, lienzo, 0).vistos.filter(Boolean).length
    expect(cuantos(d)).toBeGreaterThan(0)
    expect(cuantos(d / 3)).toBeGreaterThan(cuantos(d))
    const { puestas } = nucleosVisibles(rotulos, d, lienzo, 0)
    expect(visibles(enPlano(d, lienzo, () => 0), { d, elegido: 'el-viver-i-son-cladera', antes: new Set(), nucleos: puestas }).has('el-viver-i-son-cladera')).toBe(false)
  })
})
