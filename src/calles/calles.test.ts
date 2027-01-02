import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { proyectar } from '../mapa/camara.ts'
import { aMapa, METROS } from '../ubicacion/tierra.ts'
import { abreviar, calleEn, colocar, leer, type Calle, type Puesto } from './calles.ts'

const calles = leer(JSON.parse(gunzipSync(readFileSync('public/mapa/calles.bin')).toString()))
const lienzo = { ancho: 390, alto: 844 }
const en = (d: number, antes = new Map<Calle, Puesto>(), corre = 0) => {
  const { x, z } = aMapa(2.6502, 39.5716)
  return colocar(calles, { camara: { x: x + corre, z: z + d * 0.1, d }, lienzo, antes, ocupado: [], alto: () => 0, caben: 27 })
}

it('dice la calle en la que se está', () => {
  // Jaume III, el Born y Sant Miquel, en mitad de la calle.
  expect(calleEn(calles, aMapa(2.64429, 39.57203), null)).toMatch(/Jaume III/)
  expect(calleEn(calles, aMapa(2.64703, 39.57093), null)).toMatch(/Born/)
  // En la bahía no hay ninguna.
  expect(calleEn(calles, aMapa(2.64, 39.55), null)).toBeNull()
})

it('en un cruce no cambia de nombre por unos metros', () => {
  const dos = leer([['Carrer A', 3, [0, 0, 500, 0]], ['Carrer B', 3, [250, -250, 0, 500]]])
  const cerca = { x: 5 + 2 / METROS, z: 4 / METROS }
  expect(calleEn(dos, cerca, null)).toBe('Carrer B')
  expect(calleEn(dos, cerca, 'Carrer A')).toBe('Carrer A')
  expect(calleEn(dos, { x: 5, z: 12 / METROS }, 'Carrer A')).toBe('Carrer B')
})

it('de lejos no hay nombres; al acercarse asoman primero las avenidas', () => {
  expect(en(300).size).toBe(0)
  const lejos = [...en(180).keys()]
  expect(lejos.length).toBeGreaterThan(0)
  expect(lejos.every(({ rango }) => rango <= 1)).toBe(true)
  expect(en(60).size).toBeGreaterThan(8)
})

it('al arrastrar, los que siguen a la vista no cambian de sitio', () => {
  const antes = en(60)
  const despues = en(60, antes, 1)
  const quedan = [...antes].filter(([calle]) => despues.has(calle))
  expect(quedan.length).toBeGreaterThan(antes.size * 0.7)
  // Solo se muda el que ya no cabe donde estaba.
  expect(quedan.filter(([calle, p]) => despues.get(calle)!.s === p.s).length).toBeGreaterThan(quedan.length * 0.8)
})

it('no se escriben unos encima de otros', () => {
  const camara = { x: aMapa(2.6502, 39.5716).x, z: aMapa(2.6502, 39.5716).z + 6, d: 60 }
  const centros = [...en(60).values()].map(({ en: { x, z } }) => proyectar(camara, lienzo, x, 0, z))
  for (const [i, p] of centros.entries()) for (const q of centros.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(17)
})

it('abrevia como los planos', () => {
  expect(abreviar('Carrer de Sant Miquel')).toBe('C. de Sant Miquel')
  expect(abreviar('Carreró de la Mar')).toBe('Carreró de la Mar')
})
