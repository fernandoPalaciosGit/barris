import { Component, type ReactNode } from 'react'
import type { Fallo } from './protocolo.ts'
import { registrar } from './registro.ts'

type Props = {
  sitio: Fallo['sitio']
  children: ReactNode
  /** Lo que queda en lugar de lo que ha fallado. */
  resto?: ReactNode
  onFallo?: (causa: unknown) => void
}

/** Un fallo al pintar se queda en su parte de la pantalla y no se lleva las demás. */
export class Cortafuegos extends Component<Props, { roto: boolean }> {
  state = { roto: false }
  static getDerivedStateFromError() {
    return { roto: true }
  }
  componentDidCatch(causa: unknown) {
    registrar(this.props.sitio, causa)
    this.props.onFallo?.(causa)
  }
  render() {
    return this.state.roto ? this.props.resto : this.props.children
  }
}
