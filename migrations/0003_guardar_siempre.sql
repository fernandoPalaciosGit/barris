-- Todo lo que trae una búsqueda se guarda antes de comprobarlo, y se publica salvo que tenga un problema.
-- Desde aquí, `firme` quiere decir publicado. Los reparos que no impiden publicar solo sirven para revisarlo otra vez.
-- Intentos de comprobarlo que quedan. Con 0, terminado. Lo que estaba oculto vuelve a pasar con las reglas nuevas.
ALTER TABLE hallazgos ADD COLUMN por_comprobar INTEGER NOT NULL DEFAULT 0;
UPDATE hallazgos SET por_comprobar = 3 WHERE firme = 0;
CREATE INDEX hallazgos_por_comprobar ON hallazgos (consulta) WHERE por_comprobar > 0;
-- Alguien de la familia lo ha quitado. No se borra: así no se vuelve a proponer y tiene vuelta atrás.
ALTER TABLE hallazgos ADD COLUMN quitado INTEGER NOT NULL DEFAULT 0 CHECK (quitado IN (0, 1));
DROP INDEX hallazgos_por_revisar;
CREATE INDEX hallazgos_por_revisar ON hallazgos (id) WHERE por_revisar > 0;
-- El nombre con el que firma quien busca, si lo pone. Se ve en la ficha.
ALTER TABLE consultas ADD COLUMN quien TEXT;
