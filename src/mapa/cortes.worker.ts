// Trae una imagen del mapa y la devuelve en trozos. Va aparte porque descodificarla, o pasarla de una vez a la
// gráfica, para el gesto a medias.
export type Corte = { x: number; y: number; ancho: number; alto: number }
export type Pedido = { ruta: string; cortes: Corte[] }
/** Sin `trozos` si la imagen no ha llegado. */
export type Entrega = { ruta: string; trozos: ImageBitmap[] | null }

const TAL_CUAL: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }

addEventListener('message', async ({ data: { ruta, cortes } }: MessageEvent<Pedido>) => {
  try {
    const respuesta = await fetch(ruta)
    if (!respuesta.ok) throw new Error(`${ruta}: ${respuesta.status}`)
    const entera = await createImageBitmap(await respuesta.blob(), TAL_CUAL)
    const trozos = await Promise.all(cortes.map(({ x, y, ancho, alto }) => createImageBitmap(entera, x, y, ancho, alto, TAL_CUAL)))
    entera.close()
    postMessage({ ruta, trozos } satisfies Entrega, { transfer: trozos })
  } catch {
    postMessage({ ruta, trozos: null } satisfies Entrega)
  }
})
