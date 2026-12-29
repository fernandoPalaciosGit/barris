import { ANDARES, type Visita } from '@pobles/textos'
import { diaDeSemana, sumarDias } from '../consulta/fechas.ts'
import type { Gustos } from '../consulta/protocolo.ts'
import type { Textos } from '../idiomas/idiomas.ts'

/** Lo que hace falta para saber si algo va con una salida. Lo tienen las visitas y los hallazgos. */
export type Filtrable = Pick<Visita, 'temas' | 'andar' | 'companias' | 'meses' | 'dias'> & {
  /** Solo un acto con días concretos. */
  fechas?: { desde: string; hasta: string }
}

const unDiaDelMes = (n: number) => `2027-${String(n).padStart(2, '0')}-01`
/** El 3 de enero de 2027 es domingo. */
const unDiaDeSemana = (n: number) => `2027-01-0${3 + n}`

export const cuando = ({ meses, dias, fechas }: Filtrable, t: Textos) =>
  fechas ? (fechas.desde === fechas.hasta ? t.fechas.dia(fechas.desde) : t.fechas.plazo(fechas.desde, fechas.hasta)) : t.visitas.cuando(dias?.map(unDiaDeSemana), meses?.map(unDiaDelMes))

const seAbre = ({ meses, dias, fechas }: Filtrable, desde: string, hasta: string) => {
  if (fechas) return fechas.desde <= hasta && fechas.hasta >= desde
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) {
    if ((meses?.includes(Number(dia.slice(5, 7))) ?? true) && (dias?.includes(diaDeSemana(dia)) ?? true)) return true
  }
  return false
}

/** En qué no coincide una visita con lo pedido, de lo que más pesa a lo que menos. */
export const reparos = (visita: Filtrable, { desde, hasta, compania, andar, temas }: Gustos, t: Textos): string[] =>
  [
    !seAbre(visita, desde, hasta) && t.visitas.otrasFechas(cuando(visita, t)),
    ANDARES.indexOf(visita.andar) > ANDARES.indexOf(andar) && t.visitas.masAndar(visita.andar),
    !visita.companias.includes(compania) && t.visitas.mejorCon(visita.companias),
    !visita.temas.some((t) => temas.includes(t)) && t.visitas.otroTema(visita.temas),
  ].filter((r) => r !== false)

export type Repartidas<T> = { encajan: T[]; otras: { visita: T; reparos: string[] }[] }

/** Ninguna visita se esconde: las que no coinciden van después y dicen por qué. */
export const repartir = <T extends Filtrable>(visitas: T[], gustos: Gustos, t: Textos): Repartidas<T> => {
  const todas = visitas.map((visita) => ({ visita, reparos: reparos(visita, gustos, t) }))
  return {
    encajan: todas.filter((v) => v.reparos.length === 0).map((v) => v.visita),
    otras: todas.filter((v) => v.reparos.length > 0).sort((a, b) => a.reparos.length - b.reparos.length),
  }
}
