import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TEMAS } from '@pobles/textos'
import { avisoDe } from '../consulta/avisos.ts'
import { type Aviso, type Busqueda } from '../consulta/protocolo.ts'
import { es } from '../idiomas/es.ts'
import { useConsultas } from './useConsultas.ts'

const BUSQUEDA: Busqueda = { pueblo: 'Sineu', desde: '2027-01-02', hasta: '2027-01-03', compania: 'En pareja', andar: 'Un paseo', temas: [TEMAS[0]], hondura: 'A fondo', idioma: 'es' }
const lineas = (...avisos: Aviso[]) => avisos.map((a) => JSON.stringify(a) + '\n').join('')

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** Busca con la palabra «muestra» y devuelve cómo queda. */
const buscar = async (respuesta: () => Response | Promise<Response>) => {
  vi.stubGlobal('fetch', async () => respuesta())
  const { result } = renderHook(() => useConsultas())
  act(() => void result.current.lanzar('Sineu', BUSQUEDA, 'muestra'))
  await waitFor(() => expect(result.current.consultas.Sineu.error ?? (result.current.consultas.Sineu.respuesta.estado !== 'en-curso')).toBeTruthy())
  return result.current
}

it('si no se puede guardar la palabra, la respuesta llega igual', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('lleno', 'QuotaExceededError')
  })
  const { consultas, conocida } = await buscar(() => new Response(lineas({ tipo: 'texto', texto: '## Uno' }, { tipo: 'fin' })))
  expect(consultas.Sineu).toMatchObject({ respuesta: { texto: '## Uno', estado: 'lista' } })
  expect(consultas.Sineu.error).toBeUndefined()
  expect(conocida).toBe(true)
})

it('una línea ilegible no se lleva las demás', async () => {
  const cuerpo = lineas({ tipo: 'texto', texto: '## Uno' }) + '{roto\n' + lineas({ tipo: 'texto', texto: ' y dos' }, { tipo: 'fin' })
  const { consultas } = await buscar(() => new Response(cuerpo))
  expect(consultas.Sineu.respuesta).toMatchObject({ texto: '## Uno y dos', estado: 'lista' })
})

it.each([
  ['sin red', () => Promise.reject(new TypeError('Failed to fetch')), 'red'],
  ['una página de error', () => new Response('<h1>1101</h1>', { status: 500 }), 'servicio'],
  ['el tope del día', () => Response.json({ motivo: 'tope' }, { status: 429 }), 'tope'],
])('%s se explica con su motivo', async (_, respuesta, motivo) => {
  expect((await buscar(respuesta)).consultas.Sineu.error).toBe(motivo)
})

it('una respuesta cortada recuerda por qué', async () => {
  const { consultas } = await buscar(() => new Response(lineas({ tipo: 'error', motivo: 'cuenta' })))
  expect(consultas.Sineu.respuesta).toMatchObject({ estado: 'cortada', motivo: 'cuenta' })
  expect(avisoDe('cuenta', es)).toContain('saldo')
})
