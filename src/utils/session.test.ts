import { describe, it, expect } from 'vitest'
import { reconcileMyVote, isConnectionError, isVoteLost } from './session'
import type { Player } from '../types/poker'

const p = (o: Partial<Player>): Player => ({ id: 'me', name: 'Eu', ...o })

describe('session utils', () => {
  it('clears a stale vote after the server restarted', () => expect(reconcileMyVote(5, p({ hasVoted: false }), false)).toBe(null))
  it('keeps my vote while the server still has it', () => expect(reconcileMyVote(5, p({ hasVoted: true }), false)).toBe(5))
  it('takes the revealed vote from the server', () => expect(reconcileMyVote(null, p({ vote: 8 }), true)).toBe(8))
  it('keeps a text vote when revealed', () => expect(reconcileMyVote('?', p({ vote: '?' }), true)).toBe('?'))
  it('clears the vote when I am not in the room', () => expect(reconcileMyVote(5, undefined, false)).toBe(null))
  it('keeps a pending vote on a stale ROOM_STATE', () => expect(reconcileMyVote(5, p({ hasVoted: false }), false, 5)).toBe(5))
  it('restores a pending vote once the server confirms it', () => expect(reconcileMyVote(null, p({ hasVoted: true }), false, 5)).toBe(5))
  it('falls back to the stored vote after a reload', () => {
    expect(reconcileMyVote(null, p({ hasVoted: true }), false, null, 8)).toBe(8)
    expect(reconcileMyVote(5, p({ hasVoted: true }), false, null, 8)).toBe(5)
    expect(reconcileMyVote(null, p({ hasVoted: false }), false, null, 8)).toBe(null)
  })
  it('treats errors without a code as connection errors', () => {
    expect(isConnectionError(undefined)).toBe(true)
    expect(isConnectionError('invalid_vote')).toBe(false)
  })
  it('flags an unconfirmed vote the rejoin state does not show', () => expect(isVoteLost(true, p({ hasVoted: false }), false)).toBe(true))
  it('does not flag when confirmed, revealed, not pending or absent', () => {
    expect(isVoteLost(true, p({ hasVoted: true }), false)).toBe(false)
    expect(isVoteLost(true, p({ hasVoted: false }), true)).toBe(false)
    expect(isVoteLost(false, p({ hasVoted: false }), false)).toBe(false)
    expect(isVoteLost(true, undefined, false)).toBe(false)
  })
})
