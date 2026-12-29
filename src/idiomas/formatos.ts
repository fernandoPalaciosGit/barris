/** Une con comas y la conjunción de cada lengua. */
export const enLista = (region: string) => {
  const formato = new Intl.ListFormat(region)
  return (partes: string[]) => formato.format(partes)
}

/** Un número con su palabra. Cada lengua tiene sus formas: el letón dice en singular 21 y tiene una para el cero. */
export const enPlural = (region: string, formas: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }) => {
  const reglas = new Intl.PluralRules(region)
  return (n: number) => `${n} ${formas[reglas.select(n)] ?? formas.other}`
}

const formatos = new Map<string, Intl.DateTimeFormat>()

/** Un día AAAA-MM-DD escrito en una lengua, sin la coma que separa el día de la semana. */
export const fecha = (region: string, dia: string, partes: Intl.DateTimeFormatOptions) => {
  const clave = region + JSON.stringify(partes)
  const formato = formatos.get(clave) ?? new Intl.DateTimeFormat(region, { ...partes, timeZone: 'UTC' })
  formatos.set(clave, formato)
  return formato.format(new Date(dia)).replace(',', '')
}
