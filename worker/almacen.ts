import { ANDARES, type Idioma } from '@pobles/textos'
import type { Aviso, Busqueda, Guardado, MotivoCorte } from '../src/consulta/protocolo.ts'
import { lugarEn, sumar, VACIA } from '../src/consulta/respuesta.ts'

/** Todo el SQL vive aquí. El esquema está en migrations/. */
export type Vigencia =
  | { tipo: 'siempre' }
  | { tipo: 'temporada'; meses: number[] }
  | { tipo: 'fechas'; desde: string; hasta: string }

export type Hallazgo = {
  titulo: string
  avisos: Aviso[]
  temas: Busqueda['temas']
  /** Posición en ANDARES y en HONDURAS. */
  andar: number
  hondura: number
  compania: Busqueda['compania']
  idioma: Busqueda['idioma']
  vigencia: Vigencia
  /** Datos dados por comprobados que ninguna cita respalda, u otros motivos para dudar. Sin reparos, es firme. */
  reparos: string[]
  /** El guardado que cuenta lo mismo, si lo hay. */
  repetido: Conocido | null
}

export type Conocido = { id: number; titulo: string; firme: boolean; caduca: string; avisos: Aviso[] }
/** Tokens y búsquedas. Lo que pasa por la caché de Claude tiene otro precio y no está en `entrada`. */
export type Gasto = { entrada: number; salida: number; busquedas: number; cacheEscrita?: number; cacheLeida?: number }
/** «comprobacion»: Haiku o la base fallaron con la respuesta ya entera. */
export type MotivoSinGuardar = MotivoCorte | 'comprobacion'
export type Uso = { respuesta: Gasto; comprobacion?: Gasto }

const MESES_SIEMPRE = 12
/** Más de un año: lo visto al empezar un otoño tiene que servir para el siguiente. */
const MESES_TEMPORADA = 18
const MAX_CONOCIDOS = 60
/** Hallazgos por pasada: cinco lenguas cada uno, y Cloudflare da 50 peticiones. */
const MAX_POR_PASADA = 2
const INTENTOS = 3
const REVISIONES = 2

const sumarMeses = (fecha: string, meses: number) => {
  const dia = new Date(fecha)
  dia.setUTCMonth(dia.getUTCMonth() + meses)
  return dia.toISOString().slice(0, 10)
}

const caducidad = (vigencia: Vigencia, hoy: string) =>
  vigencia.tipo === 'fechas' ? vigencia.hasta : sumarMeses(hoy, vigencia.tipo === 'siempre' ? MESES_SIEMPRE : MESES_TEMPORADA)

/** Aparta una de las consultas del día. En una sola sentencia, para que dos móviles a la vez no pasen del tope. */
export const reservar = (db: D1Database, hoy: string, barriada: string, peticion: Omit<Busqueda, 'pueblo'>, tope: number) =>
  db
    .prepare(
      `INSERT INTO consultas (dia, barriada, peticion)
       SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM consultas WHERE dia = ?1) < ?4
       RETURNING id`,
    )
    .bind(hoy, barriada, JSON.stringify(peticion), tope)
    .first<number>('id')

/** Si aún se puede buscar hoy. Para ofrecerlo o no: quien aparta de verdad es `reservar`. */
export const quedanConsultas = async (db: D1Database, hoy: string, tope: number) =>
  ((await db.prepare('SELECT count(*) AS hechas FROM consultas WHERE dia = ?').bind(hoy).first<number>('hechas')) ?? 0) < tope

/** Lo guardado de una barriada, lo último primero. Incluye lo dudoso y lo caducado, que puede volver a comprobarse. */
export const conocidos = async (db: D1Database, barriada: string): Promise<Conocido[]> => {
  const { results } = await db
    .prepare('SELECT id, titulo, firme, caduca, avisos FROM hallazgos WHERE barriada = ? ORDER BY comprobado DESC, id DESC LIMIT ?')
    .bind(barriada, MAX_CONOCIDOS)
    .all<{ id: number; titulo: string; firme: number; caduca: string; avisos: string }>()
  return results.map((h) => ({ ...h, firme: h.firme === 1, avisos: JSON.parse(h.avisos) as Aviso[] }))
}

export const vigente = (h: Conocido, hoy: string) => h.firme && h.caduca >= hoy

/** Consulta sin resultado que comparar: no llegó al final o no se pudo comprobar. Cuenta para el tope porque ya ha gastado. */
export const cortar = (db: D1Database, consulta: number, uso: Uso, motivo: MotivoSinGuardar) =>
  db.prepare("UPDATE consultas SET estado = 'cortada', motivo = ?, uso = ? WHERE id = ?").bind(motivo, JSON.stringify(uso), consulta).run()

/** Deja la respuesta entera a mano de quien pida lo mismo, y quita las que ya han pasado el plazo. */
export const archivar = (db: D1Database, consulta: number, avisos: Aviso[], ahora: number, plazo: number) =>
  db.batch([
    db.prepare('UPDATE consultas SET respuesta = ?, terminada = ? WHERE id = ?').bind(JSON.stringify(avisos), ahora, consulta),
    db.prepare('UPDATE consultas SET respuesta = NULL WHERE respuesta IS NOT NULL AND terminada < ?').bind(ahora - plazo),
  ])

/** La respuesta a esta misma petición, si terminó después de `desde`. */
export const archivada = async (db: D1Database, barriada: string, peticion: Omit<Busqueda, 'pueblo'>, desde: number): Promise<Aviso[] | null> => {
  const respuesta = await db
    .prepare('SELECT respuesta FROM consultas WHERE barriada = ? AND peticion = ? AND respuesta IS NOT NULL AND terminada >= ? ORDER BY id DESC LIMIT 1')
    .bind(barriada, JSON.stringify(peticion), desde)
    .first<string>('respuesta')
  return respuesta === null ? null : (JSON.parse(respuesta) as Aviso[])
}

/** Guarda los hallazgos y cierra la consulta en un solo lote: o entra todo o no entra nada. */
export const guardar = async (db: D1Database, consulta: number, barriada: string, hoy: string, hallazgos: Hallazgo[], uso: Uso) => {
  const cambios = hallazgos.flatMap((h) => {
    const { vigencia: v, repetido } = h
    const firme = h.reparos.length === 0
    const [latitud, longitud] = lugarEn(h.avisos.map((a) => (a.tipo === 'texto' ? a.texto : '')).join('')) ?? [null, null]
    const columnas = {
      consulta,
      barriada,
      latitud,
      longitud,
      titulo: h.titulo,
      temas: JSON.stringify(h.temas),
      compania: h.compania,
      idioma: h.idioma,
      andar: h.andar,
      hondura: h.hondura,
      vigencia: v.tipo,
      meses: v.tipo === 'temporada' ? JSON.stringify(v.meses) : null,
      desde: v.tipo === 'fechas' ? v.desde : null,
      hasta: v.tipo === 'fechas' ? v.hasta : null,
      comprobado: hoy,
      caduca: caducidad(v, hoy),
      firme: Number(firme),
      reparos: JSON.stringify(h.reparos),
      avisos: JSON.stringify(h.avisos),
      por_traducir: INTENTOS,
      por_revisar: REVISIONES,
    }
    const nombres = Object.keys(columnas)
    const valores = Object.values(columnas)
    if (!repetido) return [db.prepare(`INSERT INTO hallazgos (${nombres}) VALUES (${nombres.map(() => '?')})`).bind(...valores)]
    // Uno dudoso no pisa a uno firme, ni una lengua a otra mientras lo guardado siga valiendo.
    return [
      db
        .prepare(`UPDATE hallazgos SET ${nombres.map((n) => `${n} = ?`)} WHERE id = ? AND firme <= ? AND (idioma = ? OR firme = 0 OR caduca < ?)`)
        .bind(...valores, repetido.id, Number(firme), h.idioma, hoy),
      // Si ha cambiado, sus traducciones ya no valen.
      db.prepare('DELETE FROM traducciones WHERE hallazgo = ?1 AND EXISTS (SELECT 1 FROM hallazgos WHERE id = ?1 AND consulta = ?2)').bind(repetido.id, consulta),
    ]
  })
  const nuevos = hallazgos.filter((h) => h.reparos.length === 0 && !(h.repetido && vigente(h.repetido, hoy))).length
  const dudosos = hallazgos.filter((h) => h.reparos.length > 0 && !h.repetido?.firme).length
  const cierre = db.prepare("UPDATE consultas SET estado = 'hecha', nuevos = ?, dudosos = ?, uso = ? WHERE id = ?").bind(nuevos, dudosos, JSON.stringify(uso), consulta)
  await db.batch([...cambios, cierre])
}

/** Lo firme y vigente de una barriada en una lengua, lo último primero. Es lo que ve todo el mundo. */
export const publicados = async (db: D1Database, barriada: string, idioma: Idioma, hoy: string): Promise<Guardado[]> => {
  type Fila = { id: number; temas: string; compania: string; andar: number; meses: string | null; desde: string | null; hasta: string | null; avisos: string; traducido: string | null }
  const { results } = await db
    .prepare(
      `SELECT h.id, h.temas, h.compania, h.andar, h.meses, h.desde, h.hasta, h.avisos, t.texto AS traducido
       FROM hallazgos h LEFT JOIN traducciones t ON t.hallazgo = h.id AND t.idioma = ?2
       WHERE h.barriada = ?1 AND h.firme = 1 AND h.caduca >= ?3 AND (h.idioma = ?2 OR t.texto IS NOT NULL)
       ORDER BY h.comprobado DESC, h.id DESC LIMIT ?4`,
    )
    .bind(barriada, idioma, hoy, MAX_CONOCIDOS)
    .all<Fila>()
  return results.map((h) => {
    const { texto, fuentes } = (JSON.parse(h.avisos) as Aviso[]).reduce(sumar, VACIA)
    return {
      id: h.id,
      texto: h.traducido ?? texto,
      fuentes,
      temas: JSON.parse(h.temas) as Guardado['temas'],
      compania: h.compania as Guardado['compania'],
      andar: ANDARES[h.andar],
      ...(h.meses && { meses: JSON.parse(h.meses) as number[] }),
      ...(h.desde && h.hasta && { fechas: { desde: h.desde, hasta: h.hasta } }),
    }
  })
}

type PorTraducir = { id: number; consulta: number; idioma: Idioma; avisos: Aviso[]; hechas: string[] }

export const porTraducir = async (db: D1Database, hoy: string): Promise<PorTraducir[]> => {
  const { results } = await db
    .prepare(
      `SELECT id, consulta, idioma, avisos, (SELECT json_group_array(t.idioma) FROM traducciones t WHERE t.hallazgo = h.id) AS hechas
       FROM hallazgos h WHERE firme = 1 AND por_traducir > 0 AND caduca >= ? ORDER BY id LIMIT ?`,
    )
    .bind(hoy, MAX_POR_PASADA)
    .all<{ id: number; consulta: number; idioma: Idioma; avisos: string; hechas: string }>()
  return results.map((h) => ({ ...h, avisos: JSON.parse(h.avisos) as Aviso[], hechas: JSON.parse(h.hechas) as string[] }))
}

/** `consulta` dice de qué versión es la traducción: si mientras tanto otra búsqueda ha cambiado el hallazgo, no se guarda. */
export const guardarTraduccion = (db: D1Database, hallazgo: number, consulta: number, idioma: Idioma, texto: string) =>
  db
    .prepare('INSERT OR REPLACE INTO traducciones (hallazgo, idioma, texto) SELECT id, ?3, ?4 FROM hallazgos WHERE id = ?1 AND consulta = ?2')
    .bind(hallazgo, consulta, idioma, texto)
    .run()

export const apuntarIntento = (db: D1Database, hallazgo: number, consulta: number, terminado: boolean) =>
  db.prepare('UPDATE hallazgos SET por_traducir = iif(?3, 0, por_traducir - 1) WHERE id = ?1 AND consulta = ?2').bind(hallazgo, consulta, Number(terminado)).run()

type Citado = Extract<Aviso, { tipo: 'texto' | 'cita' }>
type PorRevisar = { id: number; consulta: number; avisos: Citado[]; reparos: string[] }

export const porRevisar = async (db: D1Database, hoy: string): Promise<PorRevisar | null> => {
  const fila = await db
    .prepare('SELECT id, consulta, avisos, reparos FROM hallazgos WHERE firme = 0 AND por_revisar > 0 AND caduca >= ? ORDER BY id LIMIT 1')
    .bind(hoy)
    .first<{ id: number; consulta: number; avisos: string; reparos: string }>()
  return fila && { ...fila, avisos: JSON.parse(fila.avisos) as Citado[], reparos: JSON.parse(fila.reparos) as string[] }
}

/** Pasa a firme, y por tanto a publicado, con el texto ya recortado. */
export const confirmar = (db: D1Database, hallazgo: number, consulta: number, avisos: Citado[]) =>
  db
    .prepare("UPDATE hallazgos SET firme = 1, reparos = '[]', avisos = ?3, por_revisar = 0, por_traducir = ?4 WHERE id = ?1 AND consulta = ?2")
    .bind(hallazgo, consulta, JSON.stringify(avisos), INTENTOS)
    .run()

/** Sigue dudoso. Si es definitivo, no se vuelve a revisar. */
export const descartar = (db: D1Database, hallazgo: number, consulta: number, reparos: string[], definitivo: boolean) =>
  db
    .prepare('UPDATE hallazgos SET reparos = ?3, por_revisar = iif(?4, 0, por_revisar - 1) WHERE id = ?1 AND consulta = ?2')
    .bind(hallazgo, consulta, JSON.stringify(reparos), Number(definitivo))
    .run()
