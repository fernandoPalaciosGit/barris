// jsdom dice que el móvil está en inglés. Las pruebas leen la app en castellano, que es el original.
if (typeof navigator !== 'undefined') Object.defineProperty(navigator, 'languages', { value: ['es-ES'], configurable: true })
