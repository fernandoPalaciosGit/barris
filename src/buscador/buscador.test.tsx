import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PUEBLOS, puebloLlamado } from '../pueblos/pueblos.ts'
import { Buscador } from './Buscador.tsx'
import { parecidos } from './parecidos.ts'

afterEach(cleanup)

const nombres = (texto: string) => parecidos(texto).map((p) => p.nombre)

describe('parecidos', () => {
  it('sin escribir nada están todos, por orden alfabético', () => {
    expect(nombres('')).toHaveLength(PUEBLOS.length)
    expect(nombres(' ').slice(0, 2)).toEqual(['Aeroport', 'Bons Aires i Arxiduc'])
  })
  it('cada barriada se encuentra por su nombre, también sin tildes', () => {
    for (const { nombre } of PUEBLOS) {
      expect(nombres(nombre)).toContain(nombre)
      expect(nombres(nombre.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase())).toContain(nombre)
    }
  })
  it('cada zona lleva a su barriada', () => {
    for (const { nombre, zonas } of PUEBLOS) for (const zona of zonas) expect(nombres(zona), zona).toContain(nombre)
    expect(nombres('bellver')).toEqual(['El Terreno i Bellver'])
  })
  it('entiende los nombres en castellano', () => {
    const casos = {
      aeropuerto: 'Aeroport',
      puerto: 'Port',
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
    const onArea = vi.fn()
    render(<Buscador oculto={false} onElegir={onElegir} onArea={onArea} />)
    const campo = screen.getByRole<HTMLInputElement>('textbox', { name: 'Buscar un barrio' })
    return { onElegir, onArea, campo }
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
  it('al abrirse están todas numeradas, y al escribir cada una conserva su número', () => {
    const { campo } = montar()
    fireEvent.focus(campo)
    const numeros = () => screen.getAllByRole('button').map((b) => Number(b.querySelector('span')!.textContent))
    expect(numeros()).toEqual(PUEBLOS.map((_, i) => i + 1))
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
  it('un distrito también se encuentra, y sin escribir no sale', () => {
    const { onElegir, onArea, campo } = montar()
    fireEvent.focus(campo)
    expect(screen.getAllByRole('button')).toHaveLength(PUEBLOS.length)
    fireEvent.change(campo, { target: { value: 'poniente' } })
    fireEvent.submit(campo.closest('form')!)
    expect(onArea).toHaveBeenCalledWith('ponent')
    expect(onElegir).not.toHaveBeenCalled()
  })
})
