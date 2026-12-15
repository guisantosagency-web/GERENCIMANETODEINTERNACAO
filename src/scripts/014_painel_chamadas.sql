-- ============================================================
-- PAINEL DE CHAMADA
-- Tabela central de chamadas (exames, consulta e retorno).
-- Cada clique em "Chamar" / "Rechamar" grava uma linha aqui
-- e o painel (/painel) recebe em tempo real via Supabase Realtime.
-- ============================================================

CREATE TABLE IF NOT EXISTS chamadas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo TEXT NOT NULL CHECK (tipo IN ('exame', 'consulta', 'retorno')),
  paciente TEXT NOT NULL,
  -- Exames: nome do(s) exame(s) chamados
  exame TEXT,
  -- Consulta/retorno: nome do consultório (preenchido nas próximas etapas)
  consultorio TEXT,
  -- Origem da chamada (ids de exam_appointments ou consultations)
  referencia_ids TEXT[],
  chamado_por TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chamadas_created_at ON chamadas(created_at DESC);

-- RLS no mesmo padrão das demais tabelas do sistema
ALTER TABLE chamadas ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'chamadas' AND policyname = 'Allow public read chamadas') THEN
    CREATE POLICY "Allow public read chamadas" ON chamadas FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'chamadas' AND policyname = 'Allow public insert chamadas') THEN
    CREATE POLICY "Allow public insert chamadas" ON chamadas FOR INSERT WITH CHECK (true);
  END IF;
END $$;

-- Habilitar Realtime para a tabela
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'chamadas'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE chamadas;
  END IF;
END $$;
