import { createHash } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
import {
  ANDARES,
  COMPANIAS,
  IDIOMAS,
  PRESENTACIONES,
  TEMAS,
  traduccionDe,
  visitasDe,
  type Fuente,
  type Presentacion,
  type Traduccion,
  type Visita,
} from './index.ts'

const ESCRITAS = PRESENTACIONES as Record<string, Presentacion>
const PUEBLOS = Object.keys(ESCRITAS)
const enCarpeta = (carpeta: string) => readdirSync(new URL(carpeta, import.meta.url)).sort()
const suyos = [...PUEBLOS].sort().map((id) => `${id}.json`)

const todosEn = (valores: readonly unknown[], validos: readonly unknown[]) =>
  valores.length > 0 && new Set(valores).size === valores.length && valores.every((v) => validos.includes(v))
const hastaN = (desde: number, hasta: number) => Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i)
const lleno = (texto: string) => texto.trim().length > 0
const sonWeb = (fuentes: Fuente[]) => fuentes.length > 0 && fuentes.every(([titulo, url]) => titulo && /^https?:\/\//.test(url))
const esFecha = (dia: string) => /^\d{4}-\d{2}-\d{2}$/.test(dia) && new Date(`${dia}T00:00:00Z`).toJSON()?.slice(0, 10) === dia

it('las carpetas tienen un archivo por pueblo, y ninguno de más', () => {
  expect(enCarpeta('original/visitas')).toEqual(suyos)
  expect(enCarpeta('traducciones')).toEqual(IDIOMAS.filter((i) => i !== 'es').sort())
  for (const idioma of enCarpeta('traducciones')) expect(enCarpeta(`traducciones/${idioma}`), idioma).toEqual(suyos)
})

it('un sitio por escribir no tiene visitas, y no es un fallo', async () => {
  expect(await visitasDe('sin-escribir')).toEqual([])
})

// Los fallos nombran el archivo y la posición, nunca el lugar.
it('el original cumple las reglas', async () => {
  const fallos: string[] = []
  for (const id of PUEBLOS) {
    const { lema, parrafos, figuras, fuentes } = ESCRITAS[id]
    if (!parrafos.length || ![lema, figuras ?? 'sin escudo', ...parrafos].every(lleno) || !sonWeb(fuentes)) fallos.push(`${id}: presentación`)
    const visitas = await visitasDe(id)
    if (visitas.length < 3 || visitas.length > 6) fallos.push(`${id}: ${visitas.length} visitas, deben ser de 3 a 6`)
    if (new Set(visitas.flatMap((v) => v.temas)).size < 2) fallos.push(`${id}: un solo tema`)
    if (new Set(visitas.map((v) => v.titulo)).size !== visitas.length) fallos.push(`${id}: títulos repetidos`)
    if (new Set(visitas.map((v) => v.id)).size !== visitas.length) fallos.push(`${id}: id repetidos`)
    visitas.forEach((v, i) => {
      const [latitud, longitud] = v.lugar
      const reglas: [string, boolean][] = [
        ['id', /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.id)],
        ['textos', [v.titulo, v.dato, v.historia, v.donde].every(lleno)],
        ['temas', todosEn(v.temas, TEMAS) && v.temas.length <= 2],
        ['andar', ANDARES.includes(v.andar)],
        ['companias', todosEn(v.companias, COMPANIAS)],
        ['meses', !v.meses || todosEn(v.meses, hastaN(1, 12))],
        ['dias', !v.dias || todosEn(v.dias, hastaN(0, 6))],
        ['lugar', latitud > 39 && latitud < 40 && longitud > 2.3 && longitud < 3.5],
        ['dos fuentes de sitios distintos', new Set(v.fuentes.map(([, url]) => new URL(url).host)).size >= 2],
        ['fuentes web', sonWeb(v.fuentes) && v.fuentes.every(([, url]) => url.startsWith('https://'))],
        ['comprobado', esFecha(v.comprobado)],
      ]
      for (const [regla, cumple] of reglas) if (!cumple) fallos.push(`${id}[${i}]: ${regla}`)
    })
  }
  expect(fallos).toEqual([])
})

type Textos = Traduccion['visitas'][string]
const textosDe = ({ titulo, dato, historia, donde, antes }: Textos) => [titulo, dato, historia, donde, antes]
const huellaDe = ({ lema, parrafos, figuras }: Presentacion, visitas: Visita[]) =>
  createHash('sha256').update(JSON.stringify([lema, parrafos, figuras, visitas.map(textosDe)])).digest('hex').slice(0, 12)
/** Sin los siglos: «siglo XIII» en castellano es «13th century» en inglés, «13. Jahrhundert» en alemán, «1200-talet» en sueco y «13. gadsimts» en letón. */
const SIGLOS = /\b\d+(st|nd|rd|th)[ -]centur(y|ies)|\b\d+(st|nd|rd|th)(?= (and|or|to) )|\b\d+\.(?= (und|oder|bis) (dem |das |im |ins )?\d+\. Jahrhundert)|\b\d+\. Jahrhundert|\b\d+-(?= (och|eller|till) \d+-tal)|\b\d+-tal|\b\d+\.(?= (un|vai|līdz) \d+\. gadsimt)|\b\d+\. gadsimt/g
/** Cada lengua separa los millares a su modo: «2.600», «2,600», «2 600» o, en letón, «2600». */
const MILLARES = /(?<=\d)[.,\u00a0](?=\d{3}\b)/g
const cifras = (textos: (string | undefined)[]) => textos.join(' ').replace(SIGLOS, '').replace(MILLARES, '').match(/\d+/g)?.map(Number).sort((a, b) => a - b) ?? []

it.each(IDIOMAS.filter((i) => i !== 'es'))('las traducciones a %s están completas y al día', async (idioma) => {
  const fallos: string[] = []
  for (const id of PUEBLOS) {
    const original = ESCRITAS[id]
    const [visitas, suya] = await Promise.all([visitasDe(id), traduccionDe(idioma, id)])
    const huella = huellaDe(original, visitas)
    if (suya.huella !== huella) fallos.push(`${id}: ha cambiado el castellano. Repasa la traducción y pon la huella ${huella}`)
    if (Object.keys(suya.visitas).sort().join() !== visitas.map((v) => v.id).sort().join() || suya.parrafos.length !== original.parrafos.length) {
      fallos.push(`${id}: no tiene las mismas partes`)
      continue
    }
    if (![suya.lema, suya.figuras ?? 'sin escudo', ...suya.parrafos].every(lleno) || !suya.figuras !== !original.figuras) fallos.push(`${id}: textos vacíos`)
    const comparar = (donde: string, es: (string | undefined)[], otra: (string | undefined)[]) => {
      if (es.some((x, i) => !x !== !otra[i]?.trim())) fallos.push(`${id}${donde}: falta o sobra un texto`)
      if (cifras(es).join() !== cifras(otra).join()) fallos.push(`${id}${donde}: cifras ${cifras(es)} y ${cifras(otra)}`)
    }
    comparar('', [original.lema, ...original.parrafos], [suya.lema, ...suya.parrafos])
    visitas.forEach((v, i) => comparar(`[${i}]`, textosDe(v), textosDe(suya.visitas[v.id])))
  }
  expect(fallos).toEqual([])
})
