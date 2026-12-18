export type PokerCard = number | '?' | '☕'

export type PlayerRole = 'frontend' | 'backend' | 'fullstack' | 'designer' | 'product' | 'qa' | 'other'

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'replaced'

export const CONNECTION_LABELS: Record<ConnectionStatus, string> = {
  connecting: '🟡 Conectando…',
  connected: '🟢 Conectado',
  reconnecting: '🟡 Reconectando…',
  disconnected: '🔴 Desconectado',
  replaced: '🔴 Sessão aberta em outro lugar',
}

export interface Player {
  id: string
  name: string
  role?: PlayerRole
  vote?: PokerCard | null
  connected?: boolean
  hasVoted?: boolean
  isHost?: boolean
}

export interface WSMessage {
  type: string
  dst?: string
  src?: string
  payload?: unknown
}

export interface JoinRoomPayload {
  roomId: string
  role?: PlayerRole
}

export interface VotePayload {
  roomId: string
  vote: PokerCard
}

export interface RoomStatePayload {
  roomId: string
  hostId?: string
  players: Player[]
  currentTask: string
  votesRevealed: boolean
}

export interface PlayerJoinedPayload {
  roomId: string
  player: Player
}

export interface PlayerLeftPayload {
  roomId: string
  playerId: string
}

export interface VoteReceivedPayload {
  roomId: string
  playerId: string
  hasVoted: boolean
}

export interface VotesRevealedPayload {
  roomId: string
  votes: Record<string, number | string>
}

export interface NewTaskPayload {
  roomId: string
  task: string
}

export interface PokerSessionState {
  roomCode: string
  myPeerId: string
  myPlayerName: string
  myPlayerRole?: PlayerRole
  players: Player[]
  hostId: string | null
  currentTask: string
  isConnected: boolean
  connectionStatus: ConnectionStatus
  votesRevealed: boolean
  myVote: PokerCard | null
  error: string | null
  connectionError: string | null
}
