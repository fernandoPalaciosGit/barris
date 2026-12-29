// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { anotarFallo } from './fallos.ts'

const FALLO = { sitio: 'mapa', mensaje: 'Error: x', version: 'abc1234' }
const registro = vi.spyOn(console, 'error')
beforeEach(() => void registro.mockReset().mockImplementation(() => {}))
afterEach(() => void vi.clearAllMocks())

const mandar = async (cuerpo: unknown, { origen = 'same-origin', success = true } = {}) => {
  const texto = JSON.stringify(cuerpo)
  const headers = { 'sec-fetch-site': origen, 'content-length': String(texto.length), 'user-agent': 'Prueba' }
  const respuesta = await anotarFallo(new Request('https://x.es/api/fallo', { method: 'POST', body: texto, headers }), { limit: async () => ({ success }) } as RateLimit)
  expect(respuesta.status).toBe(204)
  return registro.mock.calls.map(([linea]) => JSON.parse(linea as string) as unknown)
}

it('apunta el fallo, con el navegador y sin campos de más', async () => {
  expect(await mandar({ ...FALLO, palabra: 'secreta' })).toEqual([{ tipo: 'navegador', ...FALLO, navegador: 'Prueba' }])
})

it.each([
  ['de otra web', FALLO, { origen: 'cross-site' }],
  ['de quien manda demasiados', FALLO, { success: false }],
  ['de un sitio desconocido', { ...FALLO, sitio: 'otro' }, {}],
  ['enormes', { ...FALLO, mensaje: 'x'.repeat(5000) }, {}],
  ['mal formados', null, {}],
])('no apunta los %s', async (_, cuerpo, opciones) => {
  expect(await mandar(cuerpo, opciones)).toEqual([])
})
