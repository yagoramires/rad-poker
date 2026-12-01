export const TITLE_MAX = 200
export const SUBTASK_MAX = 200
export const SUBTASKS_MAX = 30

const len = (s: string) => [...s].length // characters, not UTF-16 units: the server counts runes

// JS trim keeps U+0085 (NEL); Go's TrimSpace drops it, so strip it too.
export const trim = (s: string) => s.replace(/^[\s\u0085]+|[\s\u0085]+$/g, '')

export function parseSubtasks(text: string): string[] {
  return text.split(/\r?\n/).map(trim).filter(Boolean)
}

export function validateTask(title: string, subtasks: string[]): string | null {
  const t = trim(title)
  if (!t) return 'Informe o título.'
  if (len(t) > TITLE_MAX) return `O título pode ter até ${TITLE_MAX} caracteres.`
  if (subtasks.length > SUBTASKS_MAX) return `Use até ${SUBTASKS_MAX} subtarefas.`
  if (subtasks.some(s => len(s) > SUBTASK_MAX)) return `Cada subtarefa pode ter até ${SUBTASK_MAX} caracteres.`
  return null
}

// Parses the textarea, then validates the parsed list (never the raw lines).
export function checkTaskInput(title: string, subtasksText: string): { subtasks: string[]; error: string | null } {
  const subtasks = parseSubtasks(subtasksText)
  const error = validateTask(title, subtasks)
  if (error) return { subtasks, error }
  // The server closes the socket above 16 KiB; 3-/4-byte chars and escapes can exceed it within the char limits.
  const bytes = new TextEncoder().encode(JSON.stringify({ title: trim(title), subtasks })).length
  return { subtasks, error: bytes > 15 << 10 ? 'A tarefa é grande demais.' : null }
}
