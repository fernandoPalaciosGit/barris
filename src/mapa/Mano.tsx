import type { Ref } from 'react'

const MANO =
  'M15 30V7.5a4.5 4.5 0 0 1 9 0V21c.6-1.700 2-2.500 3.700-2.500 2 0 3.500 1.300 3.900 3 .8-.9 1.900-1.400 3.200-1.400 2.100 0 3.700 1.400 4 3.300.7-.6 1.600-.9 2.600-.9 2.300 0 4 1.800 4 4.100V37c0 9-5.600 15-14.400 15-6.300 0-10-2.400-13.200-7.300L8.300 33.600c-1.200-1.900-.8-4.200.9-5.300 1.700-1.100 3.800-.7 5.100.9Z'

/** Mano que flota sobre el mapa. La punta del índice es el punto (0, 0); --alto dice cuánto se separa. */
export function Mano({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div className="mano" ref={ref} aria-hidden="true">
      <svg className="sombra" viewBox="0 0 50 56">
        <path d={MANO} />
      </svg>
      <svg className="piel" viewBox="0 0 50 56">
        <path d={MANO} />
        <path className="pliegues" d="M24 21v8M31.600 21.500V29M38.800 23.400V30" />
      </svg>
    </div>
  )
}
