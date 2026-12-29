import type { ANDARES, COMPANIAS, Idioma, TEMAS } from '@pobles/textos'
import type { HONDURAS } from '../consulta/protocolo.ts'
import { ca } from './ca.ts'
import { de } from './de.ts'
import { en } from './en.ts'
import { es } from './es.ts'
import { lv } from './lv.ts'
import { sv } from './sv.ts'

/** Cada idioma en su lengua, para que lo reconozca quien lo busca. */
export const NOMBRES: Record<Idioma, string> = { es: 'Castellano', ca: 'Català', en: 'English', de: 'Deutsch', sv: 'Svenska', lv: 'Latviešu' }

/** Los valores de los filtros son claves: se guardan, viajan al Worker y no se traducen. Esto es lo que se lee. */
export type Opcion = (typeof COMPANIAS | typeof ANDARES | typeof TEMAS | typeof HONDURAS)[number]

export type Textos = typeof es
export const TEXTOS: Record<Idioma, Textos> = { es, ca, en, de, sv, lv }
