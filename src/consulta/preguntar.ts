import { registrar } from '../fallos/registro.ts'
import type { Motivo } from './avisos.ts'
import type { Aviso, Busqueda } from './protocolo.ts'

export class ErrorConsulta extends Error {
  readonly motivo: Motivo
  constructor(motivo: Motivo) {
    super(motivo)
    this.motivo = motivo
  }
}

/** Una línea ilegible se salta: lo que ya ha llegado, y lo que falta, sigue valiendo. */
const leerLinea = (linea: string): Aviso | null => {
  try {
    return JSON.parse(linea) as Aviso
  } catch (causa) {
    registrar('consulta', causa)
    return null
  }
}

/** Junta los trozos que llegan por la red en líneas completas. */
export async function* leerAvisos(cuerpo: ReadableStream<Uint8Array>): AsyncGenerator<Aviso> {
  const lector = cuerpo.getReader()
  const decodificador = new TextDecoder()
  let resto = ''
  try {
    while (true) {
      const { done, value } = await lector.read()
      if (done) return
      const lineas = (resto + decodificador.decode(value, { stream: true })).split('\n')
      resto = lineas.pop()!
      for (const linea of lineas) {
        const aviso = linea ? leerLinea(linea) : null
        if (aviso) yield aviso
      }
    }
  } finally {
    // Si quien lee lo deja a medias, el Worker se entera y deja de gastar.
    lector.cancel().catch(() => {})
  }
}

export async function* preguntar(busqueda: Busqueda, codigo: string, signal: AbortSignal): AsyncGenerator<Aviso> {
  const respuesta = await fetch('/api/consulta', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...busqueda, codigo }),
    signal,
  })
  if (!respuesta.ok || !respuesta.body) {
    // Ha contestado alguien, así que red hay: si no dice el motivo, el problema es del servidor.
    const { motivo = 'servicio' } = (await respuesta.json().catch(() => ({}))) as { motivo?: Motivo }
    throw new ErrorConsulta(motivo)
  }
  yield* leerAvisos(respuesta.body)
}
