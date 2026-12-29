import type { Textos } from '../idiomas/idiomas.ts'
import type { MotivoCorte, MotivoHttp } from './protocolo.ts'

/** Todo lo que puede impedir una búsqueda. «red» solo lo sabe el navegador. */
export type Motivo = MotivoHttp | MotivoCorte | 'red'

/** `codigo` no está: lo explica la propia entrada, que vuelve a pedir la palabra. */
export const avisoDe = (motivo: Exclude<Motivo, 'codigo'>, t: Textos) => t.avisos[motivo] ?? t.avisoDesconocido
