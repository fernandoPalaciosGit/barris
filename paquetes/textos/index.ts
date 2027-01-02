import originales from './original/pueblos.json' with { type: 'json' }

/** El castellano es el original; los demás son traducciones suyas, en traducciones/<idioma>/. */
export const IDIOMAS = ['es', 'ca', 'en', 'de', 'sv', 'lv'] as const
export type Idioma = (typeof IDIOMAS)[number]

/** Valores que llevan las visitas. Son claves: las apps los guardan, así que no se traducen ni se cambian. */
export const COMPANIAS = ['Con mis padres', 'Con niños', 'En pareja', 'A mi aire'] as const
export const ANDARES = ['Casi nada', 'Un paseo', 'Media jornada'] as const
export const TEMAS = ['Naturaleza escondida', 'Raíces y linajes', 'Oficios y piedra', 'Leyendas y lugares con nombre', 'Mercado y mesa', 'Fiesta y tradición'] as const

/** Respalda el texto. pobles no la enseña. */
export type Fuente = [titulo: string, url: string]

/**
 * Lo que se cuenta de un pueblo. Dos reglas:
 * - El lema lleva el origen más probable del nombre. Si nadie lo sabe, lo dice o habla de otra cosa.
 * - Las leyendas se cuentan en los párrafos, y se dice que lo son.
 */
export type Presentacion = {
  /** Lo que significa el pueblo, en una línea. */
  lema: string
  parrafos: string[]
  /** Qué se ve en el escudo, en pocas palabras. Las barriadas no tienen. */
  figuras?: string
  fuentes: Fuente[]
}

/** Lo que se puede hacer en un pueblo todo el año. */
export type Visita = {
  /** Une la visita con sus traducciones. No cambia aunque cambie el título. */
  id: string
  titulo: string
  /** Lo que se recuerda, en una o dos frases. */
  dato: string
  /** Quién, cuándo y por qué. */
  historia: string
  /** Uno o dos. */
  temas: (typeof TEMAS)[number][]
  andar: (typeof ANDARES)[number]
  /** Con quién se disfruta. */
  companias: (typeof COMPANIAS)[number][]
  /** De 1 a 12. Si falta, vale todo el año. */
  meses?: number[]
  /** 0 es domingo. Si falta, vale cualquier día. */
  dias?: number[]
  donde: string
  lugar: [latitud: number, longitud: number]
  /** Lo que conviene confirmar, y con quién. */
  antes?: string
  fuentes: Fuente[]
  /** Último día en que se comprobó, AAAA-MM-DD. */
  comprobado: string
}

/** Los textos de un pueblo en otro idioma. Lo demás se toma del original. */
export type Traduccion = Omit<Presentacion, 'fuentes'> & {
  /** Del castellano que se tradujo. Si ya no coincide, una prueba avisa de que hay que repasarla. */
  huella: string
  /** Por el id de cada visita. */
  visitas: Record<string, Pick<Visita, 'titulo' | 'dato' | 'historia' | 'donde' | 'antes'>>
}

/** En castellano y por código. Va con la app, sin esperar. Falta en los sitios que están por escribir. */
export const PRESENTACIONES = originales as unknown as Record<string, Presentacion | undefined>

/** En castellano. Se descargan aparte, pueblo a pueblo. Sin escribir, no hay ninguna. */
export const visitasDe = async (pueblo: string): Promise<Visita[]> => (!PRESENTACIONES[pueblo] ? [] : (await import(`./original/visitas/${pueblo}.json`)).default)

/** Se descarga aparte, por pueblo e idioma. */
export const traduccionDe = async (idioma: Exclude<Idioma, 'es'>, pueblo: string): Promise<Traduccion> =>
  (await import(`./traducciones/${idioma}/${pueblo}.json`)).default

export const traducirPresentacion = (original: Presentacion, { lema, parrafos, figuras }: Traduccion): Presentacion => ({ ...original, lema, parrafos, figuras })

export const traducirVisitas = (originales: Visita[], { visitas }: Traduccion): Visita[] => originales.map((visita) => ({ ...visita, ...visitas[visita.id] }))
