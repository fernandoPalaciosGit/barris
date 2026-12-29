// Lo que este móvil recuerda de una visita a otra. El navegador puede negarlo o estar lleno: entonces dura lo que la página.

export const leer = (clave: string) => {
  try {
    return localStorage.getItem(clave)
  } catch {
    return null
  }
}

export const guardar = (clave: string, valor: string) => {
  try {
    localStorage.setItem(clave, valor)
  } catch {
    // Sin almacenamiento no se recuerda.
  }
}

export const olvidar = (clave: string) => {
  try {
    localStorage.removeItem(clave)
  } catch {
    // Sin almacenamiento no había nada que olvidar.
  }
}
