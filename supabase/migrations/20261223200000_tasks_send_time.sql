-- Horário de envio da tarefa pelo WhatsApp (São Paulo). Vazio = padrão:
-- hoje sai na hora; amanhã em diante sai às 07h do dia.
alter table public.tasks add column if not exists send_time time;

-- A fila passa a ser conferida a cada 5 minutos (antes: só às 07h), para os envios com horário marcado.
select cron.alter_job((select jobid from cron.job where jobname = 'flush-whatsapp-queue'), schedule := '*/5 * * * *');
