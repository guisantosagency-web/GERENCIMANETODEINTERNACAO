-- ============================================================
-- CONSULTÓRIOS
-- 1. Campos de chegada/chamada na tabela de consultas
-- 2. Contas de acesso dos consultórios (consultorio01..03)
-- Pode rodar mais de uma vez sem problema.
-- ============================================================

-- 1. Novos campos em consultations
ALTER TABLE consultations ADD COLUMN IF NOT EXISTS tipo_consulta TEXT DEFAULT 'Primeira Consulta'; -- 'Primeira Consulta' | 'Retorno'
ALTER TABLE consultations ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'Sem Prioridade';
ALTER TABLE consultations ADD COLUMN IF NOT EXISTS arrival_time TIMESTAMP WITH TIME ZONE;  -- confirmado pela recepção
ALTER TABLE consultations ADD COLUMN IF NOT EXISTS called_at TIMESTAMP WITH TIME ZONE;     -- última chamada no painel
ALTER TABLE consultations ADD COLUMN IF NOT EXISTS call_count INTEGER DEFAULT 0;
ALTER TABLE consultations ADD COLUMN IF NOT EXISTS consultorio TEXT;                        -- consultório que chamou

CREATE INDEX IF NOT EXISTS idx_consultations_date_doctor ON consultations(date, doctor_id);

-- 2. Contas dos consultórios
-- O sistema reconhece o consultório pelo nome de usuário (consultorio01 = CONSULTÓRIO 01).
INSERT INTO system_users (username, password, name, role)
SELECT v.username, '@htocaxias', v.name, 'user'
FROM (VALUES
  ('consultorio01', 'CONSULTÓRIO 01'),
  ('consultorio02', 'CONSULTÓRIO 02'),
  ('consultorio03', 'CONSULTÓRIO 03')
) AS v(username, name)
WHERE NOT EXISTS (SELECT 1 FROM system_users s WHERE s.username = v.username);
