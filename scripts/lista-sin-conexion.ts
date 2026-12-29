import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

/** Son para el servidor, los buscadores o la propia copia: la página no los pide. */
const FUERA = ['_headers', 'sw.js', '404.html', 'sin-conexion.json', 'compartir.jpg', 'robots.txt', 'sitemap.xml', 'llms.txt']

/** Al compilar, apunta en sin-conexion.json todo lo publicado: [huella SHA-256, bytes] por ruta. */
export const listaSinConexion = (): Plugin => {
  let salida = 'dist'
  return {
    name: 'lista-sin-conexion',
    apply: 'build',
    configResolved: (config) => void (salida = join(config.root, config.build.outDir)),
    closeBundle: () => {
      const archivos = readdirSync(salida, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => join(f.parentPath, f.name).slice(salida.length + 1).replaceAll('\\', '/'))
        .filter((ruta) => !FUERA.includes(ruta))
        .sort()
        .map((ruta) => {
          const datos = readFileSync(join(salida, ruta))
          return [ruta === 'index.html' ? '/' : `/${ruta}`, [createHash('sha256').update(datos).digest('hex'), datos.length]]
        })
      writeFileSync(join(salida, 'sin-conexion.json'), JSON.stringify({ archivos: Object.fromEntries(archivos) }))
    },
  }
}
