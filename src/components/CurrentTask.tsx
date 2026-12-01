import type { Task } from '../types/poker'

interface CurrentTaskProps {
  task: Task | null
  isHost: boolean
  onNew: () => void
  onEdit: () => void
}

const BTN = 'bg-win98-gray border-2 border-win98-white border-r-win98-dark-gray border-b-win98-dark-gray px-2 py-0.5 text-[10px] cursor-pointer active:border-win98-dark-gray active:border-r-win98-white active:border-b-win98-white'

export function CurrentTask({ task, isHost, onNew, onEdit }: CurrentTaskProps) {
  if (!task && !isHost) return null
  return (
    <>
      <div className="h-0.5 bg-win98-dark-gray border-t border-win98-white my-2 shrink-0 sm:my-1.5 xs:my-1"></div>
      <div className="mb-4 shrink-0 sm:mb-3 xs:mb-2.5 min-w-0">
        <div className="flex items-center gap-2 mb-2 sm:mb-1.5">
          <span className="text-[11px] font-bold text-black sm:text-[10px] xs:text-[9px]">Tarefa Atual:</span>
          {isHost && (
            <>
              <button onClick={onNew} className={BTN}>Nova tarefa</button>
              {task && <button onClick={onEdit} className={BTN}>Editar</button>}
            </>
          )}
        </div>
        <div className="bg-win98-white border-2 border-win98-dark-gray border-r-win98-white border-b-win98-white p-2 text-[11px] min-w-0 sm:p-1.5 sm:text-[10px] xs:p-1 xs:text-[9px]">
          {task ? (
            <>
              <div className="font-bold break-words [overflow-wrap:anywhere]">{task.title}</div>
              {task.subtasks.map((s, i) => (
                <div key={i} className="break-words [overflow-wrap:anywhere]">· {s}</div>
              ))}
            </>
          ) : (
            'Nenhuma tarefa definida'
          )}
        </div>
      </div>
    </>
  )
}
