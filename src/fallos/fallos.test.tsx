import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as memoria from '../memoria.ts'
import { NoLlega } from './Avisos.tsx'
import { Cortafuegos } from './Cortafuegos.tsx'
import { describir } from './registro.ts'
import { reintentar } from './reintentar.ts'

beforeEach(() => void vi.stubGlobal('fetch', vi.fn(async () => new Response(''))))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.head.innerHTML = ''
})

it('un fallo al pintar no se lleva el resto de la pantalla', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Rota = () => {
    throw new Error('rota')
  }
  const onFallo = vi.fn()
  render(
    <>
      <p>mapa</p>
      <Cortafuegos sitio="pantalla" resto={<p>resto</p>} onFallo={onFallo}>
        <Rota />
      </Cortafuegos>
    </>,
  )
  expect(screen.getByText('mapa')).toBeTruthy()
  expect(screen.getByText('resto')).toBeTruthy()
  expect(onFallo).toHaveBeenCalledOnce()
})

it('lo que se apunta no dice qué pueblo se miraba ni cita la respuesta', () => {
  const dicho = describir(new TypeError(`No llega ${location.origin}/assets/07004-abc.js`))
  expect(dicho).toContain('TypeError: No llega /assets/#-abc.js')
  expect(dicho).not.toMatch(/07004/)
  let roto: unknown
  try {
    JSON.parse('Sineu con mis padres')
  } catch (causa) {
    roto = causa
  }
  expect(describir(roto)).not.toContain('Sineu')
  expect(describir('x'.repeat(5000)).length).toBeLessThanOrEqual(300)
})

it('repite una descarga hasta que llega, y si no llega da el último fallo', async () => {
  const tarea = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('1')).mockResolvedValue('ya')
  expect(await reintentar(tarea, [1, 1])).toBe('ya')
  expect(tarea).toHaveBeenCalledTimes(2)
  await expect(reintentar(() => Promise.reject(new Error('nunca')), [1])).rejects.toThrow('nunca')
})

it('sin almacenamiento no se recuerda, pero nada se rompe', () => {
  vi.stubGlobal('localStorage', {
    get getItem() {
      throw new DOMException('denegado', 'SecurityError')
    },
    get setItem() {
      throw new DOMException('lleno', 'QuotaExceededError')
    },
  })
  expect(memoria.leer('x')).toBeNull()
  expect(() => memoria.guardar('x', '1')).not.toThrow()
  expect(() => memoria.olvidar('x')).not.toThrow()
})

it('distingue una descarga que falla de una página que se ha quedado vieja', async () => {
  const guion = document.createElement('script')
  guion.setAttribute('type', 'module')
  guion.setAttribute('src', '/assets/index-viejo.js')
  document.head.append(guion)
  const onReintentar = vi.fn()
  vi.stubGlobal('fetch', async () => new Response('<script src="/assets/index-viejo.js">'))
  render(<NoLlega texto="No llega." onReintentar={onReintentar} />)
  fireEvent.click(screen.getByRole('button', { name: 'Volver a probar' }))
  expect(onReintentar).toHaveBeenCalledOnce()
  cleanup()
  vi.stubGlobal('fetch', async () => new Response('<script src="/assets/index-nuevo.js">'))
  render(<NoLlega texto="No llega." onReintentar={onReintentar} />)
  expect(await screen.findByRole('button', { name: 'Recargar' })).toBeTruthy()
})
