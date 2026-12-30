import { expect, it } from 'vitest'
import { enDireccion, pedido } from './enlace.ts'
import { PUEBLOS } from './pueblos/pueblos.ts'

it('la dirección de cada barriada es su identificador', () => {
  for (const { id, nombre } of PUEBLOS) {
    expect(enDireccion(nombre)).toBe(id)
    expect(pedido(`?ver=${id}`)).toBe(id)
  }
})

it('vale el nombre con tildes y mayúsculas, y lo que añade el correo', () => {
  expect(pedido('?ver=El%20Pil%C2%B7lar%C3%AD&utm_source=correo')).toBe('el-pillari')
})

it('sin barriada, o con una que no existe, se abre el mapa entero', () => {
  for (const nada of ['', '?ver=', '?ver=atlantis', '?otra=el-molinar']) expect(pedido(nada)).toBeNull()
})
