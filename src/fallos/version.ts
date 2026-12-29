/** El nombre del código cambia con su contenido: si la portada publicada ya no lo nombra, esta página es de una versión anterior. */
export const hayVersionNueva = async () => {
  const mio = document.querySelector('script[type="module"][src]')?.getAttribute('src')
  if (!mio) return false
  try {
    const respuesta = await fetch('/', { cache: 'no-store' })
    return respuesta.ok && !(await respuesta.text()).includes(mio)
  } catch {
    return false
  }
}
