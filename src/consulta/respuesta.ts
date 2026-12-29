import type { Aviso, MotivoCorte } from './protocolo.ts'

export type Fuente = { url: string; titulo: string }
export type Respuesta = {
  busquedas: string[]
  texto: string
  fuentes: Fuente[]
  estado: 'en-curso' | 'lista' | 'cortada'
  /** Por qué se cortó, si el servidor lo dijo. */
  motivo?: MotivoCorte
}
export type Propuesta = { titulo: string; parrafos: string[]; datos: [etiqueta: string, valor: string][] }

export const VACIA: Respuesta = { busquedas: [], texto: '', fuentes: [], estado: 'en-curso' }

const esWeb = (url: string) => /^https?:\/\//.test(url)

export const sumar = (r: Respuesta, aviso: Aviso): Respuesta => {
  switch (aviso.tipo) {
    case 'busca':
      return { ...r, busquedas: [...r.busquedas, aviso.consulta] }
    case 'texto':
      return { ...r, texto: r.texto + aviso.texto }
    case 'cita': {
      if (!esWeb(aviso.url)) return r
      const conocida = r.fuentes.findIndex((f) => f.url === aviso.url)
      const numero = conocida < 0 ? r.fuentes.length + 1 : conocida + 1
      const marca = `[${numero}]`
      return {
        ...r,
        texto: r.texto.endsWith(marca) ? r.texto : r.texto + marca,
        fuentes: conocida < 0 ? [...r.fuentes, { url: aviso.url, titulo: aviso.titulo }] : r.fuentes,
      }
    }
    case 'fin':
      return { ...r, estado: 'lista' }
    case 'error':
      return { ...r, estado: 'cortada', motivo: aviso.motivo }
  }
}

/** Lee el formato acordado en worker/prompt.ts, también a medio escribir. */
export const enPropuestas = (texto: string): Propuesta[] => {
  const propuestas: Propuesta[] = []
  for (const linea of texto.split('\n').map((l) => l.trim()).filter(Boolean)) {
    if (linea.startsWith('## ')) {
      propuestas.push({ titulo: linea.slice(3), parrafos: [], datos: [] })
      continue
    }
    const ultima = propuestas.at(-1)
    if (!ultima) continue
    const dato = /^- ([^:]{2,24}): (.*)$/.exec(linea)
    if (dato) ultima.datos.push([dato[1], dato[2]])
    else ultima.parrafos.push(linea)
  }
  return propuestas
}

export type Trozo = { tipo: 'texto'; texto: string } | { tipo: 'cita'; numero: number } | { tipo: 'pueblo'; nombre: string }

/** Separa las citas [1] y los pueblos [[Nombre]]. Quien pinta decide si el pueblo existe y lo enlaza. */
export const trocear = (texto: string): Trozo[] =>
  texto
    .split(/(\[\[[^[\]]+\]\]|\[\d+\])/)
    .filter(Boolean)
    .map((trozo) => {
      const pueblo = /^\[\[(.+)\]\]$/.exec(trozo)
      if (pueblo) return { tipo: 'pueblo', nombre: pueblo[1] }
      const cita = /^\[(\d+)\]$/.exec(trozo)
      return cita ? { tipo: 'cita', numero: Number(cita[1]) } : { tipo: 'texto', texto: trozo }
    })

/** Las coordenadas que Claude copia del nomenclátor, si caen en Mallorca. */
export const lugarEn = (texto: string): [latitud: number, longitud: number] | null => {
  const [, latitud, longitud] = /\b(\d{2}\.\d{3,}), ?(\d\.\d{3,})\b/.exec(texto) ?? []
  const lugar: [number, number] = [Number(latitud), Number(longitud)]
  return lugar[0] > 39.1 && lugar[0] < 40 && lugar[1] > 2.3 && lugar[1] < 3.5 ? lugar : null
}
