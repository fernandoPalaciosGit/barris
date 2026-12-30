-- La respuesta entera de cada búsqueda, para devolverla si alguien pide lo mismo poco después o perdió la conexión.
-- Los avisos son los que lee la web. Se borran al pasar el plazo: los hallazgos ya están en su tabla.
ALTER TABLE consultas ADD COLUMN respuesta TEXT CHECK (json_valid(respuesta));
ALTER TABLE consultas ADD COLUMN terminada INTEGER; -- milisegundos desde 1970
