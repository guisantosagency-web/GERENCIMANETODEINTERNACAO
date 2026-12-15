-- Módulo Retorno: vagas próprias (separadas das vagas de Consulta)
ALTER TABLE doctor_slots ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'Consulta';
ALTER TABLE doctor_slots DROP CONSTRAINT IF EXISTS doctor_slots_doctor_id_date_key;
ALTER TABLE doctor_slots DROP CONSTRAINT IF EXISTS doctor_slots_doctor_id_date_tipo_key;
ALTER TABLE doctor_slots ADD CONSTRAINT doctor_slots_doctor_id_date_tipo_key UNIQUE (doctor_id, date, tipo);
