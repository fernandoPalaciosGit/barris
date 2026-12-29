import { Select } from '@base-ui/react/select'
import { IDIOMAS } from '@pobles/textos'
import { useState } from 'react'
import { elegirIdioma, useIdioma, useTextos } from './idioma.ts'
import { NOMBRES } from './idiomas.ts'

/** Cambia el idioma de toda la app. Lleva las siglas del actual, que se entienden sin saber leerlo. */
export function Selector({ oculto }: { oculto: boolean }) {
  const idioma = useIdioma()
  const t = useTextos()
  const [abierto, setAbierto] = useState(false)
  return (
    <Select.Root value={idioma} onValueChange={(nuevo) => nuevo && elegirIdioma(nuevo)} open={abierto && !oculto} onOpenChange={setAbierto}>
      <Select.Trigger className={oculto ? 'idioma oculta' : 'idioma'} aria-label={`${t.idioma}: ${NOMBRES[idioma]}`}>
        {idioma.toUpperCase()}
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner className="lista-sitio" side="bottom" align="end" sideOffset={6} collisionPadding={12} alignItemWithTrigger={false}>
          <Select.Popup className="lista">
            <Select.List>
              {IDIOMAS.map((cual) => (
                <Select.Item key={cual} value={cual} className="opcion">
                  <Select.ItemText lang={cual}>{NOMBRES[cual]}</Select.ItemText>
                  <Select.ItemIndicator>
                    <span className="marca" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}
