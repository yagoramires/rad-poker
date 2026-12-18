import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { Window } from '../components/Window'
import { useAuth } from '../hooks/useAuth'
import { fetchHistory, UnauthorizedError } from '../services/history'
import { groupByDay, resultSummary, votesLine } from '../utils/history'
import type { Estimate } from '../types/poker'

const btn =
  'bg-win98-gray border-2 border-win98-white border-r-win98-dark-gray border-b-win98-dark-gray px-3 py-1 text-[11px] font-bold cursor-pointer active:border-win98-dark-gray active:border-r-win98-white active:border-b-win98-white hover:bg-win98-light-gray'

function History() {
  const navigate = useNavigate()
  const { getToken, signOut } = useAuth()
  const [items, setItems] = useState<Estimate[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [open, setOpen] = useState<Set<string>>(new Set())
  // Cursor of the page being requested; undefined = first page. Retry reuses it.
  const cursor = useRef<string | undefined>(undefined)
  // Bumped on every load and on unmount so late responses are ignored.
  const request = useRef(0)

  const fetchPage = useCallback(async () => {
    const id = ++request.current
    try {
      const page = await fetchHistory(await getToken(), cursor.current)
      if (id !== request.current) return
      setItems(prev => (cursor.current ? [...prev, ...page.items] : page.items))
      setNext(page.next)
    } catch (e) {
      if (id !== request.current) return
      if (e instanceof UnauthorizedError) void signOut('unauthorized')
      else setError(true)
    } finally {
      if (id === request.current) setLoading(false)
    }
  }, [getToken, signOut])

  const load = () => {
    setLoading(true)
    setError(false)
    void fetchPage()
  }

  useEffect(() => {
    void fetchPage()
    return () => {
      request.current++ // eslint-disable-line react-hooks/exhaustive-deps -- invalidates in-flight loads
    }
  }, [fetchPage])

  const loadMore = () => {
    cursor.current = next ?? undefined
    load()
  }

  const toggle = (key: string) =>
    setOpen(prev => {
      const s = new Set(prev)
      if (!s.delete(key)) s.add(key)
      return s
    })

  return (
    <Window
      title="Histórico de estimativas"
      icon="📜"
      maxWidth="max-w-[600px]"
      onClose={() => navigate('/')}
      footerLeft={<span>Pronto</span>}
    >
      <div className="flex-1 min-h-0 overflow-y-auto text-[11px] sm:text-[10px]">
        {groupByDay(items).map(group => (
          <section key={group.day} className="mb-2">
            <h2 className="font-bold border-b border-win98-dark-gray mb-1">{group.day}</h2>
            {group.items.map(e => {
              const key = `${e.roomId}_${e.taskId}`
              const isOpen = open.has(key)
              return (
                <div key={key} className="mb-1">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggle(key)}
                    className="w-full text-left flex gap-1 hover:bg-win98-light-gray"
                  >
                    <span aria-hidden>{isOpen ? '▾' : '▸'}</span>
                    <span className="flex-1 min-w-0 break-words">{e.title}</span>
                    <span className="shrink-0">{resultSummary(e)}</span>
                  </button>
                  {isOpen && (
                    <div className="pl-4 break-words">
                      {(e.subtasks ?? []).map((s, i) => (
                        <div key={i}>· {s}</div>
                      ))}
                      <div>{votesLine(e)}</div>
                    </div>
                  )}
                </div>
              )
            })}
          </section>
        ))}
        {loading && <p>Carregando…</p>}
        {!loading && !error && items.length === 0 && <p>Nenhuma estimativa registrada ainda</p>}
        {error && (
          <div role="alert" className="flex items-center gap-2 my-1">
            <span>Não foi possível carregar o histórico.</span>
            <button type="button" className={btn} onClick={load}>
              Tentar de novo
            </button>
          </div>
        )}
        {!loading && !error && next !== null && (
          <button type="button" className={btn} onClick={loadMore}>
            Carregar mais
          </button>
        )}
      </div>
    </Window>
  )
}

export default History
