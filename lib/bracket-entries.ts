// Shared by the server draw, the prize wheel and the admin tab, so all three
// always count entries the same way: one per round entered, one each for the
// free Substack and the Telegram group, and one per secret word up to a limit.

export type Bonus = "substack" | "telegram";
export const MAX_WORDS = 4;

export function entriesFor(e: { rounds: number[]; bonus?: Bonus[]; words?: string[] }): number {
  return e.rounds.length ? e.rounds.length + (e.bonus?.length ?? 0) + Math.min(e.words?.length ?? 0, MAX_WORDS) : 0;
}
