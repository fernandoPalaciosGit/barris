import { describe, expect, it } from 'vitest'
import { DESCANSO, DESCANSO_LARGO, Guia, REPOSO, RONDA, RONDAS_SEGUIDAS, type Parada } from './Guia.ts'

const paradas: Parada[] = [0, 1, 2, 3].map((i) => ({ id: `p${i}`, x: i * 200, z: 300, vale: () => true }))
const suelta = { puede: true, quieto: false, d: 2800, paradas: () => paradas }

/** Pasa fotogramas de 50 ms y devuelve los pueblos tocados, en orden, y cuándo acaba. */
const correr = (guia: Guia, desde: number, hasta: number, situacion = suelta) => {
  const tocados: string[] = []
  for (let t = desde; t <= hasta; t += 50) {
    guia.avanzar(t, situacion)
    const toca = guia.dedo?.toca
    if (toca && toca !== tocados.at(-1)) tocados.push(toca)
  }
  return tocados
}

describe('dedo que guía', () => {
  it('toca varios pueblos distintos y descansa sin pintar', () => {
    const guia = new Guia(1000)
    expect(guia.avanzar(0, suelta)).toBe(false)
    expect(guia.espera(0)).toBe(1000)
    let t = 1000
    const tocados = new Set<string>()
    while (guia.avanzar(t, suelta)) {
      if (guia.dedo?.toca) tocados.add(guia.dedo.toca)
      t += 50
    }
    expect(tocados.size).toBe(RONDA)
    expect(guia.dedo).toBeNull()
    expect(guia.espera(t)).toBe(DESCANSO)
    expect(guia.avanzar(t + DESCANSO, suelta)).toBe(true)
  })
  it('va despacio: más de un segundo flotando antes de tocar', () => {
    const guia = new Guia(0)
    expect(correr(guia, 0, 1400)).toEqual([])
    expect(guia.dedo?.alto).toBe(1)
    expect(correr(guia, 1450, 4000)).toHaveLength(1)
  })
  it('se aparta en cuanto la persona toca el mapa, y vuelve si lo deja', () => {
    const guia = new Guia(0)
    correr(guia, 0, 1000)
    guia.interrumpir(1000)
    expect(guia.dedo).toBeNull()
    expect(guia.espera(1000)).toBe(REPOSO)
    guia.avanzar(1000 + REPOSO, suelta)
    expect(guia.dedo).not.toBeNull()
  })
  it('no aparece con un pueblo abierto y espera al cerrarlo', () => {
    const guia = new Guia(0)
    expect(correr(guia, 0, 9000, { ...suelta, puede: false })).toEqual([])
    expect(guia.espera(9000)).toBeNull()
    guia.avanzar(60000, suelta)
    expect(guia.dedo).toBeNull()
    expect(guia.espera(60000)).toBe(REPOSO)
  })
  it('con menos movimiento, se queda quieta tocando un pueblo', () => {
    const guia = new Guia(0)
    expect(guia.avanzar(0, { ...suelta, quieto: true })).toBe(false)
    const dedo = guia.dedo
    expect(dedo).toMatchObject({ alto: 0, toca: expect.any(String) })
    guia.avanzar(20000, { ...suelta, quieto: true })
    expect(guia.dedo).toEqual(dedo)
  })
  it('si nadie toca nada, a partir de la tercera ronda sale mucho menos', () => {
    const guia = new Guia(0)
    let t = 0
    const descansos = Array.from({ length: RONDAS_SEGUIDAS + 1 }, () => {
      while (guia.avanzar(t, suelta)) t += 50
      const descanso = guia.espera(t)!
      t += descanso
      return descanso
    })
    expect(descansos).toEqual([DESCANSO, DESCANSO, DESCANSO_LARGO, DESCANSO_LARGO])
    guia.interrumpir(t)
    t += REPOSO
    while (guia.avanzar(t, suelta)) t += 50
    expect(guia.espera(t)).toBe(DESCANSO)
  })
  it('solo va a donde un dedo de verdad daría con el pueblo', () => {
    const guia = new Guia(0)
    const una = paradas.map((p) => ({ ...p, vale: () => p.id === 'p2' }))
    expect(new Set(correr(guia, 0, 9000, { ...suelta, paradas: () => una }))).toEqual(new Set(['p2']))
    const ninguna = new Guia(0)
    expect(ninguna.avanzar(0, { ...suelta, paradas: () => paradas.map((p) => ({ ...p, vale: () => false })) })).toBe(false)
  })
  it('sin pueblos a la vista, no aparece', () => {
    const guia = new Guia(0)
    expect(guia.avanzar(0, { ...suelta, paradas: () => [] })).toBe(false)
    expect(guia.dedo).toBeNull()
  })
})
