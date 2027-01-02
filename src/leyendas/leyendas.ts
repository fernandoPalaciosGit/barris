import type { IdLeyenda } from '@pobles/textos/leyendas'
import type { Lienzo } from '../mapa/camara.ts'
import type { TipoGesto } from './gestos.ts'

type Sitio = [x: number, z: number]
export type Leyenda = {
  id: IdLeyenda
  clase: 'leyenda' | 'historia' | 'dicho'
  /** Lo que también la despierta, además de un toque. */
  gesto: TipoGesto
  /** Ancho en píxeles del dibujo a tamaño completo. */
  ancho: number
  /**
   * Dónde está, en unidades del mapa. Palma no es una isla: alrededor sigue Mallorca, y solo hay mar libre en la bahía,
   * al sur de ella y detrás de la sierra. Hay una prueba que mira que ninguna pise tierra.
   */
  dePie: Sitio
  tumbada: Sitio
  /** Sitio del mapa hacia el que hay que empujarla. */
  hacia?: Sitio
}

const BARCELONA: Sitio = [-105, -1594]
const SON_SUNYER: Sitio = [375, 500]

/** Por orden de aparición: la primera solo pide un toque y se ve nada más abrir. */
export const LEYENDAS: Leyenda[] = [
  { id: 'vapor', clase: 'historia', gesto: 'tocar', ancho: 138, dePie: [350, 720], tumbada: [390, 700] },
  { id: 'dragon', clase: 'dicho', gesto: 'frotar', ancho: 126, dePie: [130, 930], tumbada: [160, 700] },
  { id: 'capa', clase: 'leyenda', gesto: 'empujar', ancho: 120, dePie: [250, -830], tumbada: [-330, -330], hacia: BARCELONA },
  { id: 'hondero', clase: 'historia', gesto: 'tensar', ancho: 136, dePie: [400, 960], tumbada: [380, 900] },
  { id: 'avion', clase: 'historia', gesto: 'empujar', ancho: 128, dePie: [60, -620], tumbada: [-570, -170], hacia: SON_SUNYER },
  { id: 'rosa', clase: 'historia', gesto: 'girar', ancho: 124, dePie: [260, 1260], tumbada: [170, 1070] },
  { id: 'invisible', clase: 'leyenda', gesto: 'esperar', ancho: 134, dePie: [-130, -900], tumbada: [-640, -420] },
]
export const leyenda = (id: IdLeyenda) => LEYENDAS.find((l) => l.id === id)!

/** Dónde va «sa Roqueta», que se lee en lo más lejano: el centro de su primera línea. */
export const sitioRoqueta = ({ ancho, alto }: Lienzo): Sitio => {
  if (ancho <= alto) return [5, 1030]
  // En un móvil tumbado no cabe en la bahía: va a poniente.
  return alto <= 500 ? [-1020, 640] : [50, 920]
}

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
