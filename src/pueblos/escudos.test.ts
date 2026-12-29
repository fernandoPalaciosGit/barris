import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PUEBLOS } from './pueblos.ts'
import { ESCUDOS } from './escudos.ts'

const CARPETA = 'src/pueblos/escudos'

describe('escudos', () => {
  it('hay un dibujo para cada pueblo, y ninguno de más', () => {
    const ids = PUEBLOS.map(({ id }) => id).sort()
    expect(Object.keys(ESCUDOS).sort()).toEqual(ids)
    expect(readdirSync(CARPETA).filter((f) => f.endsWith('.svg')).sort()).toEqual(ids.map((id) => `${id}.svg`))
  })
  it('cada dibujo se sostiene solo, sin nada de fuera', () => {
    for (const id of Object.keys(ESCUDOS)) {
      const svg = readFileSync(`${CARPETA}/${id}.svg`, 'utf8')
      expect(svg, id).toContain('viewBox="4 2 232 284"')
      expect(svg, id).not.toMatch(/<script|<image|<text|href="http/)
      for (const [, usado] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(svg, `${id}: ${usado}`).toContain(`id="${usado}"`)
    }
  })
})
