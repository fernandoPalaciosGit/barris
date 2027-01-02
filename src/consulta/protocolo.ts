import type { ANDARES, COMPANIAS, Idioma, TEMAS } from '@pobles/textos'

/** Contrato entre la web y el Worker. La respuesta es un aviso JSON por línea. */
export const HONDURAS = ['Una curiosidad', 'Con su historia', 'A fondo'] as const
export const MAX_TEMAS = 2
export const MAX_DIAS = 14
/** Letras de la firma de quien busca. */
export const MAX_QUIEN = 24
/** Lo que se puede volver a pedir sin pagar otra búsqueda. */
export const HORAS_PARA_RECUPERAR = 12

export type Busqueda = {
  pueblo: string
  /** Primer y último día, en formato AAAA-MM-DD. */
  desde: string
  hasta: string
  compania: (typeof COMPANIAS)[number]
  andar: (typeof ANDARES)[number]
  /** De uno a MAX_TEMAS, sin repetir. */
  temas: (typeof TEMAS)[number][]
  hondura: (typeof HONDURAS)[number]
  /** En el que se escribe la respuesta. */
  idioma: Idioma
}

/** Cómo es la salida, sin el pueblo ni el idioma. Ordena las visitas y completa la búsqueda. */
export type Gustos = Omit<Busqueda, 'pueblo' | 'idioma'>

/** Un hallazgo de la base, en la lengua pedida. El texto lleva las marcas que lee respuesta.ts. */
export type Guardado = Pick<Busqueda, 'temas' | 'compania' | 'andar'> & {
  id: number
  texto: string
  fuentes: { url: string; titulo: string }[]
  /** Con qué nombre firmó quien lo buscó. */
  quien?: string
  /** De 1 a 12, si es de temporada. */
  meses?: number[]
  /** Si es un acto con días concretos. */
  fechas?: { desde: string; hasta: string }
}

export type Aviso =
  | { tipo: 'busca'; consulta: string }
  | { tipo: 'texto'; texto: string }
  | { tipo: 'cita'; url: string; titulo: string; fragmento: string }
  | { tipo: 'fin' }
  | { tipo: 'error'; motivo: MotivoCorte }

/** Lo que manda la web. `recuperar`: seguir una búsqueda que ya empezó, sin empezar otra. No pide la palabra. */
export type Peticion = Busqueda & { codigo?: string; quien?: string; recuperar?: boolean }

/** Por qué una respuesta no llega al final. «cuenta»: la clave no vale o no queda saldo. */
export type MotivoCorte = 'corte' | 'rechazo' | 'servicio' | 'cuenta'
/** «corte»: se quería recuperar una búsqueda que ya no está. */
export type MotivoHttp = 'sin-configurar' | 'sin-base' | 'codigo' | 'limite' | 'tope' | 'peticion' | 'servicio' | 'corte'

/** Va con la lista de un pueblo: «no» cuando la familia ha hecho ya todas las búsquedas del día. */
export const CABECERA_QUEDAN = 'x-quedan-busquedas'
