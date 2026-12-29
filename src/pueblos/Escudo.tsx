import { ESCUDOS } from './escudos.ts'

/** Escudo del pueblo; decorativo, porque siempre acompaña a su nombre. */
export const Escudo = ({ id }: { id: string }) => (
  <img className="escudo" src={ESCUDOS[id]} alt="" width="232" height="284" decoding="async" draggable={false} />
)
