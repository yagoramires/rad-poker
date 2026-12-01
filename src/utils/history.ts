import type { Estimate } from '../types/poker'

const pad = (n: number) => String(n).padStart(2, '0')

export function groupByDay(items: Estimate[]): { day: string; items: Estimate[] }[] {
  const groups: { day: string; items: Estimate[] }[] = []
  for (const e of items) {
    const d = new Date(e.revealedAt)
    const day = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
    const last = groups[groups.length - 1]
    if (last?.day === day) last.items.push(e)
    else groups.push({ day, items: [e] })
  }
  return groups
}

export function voteCount(e: Estimate): number {
  return (e.votes ?? []).filter(v => v.vote !== null).length
}

export function votesLine(e: Estimate): string {
  return (e.votes ?? []).map(v => `${v.name} ${v.vote ?? '—'}`).join(' · ')
}

export function resultSummary(e: Estimate): string {
  return `${e.mostVoted ?? '—'} (${voteCount(e)} ${voteCount(e) === 1 ? 'voto' : 'votos'})${e.rounds > 1 ? ` · ${e.rounds} rodadas` : ''}`
}
