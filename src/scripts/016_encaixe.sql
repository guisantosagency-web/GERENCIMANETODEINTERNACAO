-- ============================================================
-- ENCAIXE DE EMERGÊNCIA
-- Consulta lançada pela recepção (Quadro de Controle) sem ocupar vaga do médico.
-- Entra direto na fila do consultório pela ordem de chegada, como as demais.
-- O painel da TV não mostra nada sobre encaixe: a chamada é normal.
-- Pode rodar mais de uma vez sem problema.
-- ============================================================

ALTER TABLE consultations ADD COLUMN IF NOT EXISTS encaixe BOOLEAN NOT NULL DEFAULT FALSE;
