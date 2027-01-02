import { useSyncExternalStore } from 'react'
import * as memoria from './memoria.ts'

// La palabra de la familia. Se escribe una vez, donde haga falta primero, y vale desde entonces en toda la app.

const CODIGO = 'barris:codigo'
/** Si el navegador no deja guardar, vale hasta que se cierre la página. */
let sinGuardar = ''
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((o) => o())

export const leerPalabra = () => memoria.leer(CODIGO) ?? sinGuardar

/** Solo la que el servidor ha dado por buena. */
export const recordarPalabra = (palabra: string) => {
  if (palabra === leerPalabra()) return
  memoria.guardar(CODIGO, palabra)
  sinGuardar = palabra
  avisar()
}

/** El servidor ya no la acepta: habrá que escribir la nueva. */
export const olvidarPalabra = () => {
  memoria.olvidar(CODIGO)
  sinGuardar = ''
  avisar()
}

const escuchar = (oyente: () => void) => {
  oyentes.add(oyente)
  // Otra pestaña también puede haberla aprendido.
  window.addEventListener('storage', oyente)
  return () => {
    oyentes.delete(oyente)
    window.removeEventListener('storage', oyente)
  }
}

/** Vacía mientras no se sepa. */
export const usePalabra = () => useSyncExternalStore(escuchar, leerPalabra)
