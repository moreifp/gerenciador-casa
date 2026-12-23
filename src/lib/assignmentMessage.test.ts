import { describe, expect, it } from 'vitest';
import { assignmentMessage, spInstant, taskSendAt } from '../../supabase/functions/_shared/assignment-message';

describe('task assignment WhatsApp message', () => {
  it('says Hoje and uses the sender first name without an app link', () => {
    expect(assignmentMessage('Limpar cozinha', '2026-10-04', 'Fausto Moreira', '2026-10-04')).toBe('👷📋 *Limpar cozinha*\n📅 Hoje\nDe: Fausto\n\nResponda esta mensagem com *feito* ou conte o que aconteceu.');
  });
  it('says Amanhã for the next day', () => {
    expect(assignmentMessage('Varrer', '2026-10-05', 'Fausto', '2026-10-04')).toContain('📅 Amanhã');
  });
  it('shows day and month for later tasks', () => {
    expect(assignmentMessage('Varrer', '2026-10-19', 'Fausto', '2026-10-04')).toContain('📅 19/10');
  });
});

describe('horário de envio da tarefa', () => {
  const today = '2026-12-23';
  const now = Date.parse('2026-12-23T19:30:00Z'); // 16h30 em São Paulo
  it('hoje sem horário escolhido sai na hora', () => {
    expect(taskSendAt(today, null, today, now)).toBeNull();
  });
  it('amanhã sai às 7h do dia', () => {
    expect(taskSendAt('2026-12-24', null, today, now)).toBe('2026-12-24T10:00:00.000Z');
  });
  it('data do calendário sai às 7h do dia', () => {
    expect(taskSendAt('2026-12-30', null, today, now)).toBe(spInstant('2026-12-30', '07:00'));
  });
  it('horário escolhido vale para hoje, amanhã e calendário', () => {
    expect(taskSendAt(today, '18:00:00', today, now)).toBe('2026-12-23T21:00:00.000Z');
    expect(taskSendAt('2026-12-24', '10:00:00', today, now)).toBe('2026-12-24T13:00:00.000Z');
  });
  it('horário que já passou hoje sai na hora', () => {
    expect(taskSendAt(today, '09:00:00', today, now)).toBeNull();
  });
  it('data no passado ou sem data sai na hora', () => {
    expect(taskSendAt('2026-12-20', '10:00', today, now)).toBeNull();
    expect(taskSendAt(null, null, today, now)).toBeNull();
  });
});
