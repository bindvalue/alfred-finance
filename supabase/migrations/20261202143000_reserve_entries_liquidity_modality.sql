-- Etapa 18 · Modalidade de liquidez diária nos lançamentos do Pé de Meia (reserva de emergência)

alter table public.reserve_entries
  add column if not exists modality text
    check (modality is null or modality in ('cdb', 'tesouro_selic', 'savings', 'other'));
