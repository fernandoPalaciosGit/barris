import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { rescatarToques } from './toques.ts'

let parar: () => void
let boton: HTMLButtonElement
const pulsado = vi.fn()

const tocar = (tipo: string, x = 10, y = 10) => {
  const e = new Event(tipo, { bubbles: true })
  Object.assign(e, { touches: tipo === 'touchend' ? [] : [{ clientX: x, clientY: y }] })
  boton.dispatchEvent(e)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.advanceTimersByTime(1000)
  document.body.innerHTML = '<div class="panel"><button class="cerrar"></button></div>'
  boton = document.querySelector('button')!
  boton.addEventListener('click', pulsado)
  parar = rescatarToques()
})
afterEach(() => {
  parar()
  pulsado.mockClear()
  vi.useRealTimers()
})

it('si el clic no llega tras un toque, el botón responde igual', () => {
  tocar('touchstart')
  tocar('touchend')
  vi.advanceTimersByTime(600)
  expect(pulsado).toHaveBeenCalledTimes(1)
})

it('arrastrar desde un botón no lo pulsa', () => {
  tocar('touchstart')
  tocar('touchmove', 10, 40)
  tocar('touchend')
  vi.advanceTimersByTime(600)
  expect(pulsado).not.toHaveBeenCalled()
})

it('el toque que para la lista no pulsa lo que haya debajo', () => {
  document.querySelector('.panel')!.dispatchEvent(new Event('scroll'))
  tocar('touchstart')
  tocar('touchend')
  vi.advanceTimersByTime(600)
  expect(pulsado).not.toHaveBeenCalled()
})

it('los desplegables quedan fuera: se abren al bajar el dedo', () => {
  boton.setAttribute('aria-haspopup', 'listbox')
  tocar('touchstart')
  tocar('touchend')
  vi.advanceTimersByTime(600)
  expect(pulsado).not.toHaveBeenCalled()
})
