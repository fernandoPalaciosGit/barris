/** Contrato entre la web y el Worker para apuntar los fallos del navegador. */
export const SITIOS = ['pantalla', 'mapa', 'relieve', 'detalle', 'visitas', 'nucleos', 'consulta', 'sin-conexion', 'suelto'] as const
export const MAX_MENSAJE = 300

export type Fallo = {
  sitio: (typeof SITIOS)[number]
  /** Qué ha pasado, sin nada que diga quién ni qué pueblo miraba. */
  mensaje: string
  /** Commit publicado del que salió la página. */
  version: string
}
