import { describe, expect, it } from 'vitest'
import { IDIOMAS } from './index.ts'
import { FUENTES_LEYENDAS, TEXTOS_LEYENDAS, type IdLeyenda } from './leyendas.ts'

const cifras = (texto: string) => texto.match(/\d+/g)?.sort() ?? []
const IDS = Object.keys(TEXTOS_LEYENDAS.es.leyendas) as IdLeyenda[]

describe('leyendas del mar', () => {
  it.each(IDIOMAS)('%s las cuenta todas, con las mismas cifras', (idioma) => {
    const { leyendas, vientos, roqueta } = TEXTOS_LEYENDAS[idioma]
    expect(Object.keys(leyendas).sort()).toEqual([...IDS].sort())
    for (const id of IDS) {
      expect(leyendas[id].titulo.trim()).not.toBe('')
      expect(cifras(leyendas[id].texto), id).toEqual(cifras(TEXTOS_LEYENDAS.es.leyendas[id].texto))
      // Más largo no cabe en el pergamino de un móvil pequeño.
      expect(leyendas[id].texto.length, id).toBeLessThan(330)
    }
    expect(leyendas.rosa.texto).toContain('{viento}')
    expect(vientos).toHaveLength(8)
    expect(roqueta.trim()).not.toBe('')
  })
  it('cada una dice de dónde sale', () => {
    for (const id of IDS) expect(FUENTES_LEYENDAS[id].length, id).toBeGreaterThan(0)
  })
})
