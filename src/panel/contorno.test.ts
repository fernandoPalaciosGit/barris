import { expect, it } from 'vitest'
import { PUEBLOS } from '../pueblos/pueblos.ts'
import { contorno } from './contorno.ts'

it('el contorno de cada barriada rodea su centro sin acercarse ni irse lejos', () => {
  for (const { nombre, silueta } of PUEBLOS) {
    const radios = contorno(silueta).slice(1, -1).split('L').map((p) => Math.hypot(...p.split(' ').map(Number)))
    expect(radios, nombre).toHaveLength(120)
    expect(Math.min(...radios), nombre).toBeGreaterThan(0.4)
    expect(Math.max(...radios), nombre).toBeLessThan(2)
  }
})
