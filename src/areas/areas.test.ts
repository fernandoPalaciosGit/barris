import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { MAR_ADENTRO } from '../mapa/camara.ts'
import { leerRelieve } from '../mapa/relieve.ts'
import { centroDe } from '../nucleos/nucleos.ts'
import { PUEBLOS } from '../pueblos/pueblos.ts'
import { areaDe, areaEn, AREAS, fuerzaAreas, MIRADOR, nitidezPueblos, PARTIDAS } from './areas.ts'

const { buffer, byteOffset, byteLength } = gunzipSync(readFileSync('public/mapa/piezas.bin'))
const { fronteras, interiores } = leerRelieve({ datos: buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer, ids: PUEBLOS.map((p) => p.id) })

it('cada barriada está en un distrito, y solo en uno', () => {
  expect(AREAS.flatMap(({ suyos }) => suyos).sort()).toEqual(PUEBLOS.map(({ id }) => id).sort())
  for (const { id, suyos } of AREAS) for (const suyo of suyos) expect(areaDe(suyo)).toBe(id)
})

it('unos lindes separan áreas y otros no', () => {
  expect(fronteras.length).toBeGreaterThan(0)
  expect(interiores.length).toBeGreaterThan(fronteras.length)
})

it('al abrir mandan los pueblos, y las áreas tienen su sitio antes de «sa Roqueta»', () => {
  for (const k of [0.1, 0.9, 1, 1.1]) expect([nitidezPueblos(k), fuerzaAreas(k)]).toEqual([1, 0])
  expect([nitidezPueblos(MIRADOR), fuerzaAreas(MIRADOR)]).toEqual([0, 1])
  // Un tercio de lo que se puede alejar la vista, al menos, es para ellas.
  const pasos = Array.from({ length: 200 }, (_, i) => MAR_ADENTRO ** (i / 199))
  expect(pasos.filter((k) => fuerzaAreas(k) === 1).length / 200).toBeGreaterThan(1 / 3)
  expect(fuerzaAreas(MAR_ADENTRO - 0.2)).toBe(0)
  // Nunca se queda el mapa sin nombres entre unos y otros.
  for (const k of pasos.filter((k) => k < 1.5)) expect(nitidezPueblos(k) + fuerzaAreas(k)).toBeGreaterThan(0.5)
})

it('las barriadas que caen en dos distritos se parten por su zona', () => {
  const [fortiYCamp, foners] = PARTIDAS
  const dentro = ({ aparte }: (typeof PARTIDAS)[number]) => centroDe(aparte)
  const en = (p: (typeof PARTIDAS)[number], { x, z }: { x: number; z: number }) => areaEn(p.barriada, x, z)
  expect(en(fortiYCamp, dentro(fortiYCamp))).toBe('centre')
  expect(en(foners, dentro(foners))).toBe('platja')
  for (const p of PARTIDAS) for (const zona of p.resto) expect(en(p, centroDe(zona)), zona.nombre).toBe(areaDe(p.barriada))
})

it('el Centre queda cerrado: la Plaça dels Patins linda con el resto sin frontera', () => {
  const claves = (t: Float32Array) => Array.from({ length: t.length / 6 }, (_, i) => [(t[i * 6] + t[i * 6 + 3]) / 2, (t[i * 6 + 2] + t[i * 6 + 5]) / 2])
  const { barriada, aparte } = PARTIDAS[0]
  // Lo que separa la zona apartada de sus vecinas es frontera solo donde la vecina no es del Centre.
  const suyos = claves(interiores).filter(([x, z]) => areaEn(barriada, x, z) === 'centre' && Math.hypot(x - centroDe(aparte).x, z - centroDe(aparte).z) < 15)
  expect(suyos.length).toBeGreaterThan(0)
})
