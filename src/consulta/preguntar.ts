import { registrar } from '../fallos/registro.ts'
import type { Motivo } from './avisos.ts'
import type { Aviso, Peticion } from './protocolo.ts'

export class ErrorConsulta extends Error {
  readonly motivo: Motivo
  constructor(motivo: Motivo) {
    super(motivo)
    this.motivo = motivo
  }
}

/** El Worker manda algo cada 2 segundos. Con tanto silencio la conexión está muerta, aunque el móvil no se haya enterado: pasa al volver de otra app. */
const SILENCIO_MS = 15_000

const sinSilencio = async <T>(promesa: Promise<T>): Promise<T> => {
  let reloj: ReturnType<typeof setTimeout> | undefined
  const silencio = new Promise<never>((_, falla) => {
    reloj = setTimeout(() => falla(new TypeError('silencio')), SILENCIO_MS)
  })
  try {
    return await Promise.race([promesa, silencio])
  } finally {
    clearTimeout(reloj)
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
      const { done, value } = await sinSilencio(lector.read())
      if (done) return
      const lineas = (resto + decodificador.decode(value, { stream: true })).split('\n')
      resto = lineas.pop()!
      for (const linea of lineas) {
        const aviso = linea ? leerLinea(linea) : null
        if (aviso) yield aviso
      }
    }
  } finally {
    // La búsqueda sigue en el servidor aunque nadie escuche.
    lector.cancel().catch(() => {})
  }
}

/** Ha contestado alguien, así que red hay: si no dice el motivo, el problema es del servidor. */
const motivoDe = async (respuesta: Response) => {
  const { motivo = 'servicio' } = (await respuesta.json().catch(() => ({}))) as { motivo?: Motivo }
  return new ErrorConsulta(motivo)
}

/** Quita un hallazgo para todo el mundo. */
export const retirar = async (id: number, codigo: string) => {
  const respuesta = await sinSilencio(fetch('/api/quitar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, codigo }) }))
  if (!respuesta.ok) throw await motivoDe(respuesta)
}

/** `alAceptar`: el servidor ha dado por buenas la palabra y la petición. */
export async function* preguntar(peticion: Peticion, signal: AbortSignal, alAceptar: () => void): AsyncGenerator<Aviso> {
  const respuesta = await sinSilencio(
    fetch('/api/consulta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(peticion),
      signal,
    }),
  )
  if (!respuesta.ok || !respuesta.body) throw await motivoDe(respuesta)
  alAceptar()
  yield* leerAvisos(respuesta.body)
}
