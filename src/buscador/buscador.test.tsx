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
    expect(nombres(' ').slice(0, 2)).toEqual(['Alaró', 'Alcúdia'])
  })
  it('cada pueblo se encuentra por su nombre, también sin tildes', () => {
    for (const { nombre } of PUEBLOS) {
      expect(nombres(nombre)).toContain(nombre)
      expect(nombres(nombre.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase())).toContain(nombre)
    }
  })
  it('entiende los nombres en castellano', () => {
    const casos = {
      'la puebla': 'Sa Pobla',
      lluchmayor: 'Llucmajor',
      'santa margarita': 'Santa Margalida',
      'San Lorenzo': 'Sant Llorenç des Cardassar',
      llorito: 'Lloret de Vistalegre',
      Santañy: 'Santanyí',
      villafranca: 'Vilafranca de Bonany',
      pollensa: 'Pollença',
    }
    for (const [escrito, nombre] of Object.entries(casos)) expect(nombres(escrito)).toEqual([nombre])
  })
  it('busca en cualquier palabra, primero los que empiezan así', () => {
    expect(nombres('salines')).toEqual(['Ses Salines'])
    expect(nombres('ma').at(0)).toBe('Manacor')
    expect(nombres('ma')).toContain('Santa Maria del Camí')
  })
  it('perdona erratas, pero no inventa', () => {
    expect(nombres('valdemosa')).toEqual(['Valldemossa'])
    expect(nombres('felanich')).toEqual(['Felanitx'])
    expect(nombres('barcelona')).toEqual([])
    expect(nombres('123')).toEqual([])
  })
})

describe('buscador', () => {
  const montar = () => {
    const onElegir = vi.fn()
    render(<Buscador oculto={false} onElegir={onElegir} />)
    const campo = screen.getByRole<HTMLInputElement>('textbox', { name: 'Buscar un pueblo' })
    return { onElegir, campo }
  }
  it('la lista solo sale al tocarlo, y al elegir se cierra y se vacía', () => {
    const { onElegir, campo } = montar()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    fireEvent.focus(campo)
    fireEvent.change(campo, { target: { value: 'sineu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sineu' }))
    expect(onElegir).toHaveBeenCalledWith(puebloLlamado('Sineu')!.id)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(campo.value).toBe('')
  })
  it('al abrirse están los 53 numerados, y al escribir cada uno conserva su número', () => {
    const { campo } = montar()
    fireEvent.focus(campo)
    const numeros = () => screen.getAllByRole('button').map((b) => Number(b.querySelector('span')!.textContent))
    expect(numeros()).toEqual(PUEBLOS.map((_, i) => i + 1))
    const sineu = numeros()[screen.getAllByRole('button').findIndex((b) => b.textContent?.endsWith('Sineu'))]
    fireEvent.change(campo, { target: { value: 'sineu' } })
    expect(numeros()).toEqual([sineu])
  })
  it('intro elige el primero, pero no sin haber escrito', () => {
    const { onElegir, campo } = montar()
    fireEvent.focus(campo)
    fireEvent.submit(campo.closest('form')!)
    expect(onElegir).not.toHaveBeenCalled()
    fireEvent.change(campo, { target: { value: 'la pue' } })
    fireEvent.submit(campo.closest('form')!)
    expect(onElegir).toHaveBeenCalledWith(puebloLlamado('Sa Pobla')!.id)
  })
})
