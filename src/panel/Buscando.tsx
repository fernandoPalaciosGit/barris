import { useTextos } from '../idiomas/idioma.ts'

type Props = {
  /** Donde se busca. */
  pueblo: string
  /** Lo último que Claude ha ido a mirar. */
  paso?: string
  /** Lleva a ver cómo va. */
  onVer?: () => void
}

/** La búsqueda tarda uno o dos minutos: dice que sigue viva y que se puede hacer otra cosa mientras tanto. */
export const Buscando = ({ pueblo, paso, onVer }: Props) => {
  const { busqueda: t } = useTextos()
  return (
    <div className="buscando-en">
      <p role="status">{t.buscandoEn(pueblo)}</p>
      <i aria-hidden="true" />
      {paso && <p className="rumbo">{paso}</p>}
      <p className="nota">{t.mientrasTanto}</p>
      {onVer && (
        <button type="button" className="volver" onClick={onVer}>
          {t.verComoVa}
        </button>
      )}
    </div>
  )
}
