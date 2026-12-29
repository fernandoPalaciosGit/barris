// @vitest-environment node
import { expect, it } from 'vitest'
import { leerCodigo, normalizar } from './codigo.ts'

it.each(['Sa Garròva', 'SA GARRÒVA', 'sa garròva'])('acepta %s sin mirar mayúsculas', (codigo) => {
  expect(leerCodigo({ codigo })).toBe(normalizar('Sa Garròva'))
})

it.each([null, 'texto', {}, { codigo: 7 }])('un cuerpo sin palabra (%j) la deja vacía', (cuerpo) => {
  expect(leerCodigo(cuerpo)).toBe('')
})
