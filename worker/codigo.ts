/** La palabra de paso vale igual en mayúsculas y en minúsculas, también con tildes. */
export const normalizar = (codigo: string) => codigo.toLowerCase()

/** Llega en el cuerpo y no en una cabecera, porque Cloudflare apunta las cabeceras en su registro. */
export const leerCodigo = (cuerpo: unknown): string => {
  const { codigo } = (cuerpo ?? {}) as { codigo?: unknown }
  return typeof codigo === 'string' ? normalizar(codigo) : ''
}
