import { CSPProvider } from '@base-ui/react/csp-provider'
import { useState, useSyncExternalStore } from 'react'
import { Buscador } from './buscador/Buscador.tsx'
import { Pegatina } from './compartir/Pegatina.tsx'
import { QR } from './compartir/qr.ts'
import { Cortafuegos } from './fallos/Cortafuegos.tsx'
import { pedido } from './enlace.ts'
import { useTextos } from './idiomas/idioma.ts'
import { Selector } from './idiomas/Selector.tsx'
import { Mapa } from './mapa/Mapa.tsx'
import { MEDIO, Panel } from './panel/Panel.tsx'
import { SinConexion } from './sin-conexion/SinConexion.tsx'

const suscribir = (avisar: () => void) => {
  window.addEventListener('resize', avisar)
  return () => window.removeEventListener('resize', avisar)
}

/** Debe coincidir con .lateral en index.css. */
const LATERAL = 420

/** El mar, la tierra y la orilla. */
const COLORES = ['#0c5b6e', '#7fa650', '#2f97a0']
const DIRECCION = 'https://barris.estoyenello.app/'

export function App() {
  const t = useTextos()
  const ancho = useSyncExternalStore(suscribir, () => window.innerWidth)
  const alto = useSyncExternalStore(suscribir, () => window.innerHeight)
  const lateral = ancho >= 860
  const [elegido, setElegido] = useState(() => pedido(window.location.search))
  const [area, setArea] = useState<string | null>(null)
  const elegir = (id: string) => {
    setArea(null)
    setElegido(id)
  }
  const [latido, setLatido] = useState(0)
  const zona = {
    x0: elegido && lateral ? LATERAL : 0,
    y0: 84,
    x1: ancho,
    y1: elegido && !lateral ? alto * (1 - MEDIO) : alto - 24,
  }
  return (
    // La política de seguridad de la página no admite estilos incrustados.
    <CSPProvider disableStyleElements>
      <Pegatina visible={elegido === null} app={{ title: 'Barris de Palma', text: t.mensaje, url: DIRECCION }} qr={QR} tinta="#0b4456" colores={COLORES} textos={t.compartir}>
      <main>
        <Mapa lienzo={{ ancho, alto }} zona={zona} elegido={elegido} area={area} latido={latido} onElegir={elegir} onArea={setArea} />
        <h1 className="solo-lectores">barris</h1>
        {/* El mapa se vale sin ellos. */}
        <Cortafuegos sitio="pantalla">
          <Buscador oculto={elegido !== null} onElegir={elegir} onArea={setArea} />
        </Cortafuegos>
        {/* El idioma va en la esquina: de cerca el avión se esconde y no debe dejar un hueco. */}
        <div className="esquina">
          <Cortafuegos sitio="sin-conexion">
            <SinConexion oculto={elegido !== null} />
          </Cortafuegos>
          <Cortafuegos sitio="pantalla">
            <Selector oculto={elegido !== null} />
          </Cortafuegos>
        </div>
      </main>
      </Pegatina>
      <Panel id={elegido} lateral={lateral} onCerrar={() => setElegido(null)} onPueblo={setElegido} onLanzar={() => setLatido((n) => n + 1)} onArea={(id) => {
        setElegido(null)
        setArea(id)
      }} />
    </CSPProvider>
  )
}
