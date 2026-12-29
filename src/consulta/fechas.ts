const DIA = 86_400_000

/** La fecha de hoy en Mallorca, como AAAA-MM-DD. */
export const hoyEnMallorca = (ahora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(ahora)

export const esFecha = (valor: unknown): valor is string =>
  typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(Date.parse(valor)) && sumarDias(valor, 0) === valor

export const sumarDias = (fecha: string, dias: number) => new Date(Date.parse(fecha) + dias * DIA).toISOString().slice(0, 10)

export const diasEntre = (desde: string, hasta: string) => (Date.parse(hasta) - Date.parse(desde)) / DIA

/** 0 es domingo. */
export const diaDeSemana = (fecha: string) => new Date(fecha).getUTCDay()

export const enPalabras = (fecha: string) =>
  new Intl.DateTimeFormat('es-ES', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(fecha))
