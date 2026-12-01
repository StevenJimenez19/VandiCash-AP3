CREATE TABLE IF NOT EXISTS simulaciones (
  id TEXT PRIMARY KEY,
  monto INTEGER NOT NULL CHECK (monto BETWEEN 5000 AND 50000),
  plazo INTEGER NOT NULL CHECK (plazo IN (3, 6, 12)),
  frecuencia TEXT NOT NULL CHECK (frecuencia IN ('Quincenal', 'Mensual')),
  creada TEXT NOT NULL,
  recibida TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
