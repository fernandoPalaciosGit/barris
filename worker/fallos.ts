import { MAX_MENSAJE, SITIOS, type Fallo } from '../src/fallos/protocolo.ts'

const MAX_CUERPO = 1000

export const leerFallo = (texto: string): Fallo | null => {
  if (texto.length > MAX_CUERPO) return null
  try {
    const { sitio, mensaje, version } = JSON.parse(texto) as Record<string, unknown>
    if (typeof mensaje !== 'string' || typeof version !== 'string') return null
    if (!SITIOS.includes(sitio as Fallo['sitio'])) return null
    return { sitio: sitio as Fallo['sitio'], mensaje: mensaje.slice(0, MAX_MENSAJE), version: version.slice(0, 40) }
  } catch {
    return null
  }
}

/** Deja el fallo de un navegador en el registro del Worker. Contesta siempre lo mismo: a la web le da igual. */
export const anotarFallo = async (request: Request, limite: RateLimit): Promise<Response> => {
  const hecho = new Response(null, { status: 204 })
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return hecho
  if (Number(request.headers.get('content-length') ?? Infinity) > MAX_CUERPO) return hecho
  const { success } = await limite.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' })
  const fallo = success ? leerFallo(await request.text()) : null
  if (fallo) console.error(JSON.stringify({ tipo: 'navegador', ...fallo, navegador: request.headers.get('user-agent') }))
  return hecho
}
