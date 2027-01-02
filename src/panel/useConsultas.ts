import { useEffect, useRef, useState } from 'react'
import type { Motivo } from '../consulta/avisos.ts'
import { ErrorConsulta, preguntar } from '../consulta/preguntar.ts'
import { HORAS_PARA_RECUPERAR, type Busqueda } from '../consulta/protocolo.ts'
import { sumar, VACIA, type Respuesta } from '../consulta/respuesta.ts'
import { registrar } from '../fallos/registro.ts'
import * as memoria from '../memoria.ts'
import { leerPalabra, olvidarPalabra, recordarPalabra, usePalabra } from '../palabra.ts'

export type Consulta = { busqueda: Busqueda; respuesta: Respuesta; error?: Motivo; /** La conexión se ha cerrado: lo encontrado ya está guardado. */ cerrada?: boolean; /** Títulos que alguien ha quitado después desde este móvil. */ quitados?: string[] }
/** Lo que se escribe para buscar. Sin `codigo`, vale la palabra que ya se recuerda. */
export type Paso = { codigo?: string; quien: string }

/** La búsqueda que aún no ha terminado de llegar. El móvil puede cerrar la página mientras se está en otra app. */
const PENDIENTE = 'barris:busqueda'
/** La búsqueda sigue en el servidor: si se corta la conexión, se vuelve a enganchar. */
const REENGANCHES = 8

/** Con la pantalla encendida se ve cómo va. Donde no se puede, no pasa nada. */
const mantenerDespierta = () => navigator.wakeLock?.request('screen').catch(() => null)

/** Espera cada vez más y, si la app no está a la vista, a que vuelva: hasta entonces el móvil no deja usar la red. */
const antesDeVolver = async (intento: number, senal: AbortSignal) => {
  await new Promise((listo) => setTimeout(listo, Math.min(500 * 2 ** (intento - 1), 10_000)))
  if (!document.hidden || senal.aborted) return
  await new Promise<void>((listo) => {
    const fin = new AbortController()
    const mirar = () => {
      if (document.hidden && !senal.aborted) return
      fin.abort()
      listo()
    }
    document.addEventListener('visibilitychange', mirar, { signal: fin.signal })
    senal.addEventListener('abort', mirar, { signal: fin.signal })
  })
}

type Pendiente = { id: string; busqueda: Busqueda; empezada: number }
const leerPendiente = (): Pendiente | null => {
  try {
    const pendiente = JSON.parse(memoria.leer(PENDIENTE) ?? 'null') as Pendiente | null
    return pendiente?.id && pendiente.busqueda && Date.now() - pendiente.empezada < HORAS_PARA_RECUPERAR * 3_600_000 ? pendiente : null
  } catch {
    return null
  }
}

/** Guarda lo encontrado en cada pueblo: al volver a él sigue ahí. */
export function useConsultas() {
  const [consultas, setConsultas] = useState<Record<string, Consulta>>({})
  const conocida = usePalabra() !== ''
  const corte = useRef<AbortController>(null)

  /** Sin `paso`, sigue la que quedó a medias, sin empezar otra. */
  const lanzar = async (id: string, busqueda: Busqueda, paso?: Paso) => {
    const retomar = !paso
    const codigo = paso?.codigo ?? leerPalabra()
    corte.current?.abort()
    const mio = new AbortController()
    corte.current = mio
    const poner = (cambio: (c: Consulta) => Consulta) => setConsultas((todas) => ({ ...todas, [id]: cambio(todas[id]) }))
    const cortar = (c: Consulta): Consulta => (c.respuesta.estado === 'en-curso' ? { ...c, respuesta: { ...c.respuesta, estado: 'cortada' } } : c)
    const acabar = (cambio: (c: Consulta) => Consulta) => {
      memoria.olvidar(PENDIENTE)
      poner(cambio)
    }
    poner(() => ({ busqueda, respuesta: VACIA }))
    if (!retomar) memoria.guardar(PENDIENTE, JSON.stringify({ id, busqueda, empezada: Date.now() } satisfies Pendiente))
    const despierta = mantenerDespierta()
    // El primer sí del servidor ya demuestra que la palabra vale, aunque luego se corte la red.
    let aceptada = retomar
    const alAceptar = () => {
      if (!aceptada) recordarPalabra(codigo)
      aceptada = true
    }
    try {
      for (let intento = 0; ; intento++) {
        try {
          // Al volver, el servidor repite todo desde el principio.
          let respuesta = VACIA
          for await (const aviso of preguntar({ ...busqueda, ...(paso && { quien: paso.quien, codigo }), ...((retomar || intento > 0) && { recuperar: true }) }, mio.signal, alAceptar)) {
            respuesta = sumar(respuesta, aviso)
            const actual = respuesta
            poner((c) => ({ ...c, respuesta: actual }))
          }
          if (respuesta.estado === 'en-curso') throw new TypeError('sin final')
          return acabar((c) => ({ ...c, cerrada: true }))
        } catch (causa) {
          if (mio.signal.aborted) return poner(cortar)
          const motivo = causa instanceof ErrorConsulta ? causa.motivo : 'red'
          const pasajero = motivo === 'red' || (intento > 0 && (motivo === 'limite' || motivo === 'servicio' || motivo === 'sin-base'))
          // Si ni la primera petición llegó, no hay nada que esperar: un intento más, por si salió justo al cambiar de app.
          if (pasajero && intento < (aceptada ? REENGANCHES : 1)) {
            await antesDeVolver(intento + 1, mio.signal)
            if (mio.signal.aborted) return poner(cortar)
            continue
          }
          const error = motivo === 'corte' && !aceptada ? 'red' : motivo
          if (error === 'codigo') olvidarPalabra()
          if (error === 'servicio' || !(causa instanceof ErrorConsulta)) registrar('consulta', causa)
          const conError = (c: Consulta): Consulta => (c.respuesta.estado === 'lista' ? c : { ...cortar(c), error })
          // Sin red puede seguir en marcha en el servidor: la próxima vez que se abra la app se vuelve a mirar.
          return pasajero && aceptada ? poner(conError) : acabar(conError)
        }
      }
    } finally {
      void despierta?.then((bloqueo) => bloqueo?.release()).catch(() => {})
    }
  }

  const retomada = useRef(false)
  useEffect(() => {
    if (retomada.current) return
    retomada.current = true
    const pendiente = leerPendiente()
    // oxlint-disable-next-line react/set-state-in-effect -- arranca una petición, no deriva estado.
    if (pendiente) void lanzar(pendiente.id, pendiente.busqueda)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir la app.
  }, [])

  /** Lo quitado tampoco se enseña entre lo recién encontrado. */
  const olvidar = (id: string, titulo: string) =>
    setConsultas((todas) => (todas[id] ? { ...todas, [id]: { ...todas[id], quitados: [...(todas[id].quitados ?? []), titulo] } } : todas))

  const buscandoEn = Object.values(consultas).find((c) => c.respuesta.estado === 'en-curso' && !c.error)?.busqueda.pueblo
  return { consultas, buscandoEn, lanzar, olvidar, conocida }
}
