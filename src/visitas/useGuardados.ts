import { useEffect, useState } from 'react'
import { CABECERA_QUEDAN, type Guardado } from '../consulta/protocolo.ts'
import { registrar } from '../fallos/registro.ts'
import { useIdioma } from '../idiomas/idioma.ts'

/** Lo que ya encontraron otras búsquedas en el pueblo. Sin red o sin base no hay aviso: las visitas de siempre siguen ahí. */
export function useGuardados(pueblo: string, vez: unknown) {
  const idioma = useIdioma()
  const [llegado, setLlegado] = useState<{ lista: Guardado[]; vez: unknown }>({ lista: [], vez: undefined })
  /** Si hoy se puede buscar. Hasta saberlo no se ofrece; si no se puede saber, sí, y la búsqueda dirá qué pasa. */
  const [quedan, setQuedan] = useState(false)
  useEffect(() => {
    const corte = new AbortController()
    const traer = async () => {
      const respuesta = await fetch(`/api/hallazgos?${new URLSearchParams({ pueblo, idioma })}`, { signal: corte.signal })
      if (!respuesta.ok) throw new Error(`hallazgos ${respuesta.status}`)
      const lista = (await respuesta.json()) as Guardado[]
      if (corte.signal.aborted) return
      setLlegado({ lista, vez })
      setQuedan(respuesta.headers.get(CABECERA_QUEDAN) !== 'no')
    }
    traer().catch((causa: unknown) => {
      if (corte.signal.aborted) return
      setQuedan(true)
      registrar('visitas', causa)
    })
    return () => corte.abort()
  }, [pueblo, idioma, vez])
  const olvidar = (id: number) => setLlegado((antes) => ({ ...antes, lista: antes.lista.filter((g) => g.id !== id) }))
  return { olvidar, guardados: llegado.lista, alDia: llegado.vez === vez, quedan }
}
