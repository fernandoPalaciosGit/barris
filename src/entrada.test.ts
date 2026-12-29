import { expect, it } from 'vitest'
import { ENTRADA } from './entrada.ts'

it('la entrada para buscadores nombra los 53 pueblos con su lema', () => {
  expect(ENTRADA.match(/<li>/g)).toHaveLength(53)
  expect(ENTRADA).not.toMatch(/undefined|<\/strong> <\/li>/)
})

it('la entrada no descubre la búsqueda', () => {
  expect(ENTRADA).not.toMatch(/claude|palabra secreta|código|brújula|inteligencia artificial/i)
})
