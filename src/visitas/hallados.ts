import { ANDARES, COMPANIAS } from '@pobles/textos'
import type { Busqueda, Guardado } from '../consulta/protocolo.ts'
import { enPropuestas, type Fuente, type Propuesta, type Respuesta } from '../consulta/respuesta.ts'
import type { Filtrable } from './visitas.ts'

/** Un hallazgo en la lista del pueblo, junto a las visitas de siempre. */
export type Hallado = Filtrable & {
  clave: string
  propuesta: Propuesta
  fuentes: Fuente[]
  /** El de la base: sin él no se puede quitar. */
  id?: number
  /** Con qué nombre firmó quien lo buscó. */
  quien?: string
  /** Solo los de una búsqueda hecha ahora en este móvil. «sin-publicar» está guardado, pero los demás no lo ven. */
  marca?: 'nuevo' | 'sin-publicar'
}

/** Lo cómodo sirve para más gente: lo buscado con padres vale en pareja, y a uno a su aire le vale todo. */
const companias = (con: Busqueda['compania']) => COMPANIAS.filter((c) => c === con || c === 'A mi aire' || (con === 'Con mis padres' && c === 'En pareja'))

const deGuardado = ({ id, texto, fuentes, compania, ...resto }: Guardado): Hallado[] =>
  enPropuestas(texto).slice(0, 1).map((propuesta) => ({ ...resto, id, companias: companias(compania), clave: `guardado-${id}`, propuesta, fuentes }))

/** «Esta vez no» no es un hallazgo: no trae datos. */
const deBusqueda = ({ temas, compania, andar }: Busqueda, { texto, fuentes }: Respuesta): Hallado[] =>
  enPropuestas(texto)
    .filter(({ datos }) => datos.length > 0)
    .map((propuesta) => ({ temas, andar: ANDARES[ANDARES.indexOf(andar)], companias: companias(compania), clave: `nuevo-${propuesta.titulo}`, propuesta, fuentes }))

type Terminada = { busqueda: Busqueda; respuesta: Respuesta; quitados?: string[] }

/** Lo recién encontrado y lo guardado, sin repetir. `alDia`: lo guardado se ha leído después de acabar la búsqueda. */
export const juntar = (terminada: Terminada | null, guardados: Guardado[], alDia: boolean) => {
  const previos = guardados.flatMap(deGuardado)
  const recientes = terminada ? deBusqueda(terminada.busqueda, terminada.respuesta).filter((r) => !terminada.quitados?.includes(r.propuesta.titulo)) : []
  const esDe = (a: Hallado) => (b: Hallado) => a.propuesta.titulo === b.propuesta.titulo
  return {
    recientes: recientes.map((r): Hallado => {
      const guardado = previos.find(esDe(r))
      return guardado ? { ...guardado, marca: 'nuevo' } : { ...r, marca: alDia ? 'sin-publicar' : 'nuevo' }
    }),
    previos: previos.filter((p) => !recientes.some(esDe(p))),
  }
}
