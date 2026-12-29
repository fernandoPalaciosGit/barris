import { useEffect, useState } from 'react'
import { ANDARES, COMPANIAS, TEMAS } from '@pobles/textos'
import { esFecha, hoyEnMallorca } from '../consulta/fechas.ts'
import { HONDURAS, type Gustos } from '../consulta/protocolo.ts'
import * as memoria from '../memoria.ts'
import { elegirTemas } from './formulario.ts'
import { atajos, clave, type Plazo } from './plazos.ts'

const FRASE = 'barris:frase'

const porDefecto = (hoy: string): Gustos => ({
  ...atajos(hoy)[2].plazo,
  compania: 'Con mis padres',
  andar: 'Un paseo',
  temas: ['Naturaleza escondida'],
  hondura: 'Con su historia',
})

/** «Mañana» sigue siendo mañana otro día; unos días concretos valen mientras no pasen. */
const ponerAlDia = (plazo: Plazo, dia: string, hoy: string): Plazo | null => {
  const atajo = atajos(dia).findIndex((a) => clave(a.plazo) === clave(plazo))
  if (atajo >= 0) return atajos(hoy)[atajo].plazo
  if (plazo.hasta < hoy || plazo.hasta < plazo.desde) return null
  return { desde: plazo.desde < hoy ? hoy : plazo.desde, hasta: plazo.hasta }
}

export const guardarFrase = (gustos: Gustos, hoy: string) => memoria.guardar(FRASE, JSON.stringify({ ...gustos, dia: hoy }))

/** La última frase de este móvil. Lo que falte o ya no exista se queda como la primera vez. */
export const recordarFrase = (hoy: string): Gustos => {
  const inicial = porDefecto(hoy)
  try {
    const { desde, hasta, dia, compania, andar, temas, hondura } = JSON.parse(memoria.leer(FRASE) ?? '{}')
    const fechas = [desde, hasta, dia].every(esFecha) ? ponerAlDia({ desde, hasta }, dia, hoy) : null
    return {
      ...(fechas ?? atajos(hoy)[2].plazo),
      compania: COMPANIAS.includes(compania) ? compania : inicial.compania,
      andar: ANDARES.includes(andar) ? andar : inicial.andar,
      temas: Array.isArray(temas) ? elegirTemas(inicial.temas, TEMAS.filter((t) => temas.includes(t))) : inicial.temas,
      hondura: HONDURAS.includes(hondura) ? hondura : inicial.hondura,
    }
  } catch {
    return inicial
  }
}

/** Cómo es la salida, que el móvil recuerda de una visita a otra. Hasta que alguien la ajusta, no ordena nada. */
export function useFrase() {
  const [hoy, setHoy] = useState(hoyEnMallorca)
  const [gustos, setGustos] = useState(() => recordarFrase(hoy))
  const [ajustada, setAjustada] = useState(() => memoria.leer(FRASE) !== null)

  // Una pestaña puede volver otro día sin recargarse, y «hoy» ya sería ayer.
  useEffect(() => {
    const alVolver = () => {
      const ahora = hoyEnMallorca()
      if (document.hidden || ahora === hoy) return
      setHoy(ahora)
      setGustos(recordarFrase(ahora))
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [hoy])

  const cambiar = (cambio: Partial<Gustos>) => {
    const nuevos = { ...gustos, ...cambio }
    setGustos(nuevos)
    setAjustada(true)
    guardarFrase(nuevos, hoy)
  }
  const quitar = () => {
    memoria.olvidar(FRASE)
    setGustos(recordarFrase(hoy))
    setAjustada(false)
  }
  return { hoy, gustos, ajustada, cambiar, quitar }
}
