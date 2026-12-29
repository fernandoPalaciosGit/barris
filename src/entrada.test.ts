import { expect, it } from 'vitest'
import { ENTRADA } from './entrada.ts'

it('la entrada para buscadores nombra las 36 barriadas', () => {
  expect(ENTRADA.match(/<li>/g)).toHaveLength(36)
  expect(ENTRADA).not.toMatch(/undefined|<li><\/li>|Aeroport/)
})

it('la entrada no descubre la búsqueda', () => {
  expect(ENTRADA).not.toMatch(/claude|palabra secreta|código|brújula|inteligencia artificial/i)
})
