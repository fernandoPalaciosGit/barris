import { useEffect, useState } from 'react'
import { registrar } from '../fallos/registro.ts'
import { reintentar } from '../fallos/reintentar.ts'
import { nucleosDe, type Nucleo } from './nucleos.ts'

export type Carga = Nucleo[] | 'cargando' | 'fallo'

export function useNucleos(id: string | null): Carga {
  const [cargado, setCargado] = useState<{ id: string; carga: Carga } | null>(null)
  useEffect(() => {
    if (!id) return
    let vigente = true
    reintentar(() => nucleosDe(id), [800]).then(
      (carga) => vigente && setCargado({ id, carga }),
      (causa) => {
        registrar('nucleos', causa)
        if (vigente) setCargado({ id, carga: 'fallo' })
      },
    )
    return () => void (vigente = false)
  }, [id])
  return cargado && cargado.id === id ? cargado.carga : 'cargando'
}
