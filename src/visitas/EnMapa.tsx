import { useIdioma, useTextos } from '../idiomas/idioma.ts'

export const EnMapa = ({ lugar }: { lugar: [latitud: number, longitud: number] }) => {
  const t = useTextos()
  return (
    <a className="en-mapa" lang={useIdioma()} href={`https://www.google.com/maps/search/?api=1&query=${lugar.join(',')}`} target="_blank" rel="noreferrer">
      {t.visitas.abrirMapa}
    </a>
  )
}
