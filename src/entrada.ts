import datos from './pueblos/pueblos.json' with { type: 'json' }
import presentaciones from '@pobles/textos/original/pueblos.json' with { type: 'json' }

const escapar = (texto: string) => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;')

const pueblos = datos.pueblos
  .map(({ id, nombre }) => `<li><strong>${escapar(nombre)}.</strong> ${escapar(presentaciones[id as keyof typeof presentaciones].lema)}</li>`)
  .join('')

/**
 * Texto que va en index.html al compilar, para buscadores y para quien abre la página sin JavaScript.
 * React lo sustituye por el mapa. Es público: aquí no se cuenta que haya una búsqueda.
 */
export const ENTRADA = `<main class="entrada"><h1>Barris de Palma</h1><p>Recorre la isla en relieve, toca un pueblo y descubre de dónde viene su nombre y qué puedes hacer allí todo el año.</p><h2>Los ${datos.pueblos.length} pueblos</h2><ul>${pueblos}</ul><p>Gratis, sin cuenta y sin anuncios.</p><p><a href="https://estoyenello.app/">Más en Estoy en ello</a></p></main>`
