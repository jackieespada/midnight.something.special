// "$5" or "$5.50" for showing request amounts on screen.
export function formatTip(cents?: number): string {
  if (!cents || cents <= 0) return "";
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}
