import '@fontsource-variable/figtree'
import '@fontsource-variable/gabarito'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { Roto } from './fallos/Avisos.tsx'
import { Cortafuegos } from './fallos/Cortafuegos.tsx'
import { vigilar } from './fallos/registro.ts'
import { rescatarToques } from './panel/toques.ts'
import '@fontsource-variable/literata'
import './index.css'

vigilar()
rescatarToques()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Cortafuegos sitio="pantalla" resto={<Roto />}>
      <App />
    </Cortafuegos>
  </StrictMode>,
)
