export const TITLE_MAX = 200
export const SUBTASK_MAX = 200
export const SUBTASKS_MAX = 30

const len = (s: string) => [...s].length // characters, not UTF-16 units: the server counts runes

export function parseSubtasks(text: string): string[] {
  return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
}

export function validateTask(title: string, subtasks: string[]): string | null {
  const t = title.trim()
  if (!t) return 'Informe o título.'
  if (len(t) > TITLE_MAX) return `O título pode ter até ${TITLE_MAX} caracteres.`
  if (subtasks.length > SUBTASKS_MAX) return `Use até ${SUBTASKS_MAX} subtarefas.`
  if (subtasks.some(s => len(s) > SUBTASK_MAX)) return `Cada subtarefa pode ter até ${SUBTASK_MAX} caracteres.`
  return null
}

// Parses the textarea, then validates the parsed list (never the raw lines).
export function checkTaskInput(title: string, subtasksText: string): { subtasks: string[]; error: string | null } {
  const subtasks = parseSubtasks(subtasksText)
  return { subtasks, error: validateTask(title, subtasks) }
}
