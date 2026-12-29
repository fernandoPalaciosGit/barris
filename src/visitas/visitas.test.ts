import { describe, expect, it } from 'vitest'
import { visitasDe, type Visita } from '@pobles/textos'
import { es } from '../idiomas/es.ts'
import { PUEBLOS } from '../pueblos/pueblos.ts'
import { cuando, repartir } from './visitas.ts'

const base: Visita = {
  id: 'base',
  titulo: 'Base',
  dato: 'Dato.',
  historia: 'Historia.',
  temas: ['Oficios y piedra'],
  andar: 'Un paseo',
  companias: ['Con mis padres', 'A mi aire'],
  donde: 'Aquí.',
  lugar: [39.6, 2.9],
  fuentes: [['Uno', 'https://uno.example'], ['Dos', 'https://dos.example']],
  comprobado: '2026-12-27',
}
const gustos = {
  desde: '2027-01-02', // sábado
  hasta: '2027-01-03',
  compania: 'Con mis padres',
  andar: 'Un paseo',
  temas: ['Oficios y piedra'],
  hondura: 'Con su historia',
} as const satisfies Omit<Parameters<typeof repartir>[1], 'temas'> & { temas: readonly string[] }
const reparto = (cambio: Partial<Visita>) => repartir([{ ...base, ...cambio }], { ...gustos, temas: [...gustos.temas] }, es)

describe('reparto de las visitas', () => {
  it('encaja si coincide en todo, también si se anda menos', () => {
    expect(reparto({}).encajan).toHaveLength(1)
    expect(reparto({ andar: 'Casi nada' }).encajan).toHaveLength(1)
    expect(reparto({ meses: [1], dias: [0] }).encajan).toHaveLength(1)
  })
  it('lo que no encaja se queda, con su motivo', () => {
    const motivo = (cambio: Partial<Visita>) => reparto(cambio).otras[0].reparos
    expect(motivo({ dias: [4] })).toEqual(['Otras fechas: jueves'])
    expect(motivo({ meses: [2, 3] })).toEqual(['Otras fechas: en febrero y marzo'])
    expect(motivo({ andar: 'Media jornada' })).toEqual(['Se anda más: media jornada'])
    expect(motivo({ companias: ['Con niños', 'En pareja'] })).toEqual(['Mejor con niños y en pareja'])
    expect(motivo({ temas: ['Mercado y mesa'] })).toEqual(['Otro tema: mercado y mesa'])
  })
  it('pone antes lo que falla en menos cosas', () => {
    const lejos = { ...base, titulo: 'Lejos', andar: 'Media jornada', dias: [4] } satisfies Visita
    const cerca = { ...base, titulo: 'Cerca', dias: [4] } satisfies Visita
    const { otras } = repartir([lejos, cerca], { ...gustos, temas: [...gustos.temas] }, es)
    expect(otras.map((o) => o.visita.titulo)).toEqual(['Cerca', 'Lejos'])
  })
  it('un acto con días concretos encaja solo si coincide alguno', () => {
    const acto = (desde: string, hasta: string) => repartir([{ ...base, fechas: { desde, hasta } }], { ...gustos, temas: [...gustos.temas] }, es)
    expect(acto('2027-01-03', '2027-01-05').encajan).toHaveLength(1)
    expect(acto('2027-01-16', '2027-01-16').otras[0].reparos).toEqual(['Otras fechas: el sábado 16'])
  })
  it('dice cuándo', () => {
    expect(cuando(base, es)).toBe('')
    expect(cuando({ ...base, meses: [11, 12], dias: [0, 3] }, es)).toBe('domingo y miércoles, en noviembre y diciembre')
  })
})

// Si falla tras cambiar una visita, `pnpm test -u` lo pone al día.
it('el Worker conoce todas las visitas, para no repetirlas', async () => {
  const lista = Object.fromEntries(await Promise.all(PUEBLOS.map(async ({ id, nombre }) => [nombre, (await visitasDe(id)).map((v) => `${v.titulo}. ${v.donde}`)])))
  await expect(`${JSON.stringify(lista, null, 2)}\n`).toMatchFileSnapshot('../../worker/visitas.json')
})
