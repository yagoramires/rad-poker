import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  PING_INTERVAL_MS,
  PONG_TIMEOUT_MS,
  SignalingClient,
} from './signaling'

class FakeWebSocket {
  static CONNECTING = 0
  static OPEN = 1
  static CLOSING = 2
  static CLOSED = 3
  static instances: FakeWebSocket[] = []

  readyState = FakeWebSocket.CONNECTING
  sent: string[] = []
  closeCode?: number
  onopen: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  onerror: ((e: unknown) => void) | null = null
  onclose: ((e: { code: number; reason: string }) => void) | null = null

  url: string

  constructor(url: string) {
    this.url = url
    FakeWebSocket.instances.push(this)
  }

  send(data: string) {
    this.sent.push(data)
  }
  close(code?: number) {
    this.closeCode = code
    this.readyState = FakeWebSocket.CLOSED
  }
  open() {
    this.readyState = FakeWebSocket.OPEN
    this.onopen?.()
  }
  serverSend(obj: unknown) {
    this.onmessage?.({ data: JSON.stringify(obj) })
  }
  serverClose(code: number) {
    this.readyState = FakeWebSocket.CLOSED
    this.onclose?.({ code, reason: '' })
  }
}

const sockets = () => FakeWebSocket.instances
const last = () => sockets()[sockets().length - 1]

let client: SignalingClient

beforeEach(() => {
  FakeWebSocket.instances = []
  vi.useFakeTimers()
  vi.stubGlobal('WebSocket', FakeWebSocket)
  client = new SignalingClient('ws://test')
})

afterEach(() => {
  client.disconnect()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function connectOpen() {
  const p = client.connect('peer-1')
  await vi.advanceTimersByTimeAsync(0)
  sockets()[0].open()
  await p
}

describe('SignalingClient', () => {
  it('emits open on the first connection and on every reconnection', async () => {
    const onOpen = vi.fn()
    client.on('open', onOpen)
    await connectOpen()
    sockets()[0].serverClose(1006)
    await vi.advanceTimersByTimeAsync(1000)
    sockets()[1].open()
    expect(onOpen).toHaveBeenCalledTimes(2)
  })

  it('emits reconnecting when the socket drops', async () => {
    const onReconnecting = vi.fn()
    client.on('reconnecting', onReconnecting)
    await connectOpen()
    sockets()[0].serverClose(1006)
    expect(onReconnecting).toHaveBeenCalledTimes(1)
  })

  it('reconnects forever with delays 1s, 2s, 4s, 8s, 15s, 15s', async () => {
    await connectOpen()
    sockets()[0].serverClose(1006)
    for (const [i, delay] of [1000, 2000, 4000, 8000, 15000, 15000].entries()) {
      await vi.advanceTimersByTimeAsync(delay - 1)
      expect(sockets()).toHaveLength(i + 1)
      await vi.advanceTimersByTimeAsync(1)
      expect(sockets()).toHaveLength(i + 2)
      last().serverClose(1006)
    }
    expect(sockets()).toHaveLength(7)
  })

  it('resets the delay to 1s after a successful open', async () => {
    await connectOpen()
    sockets()[0].serverClose(1006)
    await vi.advanceTimersByTimeAsync(1000)
    sockets()[1].serverClose(1006)
    await vi.advanceTimersByTimeAsync(2000)
    sockets()[2].open()
    sockets()[2].serverClose(1006)
    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets()).toHaveLength(4)
  })

  it('retries when the id request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockRejectedValueOnce(new Error('down'))
        .mockResolvedValueOnce({ ok: true, text: async () => 'peer-9' }),
    )
    void client.connect()
    await vi.advanceTimersByTimeAsync(0)
    expect(sockets()).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets()).toHaveLength(1)
    expect(sockets()[0].url).toContain('id=peer-9')
  })

  it('sends PING every 25s and closes the socket when PONG is 10s late', async () => {
    const onReconnecting = vi.fn()
    client.on('reconnecting', onReconnecting)
    await connectOpen()
    await vi.advanceTimersByTimeAsync(PING_INTERVAL_MS)
    expect(sockets()[0].sent.map((s) => JSON.parse(s).type)).toContain('PING')
    await vi.advanceTimersByTimeAsync(PONG_TIMEOUT_MS)
    expect(sockets()[0].readyState).toBe(FakeWebSocket.CLOSED)
    expect(onReconnecting).toHaveBeenCalledTimes(1)
  })

  it('does not postpone the PONG deadline when retryNow probes again', async () => {
    await connectOpen()
    client.retryNow()
    await vi.advanceTimersByTimeAsync(6000)
    client.retryNow()
    await vi.advanceTimersByTimeAsync(3999)
    expect(sockets()[0].readyState).toBe(FakeWebSocket.OPEN)
    await vi.advanceTimersByTimeAsync(1)
    expect(sockets()[0].readyState).toBe(FakeWebSocket.CLOSED)
  })

  it('keeps the socket when PONG arrives', async () => {
    await connectOpen()
    await vi.advanceTimersByTimeAsync(PING_INTERVAL_MS)
    sockets()[0].serverSend({ type: 'PONG' })
    await vi.advanceTimersByTimeAsync(PONG_TIMEOUT_MS)
    expect(sockets()[0].readyState).toBe(FakeWebSocket.OPEN)
  })

  it('does not deliver PONG to "*" handlers', async () => {
    const onAny = vi.fn()
    client.on('*', onAny)
    await connectOpen()
    sockets()[0].serverSend({ type: 'PONG' })
    expect(onAny).not.toHaveBeenCalled()
  })

  it('retryNow reconnects immediately while waiting', async () => {
    await connectOpen()
    sockets()[0].serverClose(1006)
    client.retryNow()
    await vi.advanceTimersByTimeAsync(0)
    expect(sockets()).toHaveLength(2)
  })

  it('retryNow replaces a socket stuck in CONNECTING', () => {
    void client.connect('peer-1')
    return vi.advanceTimersByTimeAsync(0).then(() => {
      expect(sockets()).toHaveLength(1)
      client.retryNow()
      return vi.advanceTimersByTimeAsync(0).then(() => {
        expect(sockets()).toHaveLength(2)
        expect(sockets()[0].readyState).toBe(FakeWebSocket.CLOSED)
      })
    })
  })

  it('retryNow pings immediately while connected', async () => {
    await connectOpen()
    client.retryNow()
    expect(sockets()[0].sent.map((s) => JSON.parse(s).type)).toContain('PING')
    await vi.advanceTimersByTimeAsync(PONG_TIMEOUT_MS)
    expect(sockets()[0].readyState).toBe(FakeWebSocket.CLOSED)
  })

  it('disconnect closes with 1000 and never reconnects', async () => {
    await connectOpen()
    client.disconnect()
    expect(sockets()[0].closeCode).toBe(1000)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(sockets()).toHaveLength(1)
  })

  it('sendMessage throws while reconnecting', async () => {
    await connectOpen()
    sockets()[0].serverClose(1006)
    expect(() => client.sendMessage({ type: 'VOTE' })).toThrow()
  })
})
