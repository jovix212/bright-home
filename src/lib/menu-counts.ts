// Menu "to settle" counts, cached for 30 seconds per user so moving between
// pages does not re-run the month's billing preview each time. Actions that
// clear an item (such as reading new remarks) forget the user's entry.
export type MenuCounts = { students: number; teachers: number };
const cache = new Map<string, { at: number; value: MenuCounts }>();

export function cachedMenuCounts(userId: string) {
  const hit = cache.get(userId);
  return hit && Date.now() - hit.at < 30_000 ? hit.value : null;
}
export function rememberMenuCounts(userId: string, value: MenuCounts) { cache.set(userId, { at: Date.now(), value }); }
export function forgetMenuCounts(userId: string) { cache.delete(userId); }
