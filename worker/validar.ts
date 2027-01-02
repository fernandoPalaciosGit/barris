import { ANDARES, COMPANIAS, IDIOMAS, TEMAS, type Idioma } from '@pobles/textos'
import { PUEBLOS as CATALOGO } from '../src/pueblos/pueblos.ts'
import { HONDURAS, MAX_DIAS, MAX_QUIEN, MAX_TEMAS, type Busqueda } from '../src/consulta/protocolo.ts'
import { diasEntre, esFecha } from '../src/consulta/fechas.ts'

export const esIdioma = (valor: unknown): valor is Idioma => IDIOMAS.includes(valor as Idioma)
const MAX_ANTELACION = 365
const PUEBLOS = new Map(CATALOGO.map((p) => [p.nombre, p.id]))
export const esPueblo = (valor: unknown): valor is string => typeof valor === 'string' && PUEBLOS.has(valor)
/** Lo que se guarda en la base: el nombre puede cambiar de grafía, y el identificador no. */
export const idDe = (pueblo: string) => PUEBLOS.get(pueblo)!
const esta = <T extends string>(lista: readonly T[], valor: unknown): valor is T => lista.includes(valor as T)

/** La firma de quien busca. La lee cualquiera en la ficha, así que solo letras y corta. */
export const leerQuien = (cuerpo: unknown): string | null => {
  const { quien } = (cuerpo ?? {}) as { quien?: unknown }
  const nombre = typeof quien === 'string' ? quien.trim().replace(/\s+/g, ' ') : ''
  return nombre.length <= MAX_QUIEN && /^\p{L}[\p{L}\p{M}'’. -]*$/u.test(nombre) ? nombre : null
}

/** Solo valores conocidos: nadie puede usar la clave para preguntar otra cosa. */
export const validar = (cuerpo: unknown, hoy: string): Busqueda | null => {
  if (typeof cuerpo !== 'object' || cuerpo === null) return null
  const { pueblo, desde, hasta, compania, andar, temas, hondura, idioma } = cuerpo as Record<string, unknown>
  if (!esPueblo(pueblo)) return null
  if (!esta(COMPANIAS, compania) || !esta(ANDARES, andar) || !esta(HONDURAS, hondura)) return null
  if (!esFecha(desde) || !esFecha(hasta)) return null
  if (desde < hoy || hasta < desde || diasEntre(desde, hasta) >= MAX_DIAS || diasEntre(hoy, hasta) > MAX_ANTELACION) return null
  if (!Array.isArray(temas) || temas.length < 1 || temas.length > MAX_TEMAS || new Set(temas).size !== temas.length) return null
  if (!temas.every((t) => esta(TEMAS, t))) return null
  // Una pestaña de antes no manda idioma, y una más nueva que el Worker puede mandar uno que aún no conoce.
  // En el orden de la lista, para que «A y B» y «B y A» compartan la respuesta guardada.
  return { pueblo, desde, hasta, compania, andar, temas: TEMAS.filter((t) => temas.includes(t)), hondura, idioma: esIdioma(idioma) ? idioma : 'es' }
}
