import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BARRIADAS, puebloLlamado } from '../pueblos/pueblos.ts'
import { Buscador } from './Buscador.tsx'
import { parecidos } from './parecidos.ts'

afterEach(cleanup)

const nombres = (texto: string) => parecidos(texto).map((p) => p.nombre)

describe('parecidos', () => {
  it('sin escribir nada están las 36, por orden alfabético, sin el aeropuerto ni el puerto', () => {
    expect(nombres('')).toHaveLength(36)
    expect(nombres(' ').slice(0, 2)).toEqual(['Bons Aires i Arxiduc', 'Cala Major i Portopí'])
    expect(nombres('')).not.toContain('Aeroport')
  })
  it('cada barriada se encuentra por su nombre, también sin tildes', () => {
    for (const { nombre } of BARRIADAS) {
      expect(nombres(nombre)).toContain(nombre)
      expect(nombres(nombre.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase())).toContain(nombre)
    }
  })
  it('cada zona lleva a su barriada', () => {
    for (const { nombre, zonas } of BARRIADAS) for (const zona of zonas) expect(nombres(zona), zona).toContain(nombre)
    expect(nombres('bellver')).toEqual(['El Terreno i Bellver'])
  })
  it('entiende los nombres en castellano', () => {
    const casos = {
      'la lonja': 'La Llotja i el Puig de Sant Pere',
      catedral: 'Cort i la Seu',
      'San Agustín': 'Cala Major i Portopí',
      'el arenal': "L'Arenal i les Meravelles",
      'las maravillas': "L'Arenal i les Meravelles",
      'pedro garau': 'Pere Garau',
      'la soledad': 'La Soledat',
      'plaza de toros': 'Bons Aires i Arxiduc',
      'san jorge': 'Sant Jordi',
      vivero: 'El Viver i Son Cladera',
    }
    for (const [escrito, nombre] of Object.entries(casos)) expect(nombres(escrito), escrito).toEqual([nombre])
  })
  it('busca en cualquier palabra, primero los que empiezan así', () => {
    expect(nombres('arenal')).toEqual(["L'Arenal i les Meravelles"])
    expect(nombres("l'arenal")).toEqual(["L'Arenal i les Meravelles"])
    expect(nombres('pillari')).toEqual(['El Pil·larí'])
    expect(nombres('gar').at(0)).toBe('Pere Garau')
  })
  it('perdona erratas, pero no inventa', () => {
    expect(nombres('establimens')).toEqual(['Establiments'])
    expect(nombres('son gotlau')).toEqual(['Son Gotleu'])
    expect(nombres('barcelona')).toEqual([])
    expect(nombres('123')).toEqual([])
  })
})

describe('buscador', () => {
  const montar = () => {
    const onElegir = vi.fn()
    render(<Buscador oculto={false} onElegir={onElegir} />)
    const campo = screen.getByRole<HTMLInputElement>('textbox', { name: 'Buscar un barrio' })
    return { onElegir, campo }
  }
  it('la lista solo sale al tocarlo, y al elegir se cierra y se vacía', () => {
    const { onElegir, campo } = montar()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    fireEvent.focus(campo)
    fireEvent.change(campo, { target: { value: 'gotleu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Son Gotleu' }))
    expect(onElegir).toHaveBeenCalledWith(puebloLlamado('Son Gotleu')!.id)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(campo.value).toBe('')
  })
  it('al abrirse están las 36 numeradas, y al escribir cada una conserva su número', () => {
    const { campo } = montar()
    fireEvent.focus(campo)
    const numeros = () => screen.getAllByRole('button').map((b) => Number(b.querySelector('span')!.textContent))
    expect(numeros()).toEqual(BARRIADAS.map((_, i) => i + 1))
    const suyo = numeros()[screen.getAllByRole('button').findIndex((b) => b.textContent?.endsWith('Son Gotleu'))]
    fireEvent.change(campo, { target: { value: 'gotleu' } })
    expect(numeros()).toEqual([suyo])
  })
  it('intro elige el primero, pero no sin haber escrito', () => {
    const { onElegir, campo } = montar()
    fireEvent.focus(campo)
    fireEvent.submit(campo.closest('form')!)
    expect(onElegir).not.toHaveBeenCalled()
    fireEvent.change(campo, { target: { value: 'la lon' } })
    fireEvent.submit(campo.closest('form')!)
    expect(onElegir).toHaveBeenCalledWith(puebloLlamado('La Llotja i el Puig de Sant Pere')!.id)
  })
})
