import type { Player, PokerCard } from '../types/poker'

// Server is the source of truth: it hides votes until reveal, so hasVoted tells whether it still has mine.
export function reconcileMyVote(prev: PokerCard | null, me: Player | undefined, votesRevealed: boolean, pending: PokerCard | null = null, stored: PokerCard | null = null): PokerCard | null {
  if (!me) return null
  if (votesRevealed) return me.vote ?? null
  // pending = vote I sent that the server may not have processed yet (stale ROOM_STATE)
  // stored = my vote kept in sessionStorage: restores the card after a reload, when prev and pending are empty
  return me.hasVoted ? (prev ?? pending ?? stored) : pending
}

// Errors with a code are server rejections (shown as notices); without a code they are connection problems.
export function isConnectionError(code: string | undefined): boolean {
  return code === undefined
}

// A vote sent before a reconnect that the rejoin state does not show: it never reached the server.
export function isVoteLost(wasUnconfirmed: boolean, me: Player | undefined, votesRevealed: boolean): boolean {
  return wasUnconfirmed && !!me && !me.hasVoted && !votesRevealed
}
