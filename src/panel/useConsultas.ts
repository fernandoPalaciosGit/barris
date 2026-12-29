import { useRef, useState } from 'react'
import type { Motivo } from '../consulta/avisos.ts'
import { ErrorConsulta, preguntar } from '../consulta/preguntar.ts'
import type { Busqueda } from '../consulta/protocolo.ts'
import { sumar, VACIA, type Respuesta } from '../consulta/respuesta.ts'
import { registrar } from '../fallos/registro.ts'
import * as memoria from '../memoria.ts'

export type Consulta = { busqueda: Busqueda; respuesta: Respuesta; error?: Motivo; /** La conexión se ha cerrado: lo encontrado ya está guardado. */ cerrada?: boolean }

const CODIGO = 'barris:codigo'

/** Si el móvil se bloquea solo a mitad, corta la conexión y se pierde la búsqueda. Donde no se puede, no pasa nada. */
const mantenerDespierta = () => navigator.wakeLock?.request('screen').catch(() => null)

/** Guarda lo encontrado en cada pueblo: al volver a él sigue ahí. */
export function useConsultas() {
  const [consultas, setConsultas] = useState<Record<string, Consulta>>({})
  /** La última palabra que el servidor aceptó en este móvil. */
  const [palabra, setPalabra] = useState(() => memoria.leer(CODIGO) ?? '')
  const corte = useRef<AbortController>(null)

  const guardar = (nueva: string) => {
    if (nueva) memoria.guardar(CODIGO, nueva)
    else memoria.olvidar(CODIGO)
    setPalabra(nueva)
  }

  const lanzar = async (id: string, busqueda: Busqueda, codigo = palabra) => {
    corte.current?.abort()
    const mio = new AbortController()
    corte.current = mio
    const poner = (cambio: (c: Consulta) => Consulta) => setConsultas((todas) => ({ ...todas, [id]: cambio(todas[id]) }))
    const cortar = (c: Consulta): Consulta => (c.respuesta.estado === 'en-curso' ? { ...c, respuesta: { ...c.respuesta, estado: 'cortada' } } : c)
    poner(() => ({ busqueda, respuesta: VACIA }))
    const despierta = mantenerDespierta()
    let aceptada = codigo === palabra
    try {
      for await (const aviso of preguntar(busqueda, codigo, mio.signal)) {
        // El primer aviso ya demuestra que la palabra vale, aunque luego se corte la red.
        if (!aceptada) guardar(codigo)
        aceptada = true
        poner((c) => ({ ...c, respuesta: sumar(c.respuesta, aviso) }))
      }
      // Si la red se corta sin aviso final, no se queda buscando para siempre.
      poner((c) => ({ ...cortar(c), cerrada: true }))
    } catch (causa) {
      if (mio.signal.aborted) return poner(cortar)
      const error = causa instanceof ErrorConsulta ? causa.motivo : 'red'
      if (error === 'servicio' || !(causa instanceof ErrorConsulta)) registrar('consulta', causa)
      if (error === 'codigo') guardar('')
      poner((c) => ({ ...cortar(c), error }))
    } finally {
      void despierta?.then((bloqueo) => bloqueo?.release()).catch(() => {})
    }
  }

  const buscandoEn = Object.values(consultas).find((c) => c.respuesta.estado === 'en-curso' && !c.error)?.busqueda.pueblo
  return { consultas, buscandoEn, lanzar, conocida: palabra !== '' }
}
