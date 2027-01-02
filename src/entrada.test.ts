import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { ENTRADA } from './entrada.ts'

it('la entrada para buscadores nombra las 36 barriadas, cada una con su lema', () => {
  expect(ENTRADA.match(/<li>/g)).toHaveLength(36)
  expect(ENTRADA.match(/<\/strong> \S/g)).toHaveLength(36)
  expect(ENTRADA).not.toMatch(/undefined|Aeroport/)
})

it('la entrada no descubre la búsqueda', () => {
  expect(ENTRADA).not.toMatch(/claude|palabra secreta|código|brújula|inteligencia artificial/i)
})

it('los buscadores pueden guardar la portada, pero no la página de error', () => {
  expect(readFileSync('index.html', 'utf8')).toMatch(/name="robots" content="index, follow/)
  expect(readFileSync('public/404.html', 'utf8')).toMatch(/name="robots" content="noindex"/)
})

it('lo demás que leen los buscadores tampoco descubre la búsqueda', () => {
  for (const archivo of ['index.html', 'public/llms.txt', 'public/manifest.webmanifest'])
    expect(readFileSync(archivo, 'utf8')).not.toMatch(/claude|palabra secreta|palabra de paso|brújula|inteligencia artificial/i)
})
