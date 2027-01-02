import { ANDARES, type Idioma } from '@pobles/textos'
import { HONDURAS, type Aviso, type Busqueda, type Guardado, type MotivoCorte } from '../src/consulta/protocolo.ts'
import { lugarEn, sumar, VACIA } from '../src/consulta/respuesta.ts'
import { pueblo } from '../src/pueblos/pueblos.ts'

/** Así empieza el reparo que impide publicar y que no se arregla con una cita. */
export const NO_PUBLICABLE = 'No se puede publicar así: '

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
  /** Datos dados por comprobados que ninguna cita respalda, u otros motivos para dudar. */
  reparos: string[]
  /** El guardado que cuenta lo mismo, si lo hay. */
  repetido: Conocido | null
}

export type Conocido = { id: number; titulo: string; firme: boolean; quitado: boolean; caduca: string; avisos: Aviso[] }
/** Un hallazgo recién separado de la respuesta. */
export type Borrador = { titulo: string; avisos: Citado[] }
/** Tokens y búsquedas. Lo que pasa por la caché de Claude tiene otro precio y no está en `entrada`. */
export type Gasto = { entrada: number; salida: number; busquedas: number; cacheEscrita?: number; cacheLeida?: number }
/** «base»: falló al guardar la respuesta ya entera. */
export type MotivoSinGuardar = MotivoCorte | 'base'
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
export const reservar = (db: D1Database, hoy: string, barriada: string, peticion: Omit<Busqueda, 'pueblo'>, tope: number, quien: string | null = null) =>
  db
    .prepare(
      `INSERT INTO consultas (dia, barriada, peticion, quien)
       SELECT ?1, ?2, ?3, ?5 WHERE (SELECT count(*) FROM consultas WHERE dia = ?1) < ?4
       RETURNING id`,
    )
    .bind(hoy, barriada, JSON.stringify(peticion), tope, quien)
    .first<number>('id')

/** Si aún se puede buscar hoy. Para ofrecerlo o no: quien aparta de verdad es `reservar`. */
export const quedanConsultas = async (db: D1Database, hoy: string, tope: number) =>
  ((await db.prepare('SELECT count(*) AS hechas FROM consultas WHERE dia = ?').bind(hoy).first<number>('hechas')) ?? 0) < tope

/** Lo guardado de una barriada, lo último primero, sin lo de la consulta que se está comprobando. Incluye lo oculto, lo quitado y lo caducado. */
export const conocidos = async (db: D1Database, barriada: string, salvo = 0): Promise<Conocido[]> => {
  const { results } = await db
    .prepare('SELECT id, titulo, firme, quitado, caduca, avisos FROM hallazgos WHERE barriada = ? AND consulta != ? ORDER BY comprobado DESC, id DESC LIMIT ?')
    .bind(barriada, salvo, MAX_CONOCIDOS)
    .all<{ id: number; titulo: string; firme: number; quitado: number; caduca: string; avisos: string }>()
  return results.map((h) => ({ ...h, firme: h.firme === 1, quitado: h.quitado === 1, avisos: JSON.parse(h.avisos) as Aviso[] }))
}

export const vigente = (h: Conocido, hoy: string) => h.firme && !h.quitado && h.caduca >= hoy
/** Lo que no hay que volver a encontrar: también lo oculto, que ya se pagó, y lo que la familia ha quitado. */
export const sabido = (h: Conocido, hoy: string) => h.quitado || h.caduca >= hoy

/** Consulta sin resultado que comparar: no llegó al final o no se pudo comprobar. Cuenta para el tope porque ya ha gastado. */
export const cortar = (db: D1Database, consulta: number, uso: Uso, motivo: MotivoSinGuardar) =>
  db.prepare("UPDATE consultas SET estado = 'cortada', motivo = ?, uso = ? WHERE id = ?").bind(motivo, JSON.stringify(uso), consulta).run()

/** Deja la respuesta entera a mano de quien pida lo mismo, y quita las que ya han pasado el plazo, si sus hallazgos están guardados. */
export const archivar = (db: D1Database, consulta: number, avisos: Aviso[], ahora: number, plazo: number) =>
  db.batch([
    db.prepare('UPDATE consultas SET respuesta = ?, terminada = ? WHERE id = ?').bind(JSON.stringify(avisos), ahora, consulta),
    db.prepare("UPDATE consultas SET respuesta = NULL WHERE estado = 'hecha' AND respuesta IS NOT NULL AND terminada < ?").bind(ahora - plazo),
  ])

/** La respuesta a esta misma petición, si terminó después de `desde`. */
export const archivada = async (db: D1Database, barriada: string, peticion: Omit<Busqueda, 'pueblo'>, desde: number): Promise<Aviso[] | null> => {
  const respuesta = await db
    .prepare('SELECT respuesta FROM consultas WHERE barriada = ? AND peticion = ? AND respuesta IS NOT NULL AND terminada >= ? ORDER BY id DESC LIMIT 1')
    .bind(barriada, JSON.stringify(peticion), desde)
    .first<string>('respuesta')
  return respuesta === null ? null : (JSON.parse(respuesta) as Aviso[])
}

/** Guarda lo encontrado tal como ha llegado y cierra la consulta, en un solo lote. Oculto hasta que se compruebe. */
export const apuntar = (db: D1Database, consulta: number, barriada: string, peticion: Busqueda, hoy: string, borradores: Borrador[], uso: Uso | null) =>
  db.batch([
    ...borradores.map(({ titulo, avisos }) =>
      db
        .prepare(
          `INSERT INTO hallazgos (consulta, barriada, titulo, temas, compania, idioma, andar, hondura, vigencia, comprobado, caduca, firme, avisos, por_comprobar)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'siempre', ?, ?, 0, ?, ?)`,
        )
        .bind(
          consulta,
          barriada,
          titulo,
          JSON.stringify(peticion.temas),
          peticion.compania,
          peticion.idioma,
          ANDARES.indexOf(peticion.andar),
          HONDURAS.indexOf(peticion.hondura),
          hoy,
          caducidad({ tipo: 'siempre' }, hoy),
          JSON.stringify(avisos),
          INTENTOS,
        ),
    ),
    // Al rescatar una cortada, su gasto ya está apuntado.
    db.prepare("UPDATE consultas SET estado = 'hecha', motivo = NULL, uso = coalesce(?, uso) WHERE id = ?").bind(uso && JSON.stringify(uso), consulta),
  ])

const leerPeticion = (barriada: string, peticion: string): Busqueda => ({ idioma: 'es', ...JSON.parse(peticion), pueblo: pueblo(barriada).nombre })

/** Una respuesta pagada que no llegó a guardarse: se cortó entre medias. */
export const porRescatar = async (db: D1Database, antesDe: number) => {
  const fila = await db
    .prepare("SELECT id, barriada, peticion, respuesta FROM consultas WHERE estado != 'hecha' AND respuesta IS NOT NULL AND terminada < ? ORDER BY id LIMIT 1")
    .bind(antesDe)
    .first<{ id: number; barriada: string; peticion: string; respuesta: string }>()
  return fila && { consulta: fila.id, barriada: fila.barriada, peticion: leerPeticion(fila.barriada, fila.peticion), avisos: JSON.parse(fila.respuesta) as Aviso[] }
}

/** La consulta más antigua con algo sin comprobar. Las recién terminadas las comprueba la propia búsqueda. */
export const porComprobar = (db: D1Database, antesDe: number) =>
  db
    .prepare('SELECT h.consulta FROM hallazgos h JOIN consultas c ON c.id = h.consulta WHERE h.por_comprobar > 0 AND h.quitado = 0 AND coalesce(c.terminada, 0) < ? ORDER BY h.consulta LIMIT 1')
    .bind(antesDe)
    .first<number>('consulta')

/** Lo que trajo una consulta y sigue sin comprobar. */
export const sinComprobar = async (db: D1Database, consulta: number) => {
  const { results } = await db
    .prepare('SELECT h.id, h.titulo, h.avisos, c.barriada, c.peticion FROM hallazgos h JOIN consultas c ON c.id = h.consulta WHERE h.consulta = ? AND h.por_comprobar > 0 AND h.quitado = 0 ORDER BY h.id')
    .bind(consulta)
    .all<{ id: number; titulo: string; avisos: string; barriada: string; peticion: string }>()
  if (!results.length) return null
  const [{ barriada, peticion }] = results
  return { barriada, peticion: leerPeticion(barriada, peticion), fichas: results.map(({ id, titulo, avisos }) => ({ id, titulo, avisos: JSON.parse(avisos) as Citado[] })) }
}

export const apuntarComprobacion = (db: D1Database, consulta: number) =>
  db.prepare('UPDATE hallazgos SET por_comprobar = por_comprobar - 1 WHERE consulta = ? AND por_comprobar > 0').bind(consulta).run()

/** Un lugar privado o delicado no se enseña. Lo que solo tiene datos sin respaldo, sí, y se revisa después. */
const publicable = ({ reparos }: Hallazgo) => !reparos.some((r) => r.startsWith(NO_PUBLICABLE))

/** Pone a cada hallazgo apuntado lo que ha dicho la comprobación, en un solo lote: o entra todo o no entra nada. */
export const clasificar = async (db: D1Database, consulta: number, barriada: string, hoy: string, hallazgos: (Hallazgo & { id: number })[], gasto: Gasto) => {
  const cambios = hallazgos.flatMap((h) => {
    const { id, vigencia: v, repetido } = h
    const firme = Number(publicable(h))
    const [latitud, longitud] = lugarEn(h.avisos.map((a) => (a.tipo === 'texto' ? a.texto : '')).join('')) ?? [null, null]
    const limpio = Number(h.reparos.length === 0)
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
      firme,
      reparos: JSON.stringify(h.reparos),
      avisos: JSON.stringify(h.avisos),
      por_traducir: INTENTOS,
      por_revisar: REVISIONES,
      por_comprobar: 0,
    }
    const puestas = Object.keys(columnas).map((n) => `${n} = ?`)
    const valores = Object.values(columnas)
    // Si alguien lo ha quitado mientras tanto, o ya lo ha comprobado otra pasada, se queda como está.
    if (!repetido) return [db.prepare(`UPDATE hallazgos SET ${puestas} WHERE id = ? AND por_comprobar > 0 AND quitado = 0`).bind(...valores, id)]
    return [
      // Uno con reparos no pisa a uno sin ellos, ni una lengua a otra, mientras lo guardado siga valiendo. Lo quitado no vuelve.
      db
        .prepare(
          `UPDATE hallazgos SET ${puestas} WHERE id = ? AND quitado = 0
           AND (caduca < ? OR (firme <= ? AND (reparos = '[]') <= ? AND (idioma = ? OR firme = 0)))
           AND EXISTS (SELECT 1 FROM hallazgos WHERE id = ? AND por_comprobar > 0)`,
        )
        .bind(...valores, repetido.id, hoy, firme, limpio, h.idioma, id),
      // Si ha cambiado, sus traducciones ya no valen.
      db.prepare('DELETE FROM traducciones WHERE hallazgo = ?1 AND EXISTS (SELECT 1 FROM hallazgos WHERE id = ?1 AND consulta = ?2)').bind(repetido.id, consulta),
      db.prepare('DELETE FROM hallazgos WHERE id = ? AND por_comprobar > 0').bind(id),
    ]
  })
  const nuevos = hallazgos.filter((h) => publicable(h) && !(h.repetido && (h.repetido.quitado || vigente(h.repetido, hoy)))).length
  const cierre = db.prepare("UPDATE consultas SET nuevos = nuevos + ?1, dudosos = (SELECT count(*) FROM hallazgos WHERE consulta = ?3 AND firme = 0), uso = json_set(uso, '$.comprobacion', json(?2)) WHERE id = ?3").bind(nuevos, JSON.stringify(gasto), consulta)
  await db.batch([...cambios, cierre])
}

/** Deja de verse en todas partes. La respuesta entera también se olvida, o volvería a salir al repetir la búsqueda. */
export const quitar = async (db: D1Database, hallazgo: number) => {
  await db.batch([
    db.prepare('UPDATE hallazgos SET quitado = 1 WHERE id = ?').bind(hallazgo),
    db.prepare("UPDATE consultas SET respuesta = NULL WHERE estado = 'hecha' AND id = (SELECT consulta FROM hallazgos WHERE id = ?)").bind(hallazgo),
  ])
}

/** Lo firme y vigente de una barriada en una lengua, lo último primero. Es lo que ve todo el mundo. */
export const publicados = async (db: D1Database, barriada: string, idioma: Idioma, hoy: string): Promise<Guardado[]> => {
  type Fila = { id: number; temas: string; compania: string; andar: number; meses: string | null; desde: string | null; hasta: string | null; avisos: string; quien: string | null; traducido: string | null }
  const { results } = await db
    .prepare(
      `SELECT h.id, h.temas, h.compania, h.andar, h.meses, h.desde, h.hasta, h.avisos, c.quien, t.texto AS traducido
       FROM hallazgos h JOIN consultas c ON c.id = h.consulta LEFT JOIN traducciones t ON t.hallazgo = h.id AND t.idioma = ?2
       WHERE h.barriada = ?1 AND h.firme = 1 AND h.quitado = 0 AND h.caduca >= ?3 AND (h.idioma = ?2 OR t.texto IS NOT NULL)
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
      ...(h.quien && { quien: h.quien }),
      ...(h.meses && { meses: JSON.parse(h.meses) as number[] }),
      ...(h.desde && h.hasta && { fechas: { desde: h.desde, hasta: h.hasta } }),
    }
  })
}

type PorTraducir = { id: number; consulta: number; idioma: Idioma; avisos: Aviso[]; hechas: string[] }

/** Lo que se va a revisar espera: traducirlo dos veces sería pagarlo dos veces. */
export const porTraducir = async (db: D1Database, hoy: string): Promise<PorTraducir[]> => {
  const { results } = await db
    .prepare(
      `SELECT id, consulta, idioma, avisos, (SELECT json_group_array(t.idioma) FROM traducciones t WHERE t.hallazgo = h.id) AS hechas
       FROM hallazgos h WHERE firme = 1 AND quitado = 0 AND por_traducir > 0 AND (reparos = '[]' OR por_revisar = 0) AND caduca >= ? ORDER BY id LIMIT ?`,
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
    .prepare("SELECT id, consulta, avisos, reparos FROM hallazgos WHERE reparos != '[]' AND quitado = 0 AND por_comprobar = 0 AND por_revisar > 0 AND caduca >= ? ORDER BY id LIMIT 1")
    .bind(hoy)
    .first<{ id: number; consulta: number; avisos: string; reparos: string }>()
  return fila && { ...fila, avisos: JSON.parse(fila.avisos) as Citado[], reparos: JSON.parse(fila.reparos) as string[] }
}

/** Queda publicado, con el texto ya recortado. */
export const confirmar = (db: D1Database, hallazgo: number, consulta: number, avisos: Citado[]) =>
  db
    .prepare("UPDATE hallazgos SET firme = 1, reparos = '[]', avisos = ?3, por_revisar = 0, por_traducir = ?4 WHERE id = ?1 AND consulta = ?2")
    .bind(hallazgo, consulta, JSON.stringify(avisos), INTENTOS)
    .run()

/** Sigue como estaba, publicado o no. Si es definitivo, no se vuelve a revisar. */
export const descartar = (db: D1Database, hallazgo: number, consulta: number, reparos: string[], definitivo: boolean) =>
  db
    .prepare('UPDATE hallazgos SET reparos = ?3, por_revisar = iif(?4, 0, por_revisar - 1) WHERE id = ?1 AND consulta = ?2')
    .bind(hallazgo, consulta, JSON.stringify(reparos), Number(definitivo))
    .run()
