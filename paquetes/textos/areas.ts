import ca from './areas/ca.json' with { type: 'json' }
import de from './areas/de.json' with { type: 'json' }
import en from './areas/en.json' with { type: 'json' }
import es from './areas/es.json' with { type: 'json' }
import lv from './areas/lv.json' with { type: 'json' }
import sv from './areas/sv.json' with { type: 'json' }
import type { Fuente, Idioma } from './index.ts'

export type IdArea = keyof typeof es
/** Los distritos de Palma: de dónde viene el nombre de cada uno, o cómo se hizo. El castellano es el original. */
export const TEXTOS_AREAS: Record<Idioma, Record<IdArea, string>> = { es, ca, en, de, sv, lv }

/** De dónde sale cada uno. La app no las enseña. */
export const FUENTES_AREAS: Record<IdArea, Fuente[1][]> = {
  centre: ['https://www.enciclopedia.cat/gran-enciclopedia-catalana/palma-1'],
  ponent: ['https://www.enciclopedia.cat/gran-enciclopedia-catalana/palma-1'],
  nord: ['https://www.mallorcadiario.com/establiments'],
  llevant: ['https://www.enciclopedia.cat/gran-enciclopedia-catalana/palma-1'],
  platja: ['https://www.menorca.info/balears/economico/2016/10/07/1526564/monumento-bouvy-1.html'],
}
