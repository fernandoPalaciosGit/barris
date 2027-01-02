import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { encuadrar, proyectar, type Limites } from '../mapa/camara.ts'
import { MAPA } from '../mapa/marco.ts'
import { Navegador } from '../mapa/Navegador.ts'
import { MEMORIA, Paso } from './Paso.ts'
import { aMapa, METROS, type Sitio } from './tierra.ts'
import { Ubicacion } from './Ubicacion.tsx'

const CORT = { longitude: 2.6502, latitude: 39.5696 }
const lienzo = { ancho: 390, alto: 844 }
const zona = { x0: 0, y0: 84, x1: 390, y1: 820 }
const todo = encuadrar(MAPA, lienzo, zona)
const limites: Limites = { caja: MAPA, entera: todo.d, lejos: todo.d, lienzo, zona }

it('un kilómetro al este mide un kilómetro en el mapa, y el norte queda arriba', () => {
  const cort = aMapa(CORT.longitude, CORT.latitude)
  const este = aMapa(CORT.longitude + 1000 / (111_319.49 * Math.cos((CORT.latitude * Math.PI) / 180)), CORT.latitude)
  expect((este.x - cort.x) * METROS).toBeGreaterThan(995)
  expect((este.x - cort.x) * METROS).toBeLessThan(1005)
  expect(aMapa(CORT.longitude, CORT.latitude + 0.01).z).toBeLessThan(cort.z)
})

it('parado no camina, aunque el GPS baile', () => {
  const paso = new Paso()
  for (let i = 0; i < 60; i++) paso.llega({ x: 500 + (Math.sin(i * 2.4) * 8) / METROS, z: 400 + (Math.cos(i * 1.7) * 8) / METROS }, 15, i * 1000)
  expect(paso.rumbo).toBeNull()
  expect(paso.huellas).toHaveLength(1)
})

it('andando hacia el este, el punto avanza, apunta al este y deja huellas que se borran', () => {
  const paso = new Paso()
  for (let i = 0; i <= 60; i++) {
    paso.llega({ x: 500 + (i * 1.4) / METROS, z: 400 }, 8, i * 1000)
    paso.avanzar(1, false)
  }
  expect((paso.sitio!.x - 500) * METROS).toBeGreaterThan(70)
  expect(paso.rumbo).toBeCloseTo(90)
  expect(paso.huellas.length).toBeGreaterThan(5)
  paso.reposar(80_000)
  expect(paso.rumbo).toBeNull()
  paso.reposar(61_000 + MEMORIA)
  expect(paso.huellas).toHaveLength(1)
})

it('en bici no se queda atrás', () => {
  const paso = new Paso()
  for (let i = 0; i <= 40; i++) paso.llega({ x: 500 + (i * 6) / METROS, z: 400 }, 10, i * 1000)
  paso.avanzar(1, true)
  expect(240 - (paso.sitio!.x - 500) * METROS).toBeLessThan(18)
})

it('el mapa va detrás hasta que alguien lo arrastra; un pellizco no lo suelta', () => {
  const nav = new Navegador(todo, limites)
  const suelta = vi.fn()
  nav.vigilarSeguimiento(suelta)
  const sitio = { x: 520, y: 1, z: 380 }
  nav.volarA({ x: 480, z: 500, d: 300 })
  nav.seguirA(sitio)
  for (let i = 0; i < 400 && nav.avanzar(1 / 60); i++);
  const p = proyectar(nav.camara, lienzo, sitio.x, sitio.y, sitio.z)
  expect(Math.hypot(p.x - 195, p.y - 452)).toBeLessThan(1)

  nav.baja(1, { x: 100, y: 300 }, 0)
  nav.baja(2, { x: 200, y: 300 }, 5)
  nav.mueve(2, { x: 260, y: 300 }, 30)
  nav.sube(2, 40)
  nav.sube(1, 45)
  expect(nav.siguiendo).toBe(true)
  nav.baja(1, { x: 100, y: 300 }, 100)
  nav.mueve(1, { x: 160, y: 300 }, 130)
  expect(nav.siguiendo).toBe(false)
  expect(suelta).toHaveBeenCalledOnce()
})

type Oyente = { bien: PositionCallback; mal: PositionErrorCallback }
let oyente: Oyente | null
const watchPosition = vi.fn((bien: PositionCallback, mal: PositionErrorCallback) => {
  oyente = { bien, mal }
  return 7
})
const clearWatch = vi.fn(() => (oyente = null))
beforeEach(() => {
  oyente = null
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition, clearWatch } })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})
const llega = (coords: { longitude: number; latitude: number }, accuracy = 12) => act(() => oyente!.bien({ coords: { ...coords, accuracy } } as GeolocationPosition))
const montar = (calleEn: (sitio: Sitio, antes: string | null) => Promise<string | null> = async () => null) => {
  const nav = new Navegador(todo, limites)
  return render(<Ubicacion ref={null} nav={nav} oculto={false} quieto nombre={() => 'Cort'} sueloEn={() => ({ id: 'x', y: 0 })} calleEn={calleEn} pintar={() => {}} />)
}

it('no pregunta al móvil hasta que se toca, dice dónde se está y se apaga del todo', () => {
  const { container } = montar()
  expect(watchPosition).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Ver dónde estoy' }))
  expect(screen.getByRole('status').textContent).toBe('Buscándote…')
  llega(CORT)
  expect(screen.getByRole('status').textContent).toBe('Estás en Cort')
  llega(CORT, 140)
  expect(screen.getByRole('status').textContent).toBe('Estás en Cort, con un margen de 140 m')
  expect(container.querySelector('.aqui')).not.toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Dejar de ver dónde estoy' }))
  expect(clearWatch).toHaveBeenCalledWith(7)
  expect(container.querySelector('.aqui')).toBeNull()
})

it('la posición ni se guarda ni se envía', () => {
  const red = vi.spyOn(globalThis, 'fetch')
  const guardar = vi.spyOn(Storage.prototype, 'setItem')
  montar()
  fireEvent.click(screen.getByRole('button'))
  llega(CORT)
  act(() => oyente!.mal({ code: 2, message: '' } as GeolocationPositionError))
  // Un fallo pasajero no quita el punto.
  expect(screen.getByRole('status').textContent).toBe('Estás en Cort')
  llega({ longitude: -3.7, latitude: 40.4 })
  expect(screen.getByRole('status').textContent).toBe('Ahora mismo estás fuera de este mapa.')
  expect(red).not.toHaveBeenCalled()
  expect(guardar).not.toHaveBeenCalled()
})

it('sin permiso lo explica, y descansa con la página escondida', () => {
  montar()
  fireEvent.click(screen.getByRole('button'))
  const escondida = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  fireEvent(document, new Event('visibilitychange'))
  expect(clearWatch).toHaveBeenCalledOnce()
  escondida.mockReturnValue(false)
  fireEvent(document, new Event('visibilitychange'))
  expect(watchPosition).toHaveBeenCalledTimes(2)
  act(() => oyente!.mal({ code: 1, message: '' } as GeolocationPositionError))
  expect(screen.getByRole('status').textContent).toContain('Permite la ubicación')
  expect(screen.getByRole('button', { name: 'Ver dónde estoy' })).toBeTruthy()
})

it('descansa a los cinco minutos sin tocar ni andar, y despierta con el botón', () => {
  vi.useFakeTimers()
  const { container } = montar()
  fireEvent.click(screen.getByRole('button'))
  llega(CORT)
  const minutos = (n: number) => act(() => vi.advanceTimersByTime(n * 60_000))
  minutos(4)
  // Un toque vuelve a poner la cuenta a cero.
  fireEvent.pointerDown(document.body)
  minutos(4)
  // Andar, también.
  for (let i = 1; i <= 8; i++) llega({ ...CORT, latitude: CORT.latitude + i * 0.0003 })
  minutos(4)
  expect(clearWatch).not.toHaveBeenCalled()
  minutos(1.2)
  expect(clearWatch).toHaveBeenCalledOnce()
  expect(container.querySelector('.aqui.duerme')).not.toBeNull()
  expect(screen.getByRole('status').textContent).toContain('Descanso')
  minutos(10)
  expect(watchPosition).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: 'Volver a buscarme' }))
  expect(watchPosition).toHaveBeenCalledTimes(2)
  llega(CORT)
  expect(container.querySelector('.aqui.duerme')).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('Estás en Cort')
})

it('tras una ausencia larga no se reconecta sola; tras una corta, sí', () => {
  vi.useFakeTimers()
  montar()
  fireEvent.click(screen.getByRole('button'))
  llega(CORT)
  const escondida = vi.spyOn(document, 'hidden', 'get')
  // El iPhone congela los relojes de una página escondida: solo pasa la hora.
  const fuera = (minutos: number) => {
    escondida.mockReturnValue(true)
    fireEvent(document, new Event('visibilitychange'))
    vi.setSystemTime(Date.now() + minutos * 60_000)
    escondida.mockReturnValue(false)
    fireEvent(document, new Event('visibilitychange'))
  }
  fuera(2)
  expect(watchPosition).toHaveBeenCalledTimes(2)
  fuera(20)
  expect(watchPosition).toHaveBeenCalledTimes(2)
  expect(screen.getByRole('button', { name: 'Volver a buscarme' })).toBeTruthy()
})

it('dice la calle con buena señal, y con mala solo la barriada', async () => {
  montar(async () => 'Carrer de Sant Miquel')
  fireEvent.click(screen.getByRole('button'))
  llega(CORT)
  await act(async () => {})
  expect(screen.getByRole('status').textContent).toBe('Estás en Carrer de Sant Miquel, Cort')
  llega(CORT, 50)
  await act(async () => {})
  expect(screen.getByRole('status').textContent).toBe('Estás en Cort')
})

it('sin los nombres de las calles sigue diciendo la barriada', async () => {
  montar(() => Promise.reject(new Error('sin red')))
  fireEvent.click(screen.getByRole('button'))
  llega(CORT)
  await act(async () => {})
  expect(screen.getByRole('status').textContent).toBe('Estás en Cort')
})
