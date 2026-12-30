// @vitest-environment node
import { expect, it } from 'vitest'
import { lugarEn } from '../src/consulta/respuesta.ts'
import { enTexto, equivale, tituloTraducido } from './traducir.ts'

const original = '## El pou\nCerca de [[Sant Joan]], de 1.200 m.[1][2]\n- Dónde: Es Pou (39.6401, 3.0112)[1]\n- Vigencia: todo el año'
const buena = '## The well\nNear [[Sant Joan]], 1,200 m.[2][1]\n\n- Dónde: Es Pou (39.6401, 3.0112)[1]\n- Vigencia: all year'

it('acepta una traducción que la web sabe leer', () => {
  expect(equivale(original, buena)).toBe(true)
})
it.each([
  ['una etiqueta traducida', buena.replace('Dónde', 'Where')],
  ['un pueblo cambiado', buena.replace('Sant Joan', 'Saint John')],
  ['una cita perdida', buena.replace('[2]', '')],
  ['unas coordenadas tocadas', buena.replace('39.6401', '39.6410')],
  ['un comentario delante', `Here it is:\n${buena}`],
])('rechaza %s', (_, mala) => expect(equivale(original, mala)).toBe(false))

it('detecta un título sin traducir', () => {
  const largo = '## La cala por donde entró la fiesta\nTexto'
  expect(tituloTraducido(largo, '## La cala por donde entró la fiesta\nText', 'es', 'en')).toBe(false)
  expect(tituloTraducido(largo, '## The cove where the feast came in\nText', 'es', 'en')).toBe(true)
  expect(tituloTraducido(largo, largo, 'es', 'ca')).toBe(true)
  expect(tituloTraducido('## Es Pou de Ternelles\nTexto', '## Es Pou de Ternelles\nText', 'es', 'en')).toBe(true)
})

it('numera las citas guardadas', () => {
  const cita = { tipo: 'cita', url: 'https://a.es', titulo: 'A', fragmento: 'f' } as const
  expect(enTexto([{ tipo: 'texto', texto: '## U\nDato' }, cita, { tipo: 'texto', texto: '.' }])).toEqual({ texto: '## U\nDato[1].', fuentes: [{ url: 'https://a.es', titulo: 'A' }] })
})
it('solo enlaza coordenadas de Mallorca', () => {
  expect(lugarEn(original)).toEqual([39.6401, 3.0112])
  expect(lugarEn('Está en 41.3870, 2.1700')).toBeNull()
  expect(lugarEn('A 3,5 km')).toBeNull()
})
