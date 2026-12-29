import { expect, it } from 'vitest'
import { APURO, Oleaje, PACIENCIA, PASO, VELA } from './Oleaje.ts'

/** Pinta mientras el mar lo pida, tardando `cada` ms por fotograma. */
const correr = (mar: Oleaje, desde: number, ms: number, cada = PASO) => {
  let ahora = desde
  for (; ahora < desde + ms; ahora += cada) {
    mar.avanzar(ahora, false)
    if (mar.espera() === null) break
  }
  return ahora
}

it('el mar se mueve solo, se calma si nadie toca y vuelve con un toque', () => {
  const mar = new Oleaje()
  const fin = correr(mar, 1000, VELA * 2)
  expect(fin - 1000).toBeGreaterThan(VELA)
  expect(fin - 1000).toBeLessThan(VELA + 8000)
  const { tiempo } = mar
  expect(tiempo).toBeGreaterThan(30)
  mar.despertar(fin + 60_000)
  mar.avanzar(fin + 60_000, false)
  // Sigue por donde iba, sin saltos.
  expect(mar.tiempo - tiempo).toBeLessThan(0.05)
  expect(mar.espera()).toBe(PASO)
})

it('con «reducir movimiento» está quieto', () => {
  const mar = new Oleaje()
  mar.avanzar(1000, true)
  mar.avanzar(1050, true)
  expect(mar.tiempo).toBe(0)
  expect(mar.espera()).toBeNull()
})

it('se rinde en un móvil que no puede, y no por un tirón suelto ni por volver a la página', () => {
  const lento = new Oleaje()
  const fin = correr(lento, 1000, 30_000, APURO + 20)
  expect(fin).toBeLessThan(15_000)
  lento.despertar(fin + 100)
  lento.avanzar(fin + 100, false)
  correr(lento, fin + 150, 5000, APURO + 20)
  expect(lento.espera()).toBeNull()

  const normal = new Oleaje()
  let ahora = 1000
  for (let i = 0; i < PACIENCIA * 40; i++) {
    normal.avanzar((ahora += i % 10 ? 60 : i % 100 ? 200 : 5000), false)
    expect(normal.espera()).toBe(PASO)
    normal.despertar(ahora)
  }
})
