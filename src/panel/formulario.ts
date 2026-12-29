import { MAX_TEMAS, type Busqueda, type Gustos } from '../consulta/protocolo.ts'
import type { Textos } from '../idiomas/idiomas.ts'
import { decir } from './plazos.ts'

export type FormularioProps = { hoy: string; gustos: Gustos; onGustos: (cambio: Partial<Gustos>) => void }

/** Siempre queda al menos un tema; si se elige uno de más, sale el más antiguo. */
export const elegirTemas = (antes: Gustos['temas'], ahora: Gustos['temas']): Gustos['temas'] =>
  ahora.length === 0 ? antes : ahora.slice(-MAX_TEMAS)

/** Compara lo pedido, no la lengua: cambiarla no vuelve a pagar lo ya encontrado. */
export const mismaBusqueda = (a: Busqueda, b: Busqueda) =>
  a.pueblo === b.pueblo &&
  a.desde === b.desde &&
  a.hasta === b.hasta &&
  a.compania === b.compania &&
  a.andar === b.andar &&
  a.hondura === b.hondura &&
  a.temas.join() === b.temas.join()

/** «Con mis padres, este fin de semana. Naturaleza escondida. Mercado y mesa.» */
export const resumir = (gustos: Gustos, hoy: string, t: Textos) =>
  // El mes corto ya acaba en punto en algunas lenguas: «5 de gen.».
  `${t.opciones[gustos.compania]}, ${decir(gustos, hoy, t).replace(/\.$/, '')}. ${gustos.temas.map((tema) => t.opciones[tema]).join('. ')}.`
