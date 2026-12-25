// Shared by the server draw, the prize wheel and the admin tab, so all three
// always count entries the same way: one per round entered, plus one each for
// the free Substack and the Telegram group.

export type Bonus = "substack" | "telegram";

export function entriesFor(e: { rounds: number[]; bonus?: Bonus[] }): number {
  return e.rounds.length ? e.rounds.length + (e.bonus?.length ?? 0) : 0;
}
