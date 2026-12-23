export function assignmentMessage(title: string, dueDate: string | null, sender: string, today: string) {
  const [year, month, day] = today.split('-').map(Number);
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
  const date = dueDate === today ? 'Hoje' : dueDate === tomorrow ? 'Amanhã' : dueDate ? `${dueDate.slice(8, 10)}/${dueDate.slice(5, 7)}` : 'Hoje';
  return `👷📋 *${title}*\n📅 ${date}\nDe: ${sender.trim().split(/\s+/)[0] || 'Admin'}\n\nResponda esta mensagem com *feito* ou conte o que aconteceu.`;
}

/** Horário padrão de envio para tarefas de amanhã em diante (São Paulo). */
export const DEFAULT_SEND_TIME = '07:00';

/** Instante (ISO) de HH:MM num dia YYYY-MM-DD de São Paulo (UTC-3, sem horário de verão). */
export function spInstant(day: string, time: string): string {
  const [h, m] = time.split(':').map(Number);
  return new Date(Date.parse(`${day}T00:00:00Z`) + ((h + 3) * 60 + (m || 0)) * 60000).toISOString();
}

/** Quando a mensagem da tarefa deve sair. null = agora.
 *  Hoje sem horário escolhido sai na hora; amanhã em diante sai às 07h do dia, salvo horário escolhido. */
export function taskSendAt(dueDate: string | null, sendTime: string | null | undefined, today: string, nowMs: number): string | null {
  if (!dueDate || dueDate < today) return null;
  if (dueDate === today && !sendTime) return null;
  const at = spInstant(dueDate, sendTime || DEFAULT_SEND_TIME);
  return Date.parse(at) > nowMs ? at : null;
}
