import { useId } from 'react'
import { useTextos } from '../idiomas/idioma.ts'

/** El hueco para la palabra de la familia. Se pide una vez: después la recuerda `src/palabra.ts`. `fallo`: dónde se explica que no era esa. */
export function Palabra({ fallo }: { fallo?: string }) {
  const { busqueda: t } = useTextos()
  const id = useId()
  return (
    <p className="palabra">
      <label htmlFor={id}>{t.palabra}</label>
      <input
        id={id}
        name="codigo"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        autoFocus
        required
        aria-invalid={fallo !== undefined}
        aria-describedby={fallo}
      />
    </p>
  )
}
