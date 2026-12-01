import type { WSMessage } from '../types/poker'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const WS_BASE_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8000'

export async function getPeerId(): Promise<string> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/ws/id`, {
      signal: AbortSignal.timeout(10000)
    })
    if (!response.ok) {
      throw new Error(`Erro ao obter Peer ID: ${response.status} ${response.statusText}`)
    }
    const peerId = await response.text()
    if (!peerId || !peerId.trim()) {
      throw new Error('Peer ID vazio recebido do servidor')
    }
    return peerId.trim()
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === 'AbortError') {
        throw new Error('Timeout ao conectar ao servidor. Verifique se o backend está rodando.')
      }
      throw error
    }
    throw new Error('Erro desconhecido ao obter Peer ID')
  }
}

export const PING_INTERVAL_MS = 25_000
export const PONG_TIMEOUT_MS = 10_000
export const RECONNECT_BASE_DELAY_MS = 1_000
export const RECONNECT_MAX_DELAY_MS = 15_000

// Local events (not from the server) delivered through on(): 'open' on every
// authenticated socket (payload {uid, name, org}), 'reconnecting' when the socket dropped
// and a retry is scheduled, 'unauthorized' / 'replaced' when the server ends the session for good.
export class SignalingClient {
  private serverUrl: string
  private ws: WebSocket | null = null
  private peerId: string | null = null
  private messageHandlers: Map<string, Set<(message: WSMessage) => void>> = new Map()
  private reconnectDelay = RECONNECT_BASE_DELAY_MS
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private pingTimer: ReturnType<typeof setInterval> | null = null
  private pongTimer: ReturnType<typeof setTimeout> | null = null
  private stopped = false
  private onFirstOpen: ((peerId: string) => void) | null = null

  private getToken: () => Promise<string>
  private authenticated = false

  constructor(
    serverUrl: string = WS_BASE_URL,
    getToken: () => Promise<string> = () => Promise.reject(new Error('Sem token de autenticação')),
  ) {
    this.serverUrl = serverUrl
    this.getToken = getToken
  }

  // Resolves on the first open; failures are retried forever, so it never rejects.
  connect(customPeerId: string | null = null): Promise<string> {
    if (this.ws) {
      return Promise.resolve(this.peerId!)
    }
    this.stopped = false
    this.peerId = customPeerId ?? this.peerId
    return new Promise((resolve) => {
      this.onFirstOpen = resolve
      void this.openSocket()
    })
  }

  private async openSocket() {
    this.reconnectTimer = null
    try {
      this.peerId ??= await getPeerId()
    } catch (error) {
      console.error('[WS] Erro ao obter Peer ID:', error)
      if (!this.stopped) this.scheduleReconnect()
      return
    }
    if (this.stopped) return

    const ws = new WebSocket(`${this.serverUrl}/api/peerjs?id=${this.peerId}`)
    this.ws = ws
    this.authenticated = false

    // Fresh token on every socket; 'open' and the heartbeat wait for AUTH_OK.
    ws.onopen = () => {
      Promise.resolve().then(() => this.getToken()).then(
        (token) => {
          if (this.ws === ws) ws.send(JSON.stringify({ type: 'AUTH', payload: { token } }))
        },
        () => {
          if (this.ws === ws) this.dropSocket()
        },
      )
    }

    ws.onmessage = (event) => {
      if (this.ws !== ws) return // late frame from a dropped socket
      try {
        this.handleMessage(JSON.parse(event.data))
      } catch (error) {
        console.error('[WS] Erro ao processar mensagem:', error)
      }
    }

    ws.onerror = (error) => console.error('[WS] Erro:', error)

    ws.onclose = (event) => {
      if (this.ws !== ws) return // stale socket already replaced or dropped
      console.log('[WS] Desconectado', event.code, event.reason)
      this.dropSocket()
    }
  }

  // Forgets the current socket (closing it if still alive) and schedules a retry.
  private dropSocket() {
    const ws = this.ws
    this.ws = null
    this.stopHeartbeat()
    try {
      ws?.close()
    } catch {
      // already closed
    }
    if (!this.stopped) this.scheduleReconnect()
  }

  private scheduleReconnect() {
    this.emit('reconnecting', { type: 'RECONNECTING', src: this.peerId ?? '', payload: {} })
    this.reconnectTimer = setTimeout(() => void this.openSocket(), this.reconnectDelay)
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, RECONNECT_MAX_DELAY_MS)
  }

  private sendPing() {
    if (!this.isConnected()) return
    this.ws!.send(JSON.stringify({ type: 'PING', src: this.peerId }))
    // Keep a running timer: re-arming on every probe would postpone dead-socket detection forever.
    this.pongTimer ??= setTimeout(() => this.dropSocket(), PONG_TIMEOUT_MS)
  }

  private stopHeartbeat() {
    if (this.pingTimer) clearInterval(this.pingTimer)
    if (this.pongTimer) clearTimeout(this.pongTimer)
    this.pingTimer = this.pongTimer = null
  }

  // Reconnecting: try now. Connected: probe the socket now.
  retryNow() {
    if (this.stopped) return
    // Half-dead handshake (e.g. after sleep): give up on it and retry now.
    if (this.ws?.readyState === WebSocket.CONNECTING) this.dropSocket()
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      void this.openSocket()
    } else {
      this.sendPing()
    }
  }

  private handleAuthOk(message: WSMessage) {
    this.authenticated = true
    this.stopHeartbeat()
    this.reconnectDelay = RECONNECT_BASE_DELAY_MS
    this.pingTimer = setInterval(() => this.sendPing(), PING_INTERVAL_MS)
    this.emit('open', { type: 'OPEN', src: this.peerId!, payload: message.payload })
    this.onFirstOpen?.(this.peerId!)
    this.onFirstOpen = null
  }

  // unauthorized/replaced end the session for good: no retry, no timers.
  private stopForGood(code: 'unauthorized' | 'replaced', message: WSMessage) {
    this.stopped = true
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
    this.stopHeartbeat()
    const ws = this.ws
    this.ws = null
    ws?.close()
    this.emit(code, message)
  }

  private handleMessage(message: WSMessage) {
    if (message.type === 'AUTH_OK') {
      this.handleAuthOk(message)
      return
    }
    if (message.type === 'ERROR') {
      const code = (message.payload as { code?: string } | undefined)?.code
      if (code === 'unauthorized' || code === 'replaced') return this.stopForGood(code, message)
      // Connection id held by another account: get a fresh one on the next attempt.
      if (code === 'forbidden' && !this.authenticated) this.peerId = null
    }
    if (message.type === 'PONG') {
      if (this.pongTimer) clearTimeout(this.pongTimer)
      this.pongTimer = null
      return
    }
    this.emit(message.type, message)
    this.emit('*', message)
  }

  sendMessage(message: WSMessage) {
    if (this.isConnected()) {
      try {
        const msgToSend = {
          ...message,
          src: this.peerId
        }
        this.ws!.send(JSON.stringify(msgToSend))
      } catch (error) {
        console.error('[WS] Erro ao enviar mensagem:', error)
        throw new Error('Erro ao enviar mensagem. Verifique a conexão.')
      }
    } else {
      const error = new Error('WebSocket não está conectado')
      console.warn(error.message)
      throw error
    }
  }

  on(type: string, handler: (message: WSMessage) => void) {
    if (!this.messageHandlers.has(type)) {
      this.messageHandlers.set(type, new Set())
    }
    this.messageHandlers.get(type)!.add(handler)
  }

  off(type: string, handler: (message: WSMessage) => void) {
    this.messageHandlers.get(type)?.delete(handler)
  }

  private emit(type: string, message: WSMessage) {
    this.messageHandlers.get(type)?.forEach(handler => handler(message))
  }

  disconnect() {
    console.log('[WS] Desconectando WebSocket...')
    this.stopped = true
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
    this.stopHeartbeat()
    this.ws?.close(1000, 'Client disconnect')
    this.ws = null
    this.messageHandlers.clear()
  }

  // Forget the cached connection id (call on sign-out so the next account gets its own).
  resetPeerId() {
    this.peerId = null
  }

  getPeerId(): string | null {
    return this.peerId
  }

  isConnected(): boolean {
    return this.authenticated && this.ws?.readyState === WebSocket.OPEN
  }
}
