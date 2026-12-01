import { describe, expect, it } from 'vitest'
import { groupByDay, voteCount } from './history'
import type { Estimate, PokerCard } from '../types/poker'

const at = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m - 1, d, h, min).toISOString()

const est = (taskId: string, revealedAt: string, votes: (PokerCard | null)[] = []): Estimate => ({
  roomId: 'r', taskId, title: taskId, subtasks: [], mostVoted: null, rounds: 1, revealedAt,
  votes: votes.map((vote, i) => ({ uid: `u${i}`, name: `n${i}`, role: 'other', vote })),
  revealedBy: { uid: 'u0', name: 'n0' },
})

describe('groupByDay', () => {
  it('groups by the local day', () => {
    const items = [est('c', at(2026, 11, 29, 0, 30)), est('b', at(2026, 11, 28, 23, 30)), est('a', at(2026, 11, 28, 9, 0))]
    expect(groupByDay(items).map(g => [g.day, g.items.map(i => i.taskId)]))
      .toEqual([['29/11/2026', ['c']], ['28/11/2026', ['b', 'a']]])
  })
  it('returns no groups for an empty list', () => expect(groupByDay([])).toEqual([]))
  it('zero-pads day and month', () => {
    expect(groupByDay([est('a', at(2026, 1, 5, 9, 0))])[0].day).toBe('05/01/2026')
  })
})

describe('voteCount', () => {
  it('counts only cast votes', () => expect(voteCount(est('a', at(2026, 11, 28, 9, 0), [5, '?', null]))).toBe(2))
})
