const pausa = (ms: number) => new Promise((listo) => setTimeout(listo, ms))

/** Repite una descarga que falla, con una pausa cada vez más larga entre intentos. */
export const reintentar = async <T>(tarea: () => Promise<T>, pausas: number[]): Promise<T> => {
  for (const ms of pausas) {
    try {
      return await tarea()
    } catch {
      await pausa(ms)
    }
  }
  return tarea()
}
