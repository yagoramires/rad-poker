import { useState } from 'react'
import { Dialog } from './Dialog'
import type { Task } from '../types/poker'
import { checkTaskInput, trim } from '../utils/task'

interface TaskDialogProps {
  isOpen: boolean
  mode: 'new' | 'edit'
  initial?: Task
  onClose: () => void
  onSubmit: (title: string, subtasks: string[]) => boolean
}

const FIELD = 'bg-win98-white border-2 border-win98-dark-gray border-r-win98-white border-b-win98-white px-2 py-1 text-[11px] w-full box-border font-win98 focus:outline-none'

// Mounted only while open, so the fields start from `initial` every time.
function TaskForm({ mode, initial, onClose, onSubmit }: Omit<TaskDialogProps, 'isOpen'>) {
  const [title, setTitle] = useState(mode === 'edit' ? initial?.title ?? '' : '')
  const [subtasks, setSubtasks] = useState(mode === 'edit' ? initial?.subtasks.join('\n') ?? '' : '')
  const [error, setError] = useState<string | null>(null)

  const save = () => {
    const result = checkTaskInput(title, subtasks)
    if (result.error) return setError(result.error)
    if (onSubmit(trim(title), result.subtasks)) onClose()
  }

  return (
    <Dialog
      isOpen
      onClose={onClose}
      title={mode === 'new' ? 'Nova tarefa' : 'Editar tarefa'}
      icon="📝"
      width="max-w-[480px]"
      buttonLabel="Salvar"
      cancelLabel="Cancelar"
      onButtonClick={save}
    >
      <div className="space-y-3">
        <label className="block text-[11px] font-bold">
          Título:
          <input value={title} onChange={e => setTitle(e.target.value)} className={`${FIELD} mt-1 font-normal`} autoFocus />
        </label>
        <label className="block text-[11px] font-bold">
          Subtarefas (uma por linha):
          <textarea value={subtasks} onChange={e => setSubtasks(e.target.value)} rows={6} className={`${FIELD} mt-1 font-normal resize-y`} />
        </label>
        {error && <div role="alert" className="bg-[#ffcccc] border-2 border-[#aa0000] p-1.5 text-[11px] text-[#aa0000] font-bold">{error}</div>}
      </div>
    </Dialog>
  )
}

export function TaskDialog({ isOpen, ...rest }: TaskDialogProps) {
  return isOpen ? <TaskForm {...rest} /> : null
}
