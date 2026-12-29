-- Lengua en la que está escrito el hallazgo. Los de antes son todos en castellano.
-- Sin lista cerrada: el Worker ya valida el idioma, y así añadir uno no exige rehacer la tabla.
ALTER TABLE hallazgos ADD COLUMN idioma TEXT NOT NULL DEFAULT 'es';
