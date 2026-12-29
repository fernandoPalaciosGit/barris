import type { Fuente, Idioma } from './index.ts'
import ca from './leyendas/ca.json' with { type: 'json' }
import de from './leyendas/de.json' with { type: 'json' }
import en from './leyendas/en.json' with { type: 'json' }
import es from './leyendas/es.json' with { type: 'json' }
import lv from './leyendas/lv.json' with { type: 'json' }
import sv from './leyendas/sv.json' with { type: 'json' }

/** El identificador de cada leyenda no cambia nunca: las apps lo guardan. */
export type IdLeyenda = keyof typeof es.leyendas
export type TextosLeyendas = typeof es
/** Leyendas del mar de Mallorca. El castellano es el original. Va aparte de index.ts para que no pese al abrir la app. */
export const TEXTOS_LEYENDAS: Record<Idioma, TextosLeyendas> = { es, ca, en, de, sv, lv }

const LLEGENDES_DE_LA_MAR = 'https://festes.org/backoffice/uploads/media/llegendesmarCaramella.pdf'

/** De dónde sale cada una. pobles no las enseña. */
export const FUENTES_LEYENDAS: Record<IdLeyenda, Fuente[1][]> = {
  vapor: ['https://serradetramuntana.net/-/hivernamallorca'],
  capa: [LLEGENDES_DE_LA_MAR],
  avion: ['https://www.eltemps.cat/documents/el-temps_2001_08_0894_0040.pdf', 'https://www.enciclopedia.cat/esportpedia/salvador-hedilla-pineda'],
  invisible: [LLEGENDES_DE_LA_MAR],
  dragon: ['https://en.wikipedia.org/wiki/Dragonera'],
  hondero: ['https://maryjones.us/ctexts/classical_strabo_3_5.html'],
  rosa: ['https://www.enciclopedia.cat/EC-GEC-0020595'],
}
