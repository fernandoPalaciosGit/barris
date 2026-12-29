import { MAX_MENSAJE, type Fallo } from './protocolo.ts'

/** Un fallo que se repite en cada fotograma no puede convertirse en mil avisos. */
const MAX_POR_VISITA = 10
const vistos = new Set<string>()

/** Quita lo que diría qué se estaba mirando: la dirección y los códigos de municipio. */
const limpio = (texto: string) => texto.replaceAll(location.origin, '').replace(/\d{5}(?=[-.])/g, '#')

export const describir = (causa: unknown) => {
  if (!(causa instanceof Error)) return limpio(String(causa)).slice(0, MAX_MENSAJE)
  // El mensaje de un JSON mal formado cita el texto, que puede ser de una búsqueda.
  const dice = causa instanceof SyntaxError ? causa.name : `${causa.name}: ${causa.message}`
  const donde = /\/assets\/[^\s)]+/.exec(causa.stack ?? '')?.[0]
  return limpio(donde ? `${dice} en ${donde}` : dice).slice(0, MAX_MENSAJE)
}

/** Apunta un fallo en el registro del Worker. Nunca lanza ni espera: lo que falla ya es bastante. */
export const registrar = (sitio: Fallo['sitio'], causa: unknown) => {
  const mensaje = describir(causa)
  // Sin red no es un fallo de la app. Los avisos de ResizeObserver son ruido del navegador.
  if (!navigator.onLine || /ResizeObserver/.test(mensaje) || vistos.has(mensaje) || vistos.size >= MAX_POR_VISITA) return
  vistos.add(mensaje)
  if (!import.meta.env.PROD) return
  const version = document.querySelector<HTMLMetaElement>('meta[name="version"]')?.content ?? ''
  fetch('/api/fallo', {
    method: 'POST',
    keepalive: true,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sitio, mensaje, version } satisfies Fallo),
  }).catch(() => {})
}

/** Lo que nadie recoge también se apunta. */
export const vigilar = () => {
  window.addEventListener('error', (e) => registrar('suelto', e.error ?? e.message))
  window.addEventListener('unhandledrejection', (e) => registrar('suelto', e.reason))
}
