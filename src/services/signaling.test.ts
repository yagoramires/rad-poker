import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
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
  static autoAuth = true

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
    if (JSON.parse(data).type === 'AUTH' && FakeWebSocket.autoAuth) {
      void Promise.resolve().then(() =>
        this.serverSend({ type: 'AUTH_OK', payload: { uid: 'u-ana', name: 'Ana', org: 'rad' } }),
      )
    }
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
let getToken: Mock<() => Promise<string>>

// Opens a socket and lets the fake server answer AUTH_OK.
async function openAuthed(ws: FakeWebSocket) {
  ws.open()
  await vi.advanceTimersByTimeAsync(0)
}

beforeEach(() => {
  FakeWebSocket.instances = []
  FakeWebSocket.autoAuth = true
  vi.useFakeTimers()
  vi.stubGlobal('WebSocket', FakeWebSocket)
  getToken = vi.fn(() => Promise.resolve('t1'))
  client = new SignalingClient('ws://test', getToken)
})

afterEach(() => {
  client.disconnect()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function connectOpen() {
  const p = client.connect('peer-1')
  await vi.advanceTimersByTimeAsync(0)
  await openAuthed(sockets()[0])
  await p
}

describe('SignalingClient', () => {
  it('emits open on the first connection and on every reconnection', async () => {
    const onOpen = vi.fn()
    client.on('open', onOpen)
    await connectOpen()
    sockets()[0].serverClose(1006)
    await vi.advanceTimersByTimeAsync(1000)
    await openAuthed(sockets()[1])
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
    await openAuthed(sockets()[2])
    sockets()[2].serverClose(1006)
    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets()).toHaveLength(4)
  })

  it('sends AUTH first and emits open only after AUTH_OK', async () => {
    FakeWebSocket.autoAuth = false
    const onOpen = vi.fn()
    client.on('open', onOpen)
    void client.connect('peer-1')
    await vi.advanceTimersByTimeAsync(0)
    sockets()[0].open()
    await vi.advanceTimersByTimeAsync(0)
    expect(JSON.parse(sockets()[0].sent[0])).toEqual({ type: 'AUTH', payload: { token: 't1' } })
    expect(onOpen).not.toHaveBeenCalled()
    sockets()[0].serverSend({ type: 'AUTH_OK', payload: { uid: 'u-ana', name: 'Ana', org: 'rad' } })
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onOpen.mock.calls[0][0].payload.uid).toBe('u-ana')
  })

  it('asks for a fresh token on every connection', async () => {
    await connectOpen()
    sockets()[0].serverClose(1006)
    await vi.advanceTimersByTimeAsync(1000)
    await openAuthed(sockets()[1])
    expect(getToken).toHaveBeenCalledTimes(2)
  })

  it('retries when getToken rejects', async () => {
    getToken.mockRejectedValueOnce(new Error('no token'))
    void client.connect('peer-1')
    await vi.advanceTimersByTimeAsync(0)
    sockets()[0].open()
    await vi.advanceTimersByTimeAsync(0)
    expect(sockets()[0].readyState).toBe(FakeWebSocket.CLOSED)
    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets()).toHaveLength(2)
  })

  it.each(['unauthorized', 'replaced'])('stops for good on %s', async (code) => {
    const onEvent = vi.fn()
    client.on(code, onEvent)
    FakeWebSocket.autoAuth = false
    void client.connect('peer-1')
    await vi.advanceTimersByTimeAsync(0)
    sockets()[0].open()
    await vi.advanceTimersByTimeAsync(0)
    sockets()[0].serverSend({ type: 'ERROR', payload: { code } })
    expect(onEvent).toHaveBeenCalledTimes(1)
    sockets()[0].serverClose(1008)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(sockets()).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('connects again after replaced ("Usar aqui")', async () => {
    const onOpen = vi.fn()
    client.on('open', onOpen)
    FakeWebSocket.autoAuth = false
    void client.connect('peer-1')
    await vi.advanceTimersByTimeAsync(0)
    sockets()[0].open()
    await vi.advanceTimersByTimeAsync(0)
    sockets()[0].serverSend({ type: 'ERROR', payload: { code: 'replaced' } })
    sockets()[0].serverClose(1008)
    expect(sockets()).toHaveLength(1)

    FakeWebSocket.autoAuth = true
    void client.connect()
    await vi.advanceTimersByTimeAsync(0)
    expect(sockets()).toHaveLength(2)
    sockets()[1].open()
    await vi.advanceTimersByTimeAsync(0)
    expect(JSON.parse(sockets()[1].sent[0]).type).toBe('AUTH')
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('does not start the heartbeat before AUTH_OK', async () => {
    FakeWebSocket.autoAuth = false
    void client.connect('peer-1')
    await vi.advanceTimersByTimeAsync(0)
    sockets()[0].open()
    await vi.advanceTimersByTimeAsync(PING_INTERVAL_MS)
    expect(sockets()[0].sent.map((s) => JSON.parse(s).type)).not.toContain('PING')
  })

  it('fetches a new connection id after ERROR forbidden before AUTH_OK', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: async () => 'peer-new' }))
    FakeWebSocket.autoAuth = false
    void client.connect('peer-1')
    await vi.advanceTimersByTimeAsync(0)
    sockets()[0].open()
    await vi.advanceTimersByTimeAsync(0)
    sockets()[0].serverSend({ type: 'ERROR', payload: { code: 'forbidden' } })
    sockets()[0].serverClose(1008)
    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets()).toHaveLength(2)
    expect(sockets()[1].url).toContain('id=peer-new')
  })

  it('ignores late frames from a dropped socket', async () => {
    await connectOpen()
    sockets()[0].serverClose(1006)
    await vi.advanceTimersByTimeAsync(1000)
    FakeWebSocket.autoAuth = false
    sockets()[1].open()
    await vi.advanceTimersByTimeAsync(0)
    const onOpen = vi.fn()
    client.on('open', onOpen)
    sockets()[0].serverSend({ type: 'AUTH_OK', payload: {} })
    expect(onOpen).not.toHaveBeenCalled()
    sockets()[0].serverSend({ type: 'ERROR', payload: { code: 'unauthorized' } })
    sockets()[1].serverClose(1006)
    await vi.advanceTimersByTimeAsync(2000)
    expect(sockets()).toHaveLength(3)
  })

  it('retryNow does not PING before AUTH_OK', async () => {
    FakeWebSocket.autoAuth = false
    void client.connect('peer-1')
    await vi.advanceTimersByTimeAsync(0)
    sockets()[0].open()
    await vi.advanceTimersByTimeAsync(0)
    client.retryNow()
    expect(sockets()[0].sent.map((s) => JSON.parse(s).type)).toEqual(['AUTH'])
  })

  it('retryNow stays inert after unauthorized', async () => {
    await connectOpen()
    sockets()[0].serverSend({ type: 'ERROR', payload: { code: 'unauthorized' } })
    client.retryNow()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(sockets()).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('treats a synchronous getToken throw as a connection failure', async () => {
    getToken.mockImplementationOnce(() => {
      throw new Error('boom')
    })
    void client.connect('peer-1')
    await vi.advanceTimersByTimeAsync(0)
    sockets()[0].open()
    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets()).toHaveLength(2)
  })

  it('resetPeerId makes the next connection fetch a new id', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: async () => 'peer-new' }))
    await connectOpen()
    client.resetPeerId()
    sockets()[0].serverClose(1006)
    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets()[1].url).toContain('id=peer-new')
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
