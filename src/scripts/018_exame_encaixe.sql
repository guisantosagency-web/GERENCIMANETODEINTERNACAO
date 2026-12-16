-- Marca de encaixe nos agendamentos de exames (usada pela Recepção / Chegada)
ALTER TABLE exam_appointments ADD COLUMN IF NOT EXISTS is_encaixe BOOLEAN NOT NULL DEFAULT false;
