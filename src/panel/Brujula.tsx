type Props = { etiqueta: string; buscando: boolean; onToque: () => void }

/** Rosa de los vientos: cuatro puntas cortas y cuatro largas, cada una con su cara de luz y de sombra. */
const ROSA = [45, 135, 225, 315, 0, 90, 180, 270]

export const Brujula = ({ etiqueta, buscando, onToque }: Props) => (
  <button type="button" className={buscando ? 'brujula buscando' : 'brujula'} onClick={onToque}>
    <svg viewBox="0 0 96 96" aria-hidden="true">
      <circle className="caja" cx="48" cy="48" r="40" />
      {ROSA.map((giro, i) => (
        <g key={giro} transform={`rotate(${giro} 48 48)`}>
          <path className="luz" d={`M48 48L43 43L48 ${i < 4 ? 25 : 12}Z`} />
          <path className="sombra" d={`M48 48L53 43L48 ${i < 4 ? 25 : 12}Z`} />
        </g>
      ))}
      <g className="aguja">
        <path className="norte" d="M48 14L54 48H42Z" />
        <path className="sur" d="M48 82L54 48H42Z" />
        <circle cx="48" cy="48" r="3.200" />
      </g>
    </svg>
    <span>{etiqueta}</span>
  </button>
)
