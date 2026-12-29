import { PRESENTACIONES, traduccionDe, traducirPresentacion, traducirVisitas, visitasDe, type Presentacion, type Visita } from '@pobles/textos'
import { useEffect, useState } from 'react'
import { registrar } from '../fallos/registro.ts'
import { reintentar } from '../fallos/reintentar.ts'
import { useIdioma } from '../idiomas/idioma.ts'

export type Carga = Visita[] | 'cargando' | 'fallo'
export type Ficha = {
  /** Falta mientras llega su traducción, y si está por escribir. */
  presentacion: (Presentacion & { idioma: string }) | null
  visitas: Carga
  recargar: () => void
}

/** Con la red a medias, más vale leerlo en castellano que esperar. */
const PACIENCIA = 6000

const conPaciencia = <T>(tarea: Promise<T>) =>
  Promise.race([tarea, new Promise<never>((_, fallar) => setTimeout(fallar, PACIENCIA, new Error('La traducción tarda')))])

/** Lo que se cuenta de un pueblo y cómo volver a pedirlo si no llega. Si solo falla la traducción, va en castellano. */
export function useFicha(id: string): Ficha {
  const idioma = useIdioma()
  const [llegado, setLlegado] = useState<Omit<Ficha, 'recargar'> & { clave: string }>()
  const [intento, setIntento] = useState(0)
  const clave = `${idioma} ${id} ${intento}`
  useEffect(() => {
    let vigente = true
    const apuntar = (causa: unknown) => {
      registrar('visitas', causa)
      return null
    }
    const original = PRESENTACIONES[id]
    const traer = async () => {
      const [visitas, traduccion] = await Promise.all([
        reintentar(() => visitasDe(id), [800]).catch(apuntar),
        idioma === 'es' || !original ? null : conPaciencia(reintentar(() => traduccionDe(idioma, id), [800])).catch(apuntar),
      ])
      if (!vigente) return
      setLlegado({
        clave,
        visitas: visitas ? (traduccion ? traducirVisitas(visitas, traduccion) : visitas) : 'fallo',
        presentacion: !original ? null : traduccion ? { ...traducirPresentacion(original, traduccion), idioma } : { ...original, idioma: 'es' },
      })
    }
    void traer()
    return () => void (vigente = false)
  }, [id, idioma, clave])

  const recargar = () => setIntento((n) => n + 1)
  if (llegado?.clave === clave) return { ...llegado, recargar }
  // El castellano viene con la app: no hay que esperarlo.
  const original = PRESENTACIONES[id]
  return { presentacion: idioma === 'es' && original ? { ...original, idioma } : null, visitas: 'cargando', recargar }
}
