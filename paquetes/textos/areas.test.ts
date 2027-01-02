import { expect, it } from 'vitest'
import { FUENTES_AREAS, TEXTOS_AREAS, type IdArea } from './areas.ts'
import { IDIOMAS } from './index.ts'

const cifras = (texto: string) => texto.match(/\d+/g)?.sort() ?? []
const IDS = Object.keys(TEXTOS_AREAS.es) as IdArea[]

it.each(IDIOMAS)('%s las cuenta todas, con las mismas cifras', (idioma) => {
  expect(Object.keys(TEXTOS_AREAS[idioma]).sort()).toEqual([...IDS].sort())
  for (const id of IDS) {
    const texto = TEXTOS_AREAS[idioma][id]
    expect(texto.trim(), id).not.toBe('')
    expect(cifras(texto), id).toEqual(cifras(TEXTOS_AREAS.es[id]))
    // Más corto que una leyenda: el mapa tiene que seguir a la vista.
    expect(texto.length, id).toBeLessThan(220)
  }
})
it('cada una dice de dónde sale', () => {
  for (const id of IDS) expect(FUENTES_AREAS[id].length, id).toBeGreaterThan(0)
})
