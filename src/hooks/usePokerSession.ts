import { useState, useEffect, useCallback, useRef } from 'react'
import { SignalingClient } from '../services/signaling'
import { useAuth } from './useAuth'
import { reconcileMyVote, isConnectionError, isVoteLost } from '../utils/session'
import type { 
  PokerSessionState, 
  WSMessage, 
  RoomStatePayload, 
  PlayerJoinedPayload,
  PlayerLeftPayload,
  JoinRoomPayload,
  VotePayload,
  PlayerRole,
  PokerCard,
  NewTaskPayload
} from '../types/poker'

const NO_CONNECTION = 'Sem conexão — tente de novo quando reconectar'

const pokerCards: PokerCard[] = ['☕', 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, '?']

const voteKey = (room: string) => `radpoker:vote:${room}`

function readStoredVote(room: string): PokerCard | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(voteKey(room)) ?? 'null')
    return pokerCards.includes(v) ? v : null
  } catch {
    return null
  }
}

function writeStoredVote(room: string, card: PokerCard | null) {
  try {
    if (card === null) sessionStorage.removeItem(voteKey(room))
    else sessionStorage.setItem(voteKey(room), JSON.stringify(card))
  } catch {
    // storage unavailable: the card just isn't restored after a reload
  }
}

export function usePokerSession(roomCode: string, playerRole?: PlayerRole) {
  const { getToken, signOut } = useAuth()
  const [state, setState] = useState<PokerSessionState>(() => ({
    roomCode,
    myPeerId: '',
    myPlayerName: '',
    myPlayerRole: playerRole,
    players: [],
    hostId: null,
    currentTask: null,
    isConnected: false,
    connectionStatus: 'connecting',
    votesRevealed: false,
    myVote: null,
    error: null,
    connectionError: null
  }))

  const signalingClientRef = useRef<SignalingClient | null>(null)
  const playerRoleRef = useRef(playerRole) // read on every 'open', so a role change needs no new socket
  const myIdRef = useRef('') // my uid from 'open': the server seats players by uid, not by connection id
  const pendingVoteRef = useRef<PokerCard | null>(null)
  const unconfirmedVoteRef = useRef(false) // a vote was pending when the socket reopened; the first ROOM_STATE tells if it arrived
  const notificationHandlerRef = useRef<((msg: string, type: 'info' | 'success' | 'warning' | 'error') => void) | null>(null)

  const handleMessage = useCallback((message: WSMessage) => {
    switch (message.type) {
      case 'OPEN': {
        break
      }

      case 'ROOM_STATE': {
        const payload = message.payload as RoomStatePayload
        
        const votesRevealed = payload.votesRevealed || false
        const myPlayer = payload.players?.find(p => p.id === myIdRef.current)
        const pending = pendingVoteRef.current
        if (myPlayer) {
          if (isVoteLost(unconfirmedVoteRef.current, myPlayer, votesRevealed)) {
            notificationHandlerRef.current?.('Seu voto não chegou, vote de novo', 'warning')
          }
          unconfirmedVoteRef.current = false
        }
        if (myPlayer?.hasVoted || votesRevealed || !myPlayer) pendingVoteRef.current = null
        if (myPlayer && !myPlayer.hasVoted && !pending) writeStoredVote(roomCode, null)
        const stored = readStoredVote(roomCode)

        setState(prev => {
          return {
            ...prev,
            players: payload.players || [],
            hostId: payload.hostId || null,
            currentTask: payload.currentTask ?? null,
            votesRevealed,
            myVote: reconcileMyVote(prev.myVote, myPlayer, votesRevealed, pending, stored)
          }
        })
        break
      }

      case 'PLAYER_JOINED': {
        const payload = message.payload as PlayerJoinedPayload
        
        notificationHandlerRef.current?.(`${payload.player.name} entrou na sala`, 'info')
        break
      }

      case 'PLAYER_LEFT': {
        const payload = message.payload as PlayerLeftPayload
        
        setState(prev => {
          const leavingPlayer = prev.players.find(p => p.id === payload.playerId)
          if (leavingPlayer) {
            notificationHandlerRef.current?.(`${leavingPlayer.name} saiu da sala`, 'warning')
          }
          return prev
        })
        break
      }

      case 'VOTE_RECEIVED': {
        break
      }

      case 'VOTES_REVEALED': {
        notificationHandlerRef.current?.('Estimativas reveladas!', 'success')
        break
      }

      case 'VOTES_RESET': {
        writeStoredVote(roomCode, null)
        pendingVoteRef.current = null
        setState(prev => ({
          ...prev,
          myVote: null,
          votesRevealed: false
        }))
        
        notificationHandlerRef.current?.('Nova rodada iniciada', 'info')
        break
      }

      case 'NEW_TASK': {
        writeStoredVote(roomCode, null)
        pendingVoteRef.current = null
        const payload = message.payload as NewTaskPayload

        setState(prev => ({
          ...prev,
          currentTask: payload.task,
          myVote: null,
          votesRevealed: false
        }))

        notificationHandlerRef.current?.(`Nova tarefa: ${payload.task.title}`, 'info')
        break
      }

      // Votes survive an edit: no stored-vote or pending-vote reset here.
      case 'TASK_UPDATED': {
        const payload = message.payload as NewTaskPayload
        setState(prev => ({ ...prev, currentTask: payload.task }))
        notificationHandlerRef.current?.('Tarefa atualizada', 'info')
        break
      }

      case 'ERROR': {
        const payload = message.payload as { code?: string; error: string }
        console.error('[POKER] Erro:', payload)

        if (isConnectionError(payload.code)) {
          setState(prev => ({ ...prev, connectionError: payload.error }))
        } else {
          notificationHandlerRef.current?.(payload.error, 'error')
        }
        break
      }
    }
  }, [roomCode])

  useEffect(() => {
    if (!roomCode) {
      return
    }

    // Guard on the client itself: isConnected() is false while a socket waits for AUTH_OK.
    if (signalingClientRef.current) {
      return
    }

    const client = new SignalingClient(undefined, getToken)
    signalingClientRef.current = client

    const handleOpen = (message: WSMessage) => {
      const me = message.payload as { uid: string; name: string }
      myIdRef.current = me.uid
      unconfirmedVoteRef.current = pendingVoteRef.current !== null
      pendingVoteRef.current = null // reconnect: the server may not have it
      setState(prev => ({
        ...prev,
        myPeerId: me.uid,
        myPlayerName: me.name,
        isConnected: true,
        connectionStatus: 'connected',
        connectionError: null,
        error: null
      }))

      // Every open (including reconnects) is a fresh socket: the server forgot us, so rejoin.
      try {
        client.sendMessage({
          type: 'JOIN_ROOM',
          payload: { roomId: roomCode, role: playerRoleRef.current } as JoinRoomPayload
        })
      } catch (error) {
        console.error('[POKER] Erro ao entrar na sala:', error)
      }
    }

    const handleReconnecting = () => {
      setState(prev => ({ ...prev, isConnected: false, connectionStatus: 'reconnecting' }))
    }

    const handleReplaced = () => {
      setState(prev => ({ ...prev, isConnected: false, connectionStatus: 'replaced' }))
    }

    const handleUnauthorized = () => void signOut('unauthorized')

    const retry = () => client.retryNow()
    const onVisible = () => {
      if (document.visibilityState === 'visible') client.retryNow()
    }

    client.on('*', handleMessage)
    client.on('open', handleOpen)
    client.on('reconnecting', handleReconnecting)
    client.on('replaced', handleReplaced)
    client.on('unauthorized', handleUnauthorized)
    window.addEventListener('online', retry)
    document.addEventListener('visibilitychange', onVisible)

    client.connect()

    return () => {
      window.removeEventListener('online', retry)
      document.removeEventListener('visibilitychange', onVisible)
      client.disconnect()
      // Drop the client (and its cached connection id): a later account never reuses it.
      signalingClientRef.current = null
    }
  }, [roomCode, handleMessage, getToken, signOut])

  // After 'replaced': take the session back here; the other tab gets replaced in turn.
  const reconnect = useCallback(() => {
    setState(prev => ({ ...prev, connectionStatus: 'connecting' }))
    void signalingClientRef.current?.connect()
  }, [])

  // Sends or tells the user it could not; returns whether the message went out.
  const send = useCallback((message: WSMessage): boolean => {
    try {
      const client = signalingClientRef.current
      if (!client) throw new Error(NO_CONNECTION)
      client.sendMessage(message)
      return true
    } catch {
      notificationHandlerRef.current?.(NO_CONNECTION, 'error')
      return false
    }
  }, [])

  // Role change: rejoin on the same socket (the server keeps seat and vote). A reconnect would close
  // with 1000, which the server treats as leaving the room. Not connected: the next 'open' sends it.
  useEffect(() => {
    if (playerRoleRef.current === playerRole) return
    playerRoleRef.current = playerRole
    if (signalingClientRef.current?.isConnected()) {
      send({ type: 'JOIN_ROOM', payload: { roomId: roomCode, role: playerRole } as JoinRoomPayload })
    }
  }, [playerRole, roomCode, send])

  const vote = useCallback((cardIndex: number) => {
    if (cardIndex < 0 || cardIndex >= pokerCards.length) {
      return
    }

    const card = pokerCards[cardIndex]
    const payload: VotePayload = { roomId: roomCode, vote: card }
    if (send({ type: 'VOTE', payload })) {
      pendingVoteRef.current = card
      writeStoredVote(roomCode, card)
      setState(prev => ({ ...prev, myVote: card, error: null }))
    }
  }, [roomCode, send])

  const revealVotes = useCallback(() => {
    send({ type: 'REVEAL_VOTES', payload: { roomId: roomCode } })
  }, [roomCode, send])

  const resetVotes = useCallback(() => {
    if (send({ type: 'RESET_VOTES', payload: { roomId: roomCode } })) {
      pendingVoteRef.current = null
      writeStoredVote(roomCode, null)
      setState(prev => ({ ...prev, myVote: null, votesRevealed: false, error: null }))
    }
  }, [roomCode, send])

  const clearVote = useCallback(() => {
    if (send({ type: 'CLEAR_VOTE', payload: { roomId: roomCode } })) {
      pendingVoteRef.current = null
      writeStoredVote(roomCode, null)
      setState(prev => ({ ...prev, myVote: null, error: null }))
    }
  }, [roomCode, send])

  const newTask = useCallback((title: string, subtasks: string[]) => {
    return send({ type: 'NEW_TASK', payload: { title, subtasks } })
  }, [send])

  const editTask = useCallback((title: string, subtasks: string[]) => {
    return send({ type: 'EDIT_TASK', payload: { title, subtasks } })
  }, [send])

  return {
    ...state,
    myPlayerRole: playerRole,
    vote,
    revealVotes,
    resetVotes,
    clearVote,
    newTask,
    editTask,
    reconnect,
    pokerCards,
    setNotificationHandler: (handler: (msg: string, type: 'info' | 'success' | 'warning' | 'error') => void) => {
      notificationHandlerRef.current = handler
    }
  }
}
