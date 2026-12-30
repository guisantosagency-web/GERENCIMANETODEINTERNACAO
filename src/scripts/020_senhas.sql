-- ============================================================
-- SENHAS DE ATENDIMENTO (/retirarsenha e /senhas)
-- Rodar uma vez no SQL Editor do Supabase (depois do 019).
-- A numeração reinicia a cada dia; o histórico fica guardado.
-- ============================================================
CREATE TABLE IF NOT EXISTS senhas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dia DATE NOT NULL,
  servico TEXT NOT NULL CHECK (servico IN ('consulta','retorno','exame','triagem','internacao','laudo')),
  prioridade BOOLEAN NOT NULL,
  numero INT NOT NULL,
  codigo TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando','chamada','atendida','faltou')),
  chamada_em TIMESTAMPTZ,
  chamado_por TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (dia, codigo)
);
CREATE INDEX IF NOT EXISTS idx_senhas_fila ON senhas (dia, servico, status);

-- Leitura liberada; gravação só pelas funções abaixo
ALTER TABLE senhas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read senhas" ON senhas;
CREATE POLICY "Allow public read senhas" ON senhas FOR SELECT USING (true);

-- O painel passa a aceitar chamadas de senha
ALTER TABLE chamadas DROP CONSTRAINT IF EXISTS chamadas_tipo_check;
ALTER TABLE chamadas ADD CONSTRAINT chamadas_tipo_check
  CHECK (tipo IN ('exame','consulta','retorno','triagem','senha'));

-- Gera a próxima senha do dia (sem repetir, mesmo com dois toques ao mesmo tempo)
CREATE OR REPLACE FUNCTION gerar_senha(p_servico TEXT, p_prioridade BOOLEAN)
RETURNS SETOF senhas LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_dia DATE := (NOW() AT TIME ZONE 'America/Fortaleza')::date;
  v_n INT;
  v_letra TEXT := CASE p_servico WHEN 'consulta' THEN 'C' WHEN 'retorno' THEN 'R' WHEN 'exame' THEN 'E'
                                 WHEN 'triagem' THEN 'T' WHEN 'internacao' THEN 'I' WHEN 'laudo' THEN 'L' END;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('gerar_senha' || p_servico || p_prioridade::text));
  SELECT COALESCE(MAX(numero), 0) + 1 INTO v_n FROM senhas
   WHERE dia = v_dia AND servico = p_servico AND prioridade = p_prioridade;
  RETURN QUERY
  INSERT INTO senhas (dia, servico, prioridade, numero, codigo)
  VALUES (v_dia, p_servico, p_prioridade, v_n,
          v_letra || CASE WHEN p_prioridade THEN 'P' ELSE 'N' END || '-' ||
          CASE WHEN v_n < 1000 THEN LPAD(v_n::text, 3, '0') ELSE v_n::text END)
  RETURNING *;
END $$;

-- Chama a próxima senha (2 prioridades para 1 normal) e envia ao painel
CREATE OR REPLACE FUNCTION chamar_senha(p_servico TEXT, p_guiche TEXT, p_usuario TEXT)
RETURNS SETOF senhas LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_dia DATE := (NOW() AT TIME ZONE 'America/Fortaleza')::date;
  v_vez_normal BOOLEAN;
  v senhas;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('chamar_senha' || p_servico));

  SELECT COUNT(*) = 2 AND BOOL_AND(u.prioridade) INTO v_vez_normal FROM (
    SELECT prioridade FROM senhas
     WHERE dia = v_dia AND servico = p_servico AND chamada_em IS NOT NULL
     ORDER BY chamada_em DESC LIMIT 2) u;

  SELECT * INTO v FROM senhas
   WHERE dia = v_dia AND servico = p_servico AND status = 'aguardando'
   ORDER BY CASE WHEN prioridade <> COALESCE(v_vez_normal, FALSE) THEN 0 ELSE 1 END, numero
   LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  UPDATE senhas SET status = 'atendida' WHERE dia = v_dia AND servico = p_servico AND status = 'chamada';
  INSERT INTO chamadas (tipo, paciente, consultorio) VALUES ('senha', v.codigo, p_guiche);
  RETURN QUERY
  UPDATE senhas SET status = 'chamada', chamada_em = NOW(), chamado_por = p_usuario WHERE id = v.id RETURNING *;
END $$;

-- Chamar de novo, ou marcar que não compareceu
CREATE OR REPLACE FUNCTION rechamar_senha(p_id UUID, p_guiche TEXT)
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO chamadas (tipo, paciente, consultorio) SELECT 'senha', codigo, p_guiche FROM senhas WHERE id = p_id;
$$;

CREATE OR REPLACE FUNCTION faltou_senha(p_id UUID)
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE senhas SET status = 'faltou' WHERE id = p_id AND status = 'chamada';
$$;

GRANT EXECUTE ON FUNCTION gerar_senha(TEXT, BOOLEAN), chamar_senha(TEXT, TEXT, TEXT),
  rechamar_senha(UUID, TEXT), faltou_senha(UUID) TO anon, authenticated;
