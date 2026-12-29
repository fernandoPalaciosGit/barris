import type { IdLeyenda } from '@pobles/textos/leyendas'
import type { TipoGesto } from './gestos.ts'

type Sitio = [x: number, z: number]
export type Leyenda = {
  id: IdLeyenda
  clase: 'leyenda' | 'historia' | 'dicho'
  /** Lo que también la despierta, además de un toque. */
  gesto: TipoGesto
  /** Ancho en píxeles del dibujo a tamaño completo. */
  ancho: number
  /** Dónde está, en unidades del mapa: con la pantalla de pie, el mar libre queda arriba y abajo; tumbada, a los lados. */
  dePie: Sitio
  tumbada: Sitio
  /** Sitio del mapa hacia el que hay que empujarla. */
  hacia?: Sitio
}

const BARCELONA: Sitio = [-105, -1594]
const SON_SUNYER: Sitio = [375, 500]

/** Por orden de aparición: la primera solo pide un toque y se ve nada más abrir. */
export const LEYENDAS: Leyenda[] = [
  { id: 'vapor', clase: 'historia', gesto: 'tocar', ancho: 138, dePie: [330, 640], tumbada: [360, 560] },
  { id: 'dragon', clase: 'dicho', gesto: 'frotar', ancho: 126, dePie: [120, 860], tumbada: [130, 640] },
  { id: 'capa', clase: 'leyenda', gesto: 'empujar', ancho: 120, dePie: [640, -330], tumbada: [270, -60], hacia: BARCELONA },
  { id: 'hondero', clase: 'historia', gesto: 'tensar', ancho: 136, dePie: [400, 1120], tumbada: [1080, 660] },
  { id: 'avion', clase: 'historia', gesto: 'empujar', ancho: 128, dePie: [240, -520], tumbada: [-330, 330], hacia: SON_SUNYER },
  { id: 'rosa', clase: 'historia', gesto: 'girar', ancho: 124, dePie: [840, 1030], tumbada: [1310, 400] },
  { id: 'invisible', clase: 'leyenda', gesto: 'esperar', ancho: 134, dePie: [700, -650], tumbada: [1080, 0] },
]
export const leyenda = (id: IdLeyenda) => LEYENDAS.find((l) => l.id === id)!

/** Cuántas por descubrir hay a la vez en el mar. */
const PENDIENTES = 2

/** Las que ya se han descubierto en este móvil. */
export const leerHalladas = (guardado: string | null): string[] => {
  try {
    const { halladas } = JSON.parse(guardado ?? '')
    if (Array.isArray(halladas)) return halladas
  } catch {
    // Primera vez, o algo que no escribimos nosotros.
  }
  return []
}

/** Las descubiertas se quedan en el mar, y con cada una asoma la siguiente. */
export const aLaVista = (halladas: string[]): Leyenda[] => {
  const pendientes = LEYENDAS.filter(({ id }) => !halladas.includes(id)).slice(0, PENDIENTES)
  return LEYENDAS.filter((l) => halladas.includes(l.id) || pendientes.includes(l))
}

/** Parte del ancho de la isla que ocupa una figura de 138 con la isla entera a la vista. */
const PARTE = 0.2
/** Al alejarse encogen algo menos que el mapa, para que se sigan distinguiendo. */
const APEGO = 0.75

/** Escala de las figuras. `isla` es el ancho de la isla en píxeles vista entera, y `k` las veces que se ha alejado la vista desde ahí. */
export const escalaFigura = (isla: number, k: number) => Math.min(1, (Math.min(0.8, (isla * PARTE) / 138)) * k ** -APEGO)
