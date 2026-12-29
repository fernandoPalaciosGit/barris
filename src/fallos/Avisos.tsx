import { useEffect, useState } from 'react'
import { useTextos } from '../idiomas/idioma.ts'
import { hayVersionNueva } from './version.ts'

const recargar = () => location.reload()

/** Cuando ha fallado la app entera. */
export function Roto() {
  const { fallos } = useTextos()
  return (
    <div className="roto" role="alert">
      <p>{fallos.roto}</p>
      <button type="button" className="enlace" onClick={recargar}>
        {fallos.recargar}
      </button>
    </div>
  )
}

type Props = { texto: string; onReintentar: () => void }

/** Algo no se ha descargado: o falla la red, o la página es de una versión que ya no está publicada. */
export function NoLlega({ texto, onReintentar }: Props) {
  const { fallos } = useTextos()
  const [vieja, setVieja] = useState(false)
  useEffect(() => {
    let vigente = true
    void hayVersionNueva().then((hay) => vigente && setVieja(hay))
    return () => void (vigente = false)
  }, [])
  return (
    <div className="aviso" role="status">
      <p>{vieja ? fallos.versionNueva : texto}</p>
      <button type="button" className="enlace" onClick={vieja ? recargar : onReintentar}>
        {vieja ? fallos.recargar : fallos.reintentar}
      </button>
    </div>
  )
}
