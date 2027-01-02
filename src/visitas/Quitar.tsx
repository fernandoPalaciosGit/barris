import { useId, useState, type FormEvent } from 'react'
import { avisoDe, type Motivo } from '../consulta/avisos.ts'
import { ErrorConsulta, retirar } from '../consulta/preguntar.ts'
import { useIdioma, useTextos } from '../idiomas/idioma.ts'
import { leerPalabra, olvidarPalabra, recordarPalabra, usePalabra } from '../palabra.ts'
import { Palabra } from '../panel/Palabra.tsx'

/** Quita un hallazgo de la lista de todos. Avisa de lo que pasa y pide la palabra si aún no se sabe. */
export function Quitar({ id, onQuitado }: { id: number; onQuitado: () => void }) {
  const idioma = useIdioma()
  const t = useTextos()
  const pide = usePalabra() === ''
  const fallo = useId()
  const [abierto, setAbierto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [motivo, setMotivo] = useState<Motivo | null>(null)

  if (!abierto)
    return (
      <button type="button" className="quitar-hallazgo" lang={idioma} onClick={() => setAbierto(true)}>
        {t.quitar.quitar}
      </button>
    )

  const enviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const codigo = pide ? String(new FormData(e.currentTarget).get('codigo')).trim() : leerPalabra()
    setEnviando(true)
    setMotivo(null)
    try {
      await retirar(id, codigo)
      recordarPalabra(codigo)
      onQuitado()
    } catch (causa) {
      const nuevo = causa instanceof ErrorConsulta ? causa.motivo : 'red'
      if (nuevo === 'codigo') olvidarPalabra()
      setMotivo(nuevo)
      setEnviando(false)
    }
  }
  return (
    <form className="quitando" lang={idioma} onSubmit={(e) => void enviar(e)}>
      <h4>{t.quitar.seguro}</h4>
      <p>{t.quitar.aviso}</p>
      {pide && <Palabra fallo={motivo === 'codigo' ? fallo : undefined} />}
      {motivo && (
        <p id={fallo} className="fallo" role="alert">
          {motivo === 'codigo' ? t.busqueda.noEsLaPalabra : motivo === 'limite' ? avisoDe(motivo, t) : t.quitar.fallo}
        </p>
      )}
      <div>
        <button type="button" onClick={() => setAbierto(false)}>
          {t.quitar.cancelar}
        </button>
        <button type="submit" disabled={enviando}>
          {t.quitar.si}
        </button>
      </div>
    </form>
  )
}
