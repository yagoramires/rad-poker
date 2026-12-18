import { useEffect, useState, useMemo } from 'react'
import { useSearchParams, useNavigate, Navigate } from 'react-router-dom'
import { usePokerSession } from '../hooks/usePokerSession'
import { useToast } from '../hooks/useToast'
import { ToastContainer } from '../components/Toast'
import { Window } from '../components/Window'
import { CONNECTION_LABELS } from '../types/poker'
import { RoomInfo } from '../components/RoomInfo'
import { CurrentTask } from '../components/CurrentTask'
import { TaskDialog } from '../components/TaskDialog'
import { PokerCards } from '../components/PokerCards'
import { PlayersList } from '../components/PlayersList'
import { ActionButtons } from '../components/ActionButtons'
import { Dialog, EditPlayerInfoDialog } from '../components/Dialog'
import type { PlayerRole } from '../types/poker'
import { getCachedPlayerRole, isPlayerRole } from '../utils/storage'
import { isValidRoomCode, normalizeRoomCode } from '../utils/room'

function Poker() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const roomCode = normalizeRoomCode(searchParams.get('room') || 'DEFAULT')
  const isRoomValid = isValidRoomCode(roomCode)
  const roleParam = searchParams.get('role')
  const playerRole = isPlayerRole(roleParam) ? roleParam : getCachedPlayerRole()
  const { toasts, removeToast, success, error, info, warning } = useToast()
  const [shakeWindow, setShakeWindow] = useState(false)
  const [secretClicks, setSecretClicks] = useState(0)
  const [streamingMode, setStreamingMode] = useState(false)
  const [showEditPlayerDialog, setShowEditPlayerDialog] = useState(false)
  const [taskDialog, setTaskDialog] = useState<'new' | 'edit' | null>(null)

  const handleEditPlayerConfirm = (role: PlayerRole) => {
    const newParams = new URLSearchParams(searchParams)
    newParams.set('role', role)
    setSearchParams(newParams)
    success('Função atualizada!')
  }

  const {
    myVote,
    connectionStatus,
    votesRevealed,
    players,
    hostId,
    pokerCards,
    vote,
    revealVotes,
    resetVotes,
    clearVote,
    myPlayerName,
    myPlayerRole,
    myPeerId,
    connectionError,
    error: sessionError,
    currentTask,
    newTask,
    editTask,
    reconnect,
    setNotificationHandler
  } = usePokerSession(isRoomValid ? roomCode : '', playerRole)

  useEffect(() => {
    setNotificationHandler((msg: string, type: 'info' | 'success' | 'warning' | 'error') => {
      switch (type) {
        case 'success':
          success(msg)
          break
        case 'error':
          error(msg)
          break
        case 'warning':
          warning(msg)
          break
        default:
          info(msg)
      }
    })
  }, [setNotificationHandler, success, error, warning, info])

  useEffect(() => {
    if (connectionError) {
      error(connectionError)
    }
  }, [connectionError, error])

  useEffect(() => {
    if (sessionError) {
      warning(sessionError)
    }
  }, [sessionError, warning])

  const myVoteIndex = useMemo(() => {
    if (myVote === null) return null
    return pokerCards.findIndex(card => card === myVote)
  }, [myVote, pokerCards])

  const copyRoomCode = async () => {
    const url = new URL(window.location.href)
    url.searchParams.delete('role')
    url.searchParams.set('room', roomCode)
    const linkToCopy = url.toString()

    try {
      await navigator.clipboard.writeText(linkToCopy)
      success('Link da sala copiado!')
    } catch {
      try {
        const textArea = document.createElement('textarea')
        textArea.value = linkToCopy
        document.body.appendChild(textArea)
        textArea.select()
        document.execCommand('copy')
        document.body.removeChild(textArea)
        success('Link da sala copiado!')
      } catch {
        error('Erro ao copiar link da sala')
      }
    }
  }

  const isHost = hostId !== null && hostId === myPeerId
  const canReveal = isHost ? !votesRevealed : (myVote !== null && !votesRevealed)

  const handleTitleClick = () => {
    setSecretClicks(prev => prev + 1)
    if (secretClicks >= 6) {
      setShakeWindow(true)
      success('🎉 Você encontrou um easter egg! A janela está tremendo!')
      setTimeout(() => setShakeWindow(false), 500)
      setSecretClicks(0)
    }
  }

  if (!isRoomValid) return <Navigate to="/" replace />

  return (
    <>
      <EditPlayerInfoDialog
        isOpen={showEditPlayerDialog}
        onClose={() => setShowEditPlayerDialog(false)}
        onConfirm={handleEditPlayerConfirm}
        currentRole={myPlayerRole || playerRole}
      />
      <TaskDialog
        isOpen={taskDialog !== null}
        mode={taskDialog ?? 'new'}
        initial={currentTask ?? undefined}
        onClose={() => setTaskDialog(null)}
        onSubmit={taskDialog === 'edit' ? editTask : newTask}
      />
      <Dialog
        isOpen={connectionStatus === 'replaced'}
        onClose={() => navigate('/')}
        title="Sessão aberta em outro lugar"
        icon="⚠️"
        buttonLabel="Usar aqui"
        onButtonClick={reconnect}
      >
        <p className="text-[11px]">Você abriu o RadPoker em outro lugar.</p>
      </Dialog>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <Window
        title="Scrum Poker - Planning Session"
        icon="🎴"
        onTitleClick={handleTitleClick}
        titleHint="Clique aqui algumas vezes... 😉"
        onClose={() => navigate('/')}
        maxWidth="max-w-[900px] lg:max-w-[1000px]"
        className={shakeWindow ? 'animate-shake' : ''}
        footerLeft={<span>{CONNECTION_LABELS[connectionStatus]}</span>}
        footerRight={<span>Jogadores: {players.length}</span>}
        headerActions={
          <button
            onClick={() => setStreamingMode(!streamingMode)}
            className={`bg-win98-gray border border-win98-white border-r-win98-dark-gray border-b-win98-dark-gray px-1.5 py-0.5 text-[9px] cursor-pointer flex items-center justify-center leading-none active:border-win98-dark-gray active:border-r-win98-white active:border-b-win98-white hover:bg-win98-light-gray transition-colors xs:px-1 xs:text-[8px] ${
              streamingMode ? 'bg-[#ffffe1] border-[#0000ff]' : ''
            }`}
            title={streamingMode ? 'Modo Streaming Ativo - Sua estimativa não será exibida até ser revelada' : 'Ativar Modo Streaming - Oculte sua estimativa'}
          >
            {streamingMode ? '📺' : '📹'}
          </button>
        }
      >
        <div className="flex flex-col h-full min-h-0">
          <RoomInfo
            roomCode={roomCode}
            status={connectionStatus}
            playerName={myPlayerName || 'Jogador'}
            onCopyRoomCode={copyRoomCode}
            onEditPlayer={() => setShowEditPlayerDialog(true)}
          />

          {connectionError && (
            <>
              <div className="h-0.5 bg-win98-dark-gray border-t border-win98-white my-2 shrink-0 sm:my-1.5 xs:my-1"></div>
              <div className="bg-[#ffcccc] border-2 border-[#aa0000] p-2 my-2 text-[11px] text-[#aa0000] font-bold wrap-break-words">
                {connectionError}
              </div>
            </>
          )}

          <CurrentTask task={currentTask} isHost={isHost} onNew={() => setTaskDialog('new')} onEdit={() => setTaskDialog('edit')} />

          <PokerCards
            cards={pokerCards}
            selectedIndex={myVoteIndex}
            votesRevealed={votesRevealed}
            onVote={vote}
            streamingMode={streamingMode}
            disabled={connectionStatus !== 'connected'}
          />

          <div className="flex-1 min-h-0 overflow-hidden">
            <PlayersList
              players={players}
              myPeerId={myPeerId}
              myPlayerRole={myPlayerRole}
              votesRevealed={votesRevealed}
            />
          </div>

          <div className="shrink-0">
            <ActionButtons
            canReveal={canReveal}
            votesRevealed={votesRevealed}
            hasVote={myVote !== null}
            onReveal={revealVotes}
            onClear={clearVote}
            onReset={resetVotes}
            isHost={isHost}
            disabled={connectionStatus !== 'connected'}
            />
          </div>
        </div>
      </Window>
    </>
  )
}

export default Poker
