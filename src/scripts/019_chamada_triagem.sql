-- Painel de chamada: passa a aceitar chamadas da triagem.
-- Rodar uma vez no SQL Editor do Supabase. Não altera dados já gravados.
ALTER TABLE chamadas DROP CONSTRAINT IF EXISTS chamadas_tipo_check;
ALTER TABLE chamadas ADD CONSTRAINT chamadas_tipo_check
  CHECK (tipo IN ('exame', 'consulta', 'retorno', 'triagem'));
