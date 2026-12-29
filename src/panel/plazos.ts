import { diaDeSemana, diasEntre, sumarDias } from '../consulta/fechas.ts'
import { MAX_DIAS } from '../consulta/protocolo.ts'
import type { Textos } from '../idiomas/idiomas.ts'

export type Plazo = { desde: string; hasta: string }

/** Maneras corrientes de decir una fecha, ya convertidas en días. */
export const atajos = (hoy: string): { nombre: keyof Textos['fechas']['atajos']; plazo: Plazo }[] => {
  const semana = diaDeSemana(hoy)
  const sabado = sumarDias(hoy, 6 - semana)
  return [
    { nombre: 'hoy', plazo: { desde: hoy, hasta: hoy } },
    { nombre: 'manana', plazo: { desde: sumarDias(hoy, 1), hasta: sumarDias(hoy, 1) } },
    // El domingo, «este» ya se acaba.
    { nombre: semana === 0 ? 'findeQueViene' : 'finde', plazo: { desde: sabado, hasta: sumarDias(sabado, 1) } },
    { nombre: 'semana', plazo: { desde: hoy, hasta: sumarDias(hoy, 6) } },
  ]
}

export const decir = ({ desde, hasta }: Plazo, hoy: string, { fechas }: Textos) => {
  const atajo = atajos(hoy).find(({ plazo }) => plazo.desde === desde && plazo.hasta === hasta)
  if (atajo) return fechas.atajos[atajo.nombre]
  return desde === hasta ? fechas.dia(desde) : fechas.plazo(desde, hasta)
}

export const clave = ({ desde, hasta }: Plazo) => `${desde}/${hasta}`
export const conInicial = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)

const SEMANAS = 5

/** Los días del calendario corto: de lunes a domingo, desde la semana de hoy. */
export const semanas = (hoy: string) => {
  const lunes = sumarDias(hoy, -((diaDeSemana(hoy) + 6) % 7))
  return Array.from({ length: SEMANAS * 7 }, (_, i) => sumarDias(lunes, i))
}

/** El primer toque elige un día; el segundo cierra el plazo si es posterior y cabe en una búsqueda. */
export const tocarDia = (inicio: string | null, tocado: string): Plazo =>
  inicio && tocado > inicio && diasEntre(inicio, tocado) < MAX_DIAS ? { desde: inicio, hasta: tocado } : { desde: tocado, hasta: tocado }
