import { IDIOMAS, type Idioma } from '@pobles/textos'
import { useSyncExternalStore } from 'react'
import * as memoria from '../memoria.ts'
import { TEXTOS } from './idiomas.ts'

const CLAVE = 'barris:idioma'

const conocido = (valor: string | null | undefined): Idioma | undefined => IDIOMAS.find((i) => i === valor)

/** El que se eligió a mano o, si no, el primero del móvil que tengamos: «ca-ES» vale por «ca». */
export const deEntrada = (elegido: string | null, delMovil: readonly string[]): Idioma =>
  conocido(elegido) ?? delMovil.map((i) => conocido(i.toLowerCase().split('-')[0])).find(Boolean) ?? 'es'

/** Los buscadores dicen que están en inglés, pero el título y la descripción que enseñan van en castellano. */
const ES_BUSCADOR = /bot|crawl|spider/i.test(navigator.userAgent)

let actual = deEntrada(memoria.leer(CLAVE), ES_BUSCADOR ? [] : (navigator.languages ?? []))
const oyentes = new Set<() => void>()
/** Para los lectores de pantalla, y para que el navegador no ofrezca traducir. El título no cambia: es el que ve Google. */
const decirlo = () => void (document.documentElement.lang = actual)
decirlo()

export const elegirIdioma = (nuevo: Idioma) => {
  actual = nuevo
  // Solo se recuerda lo elegido: mientras tanto manda el móvil.
  memoria.guardar(CLAVE, nuevo)
  decirlo()
  oyentes.forEach((avisar) => avisar())
}

const suscribir = (avisar: () => void) => {
  oyentes.add(avisar)
  return () => void oyentes.delete(avisar)
}
export const useIdioma = () => useSyncExternalStore(suscribir, () => actual)
export const useTextos = () => TEXTOS[useIdioma()]
