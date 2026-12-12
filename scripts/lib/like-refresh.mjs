import { latestLikeFailures } from './like-archive.mjs';
import { byCumulativeLikes, likesObservedDate } from '../../src/lib/animation-ranking.mjs';

// Compare calendar days in the same time zone as the published observations.
const day = timestamp => Date.parse(likesObservedDate.format(new Date(timestamp))) / 86_400_000;

export function planLikeRefresh(records, archives, { now = Date.now(), limit = 100 } = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('Expected a positive batch size');
  const failures = latestLikeFailures(archives);
  const today = day(now);
  const ranked = records.filter(r => r.category === 'animation' && r.bvid && r.likes).sort(byCumulativeLikes);
  const due = [];
  let unresolved = 0;
  for (const [index, record] of ranked.entries()) {
    const { bvid, publicationDate, likes } = record;
    const rank = index + 1;
    const failedAt = Date.parse(failures.get(bvid)?.observedAt);
    const retry = failedAt > Date.parse(likes.observedAt);
    if (retry) unresolved++;
    const recent = publicationDate && today - day(publicationDate) < 14;
    const intervalDays = rank <= 20 ? 1 : retry ? 7 : rank <= 100 || recent ? 3 : 30;
    const lastCheck = retry ? failedAt : likes.observedAt;
    const overdueDays = today - day(lastCheck) - intervalDays;
    if (overdueDays < 0) continue;
    due.push({ bvid, rank, intervalDays, overdueDays, retry, lastSuccess: likes.observedAt,
      ...(retry && { lastFailure: new Date(failedAt).toISOString() }) });
  }
  // Always check the leaders and their closest challengers first. Older batches
  // then advance by due date, so low-ranked videos need not wait for a full scan.
  due.sort((a, b) => Number(b.rank <= 20) - Number(a.rank <= 20)
    || b.overdueDays - a.overdueDays || a.rank - b.rank);
  return { asOf: likesObservedDate.format(new Date(now)), ranked: ranked.length, unresolved,
    dueCount: due.length, selected: due.slice(0, limit) };
}
