import { PUEBLOS } from './pueblos/pueblos.ts'

/** «Sa Pobla» → «sa-pobla». */
export const enDireccion = (nombre: string) =>
  nombre
    .normalize('NFD')
    .replace(/[\p{M}·]/gu, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '-')
    .replace(/^-|-$/g, '')

/** La barriada que pide la dirección, como en `/?ver=son-armadans`. Si no existe se abre el mapa entero. */
export const pedido = (busqueda: string): string | null => {
  const nombre = enDireccion(new URLSearchParams(busqueda).get('ver') ?? '')
  return PUEBLOS.find((p) => enDireccion(p.nombre) === nombre)?.id ?? null
}
