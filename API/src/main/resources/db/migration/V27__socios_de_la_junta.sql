-- Socios que forman parte de la junta: salen arriba al elegir socio (por ejemplo, en los gastos).
ALTER TABLE socios ADD COLUMN junta BOOLEAN NOT NULL DEFAULT FALSE;
