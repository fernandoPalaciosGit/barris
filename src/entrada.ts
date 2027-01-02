import presentaciones from '@pobles/textos/original/pueblos.json' with { type: 'json' }
import { BARRIADAS } from './pueblos/pueblos.ts'

const escapar = (texto: string) => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;')

const barriadas = BARRIADAS.map(
  ({ id, nombre }) => `<li><strong>${escapar(nombre)}.</strong> ${escapar(presentaciones[id as keyof typeof presentaciones].lema)}</li>`,
).join('')

/**
 * Texto que va en index.html al compilar, para buscadores y para quien abre la página sin JavaScript.
 * React lo sustituye por el mapa. Es público: aquí no se cuenta que haya una búsqueda.
 */
export const ENTRADA = `<main class="entrada"><h1>Barris de Palma</h1><p>Recorre Palma en relieve, toca un barrio y descubre su historia y qué puedes hacer allí todo el año.</p><h2>Las ${BARRIADAS.length} barriadas</h2><ul>${barriadas}</ul><p>Gratis, sin cuenta y sin anuncios.</p><p><a href="https://estoyenello.app/">Más en Estoy en ello</a></p></main>`
