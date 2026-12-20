import type { Page, PageRequest } from '@/lib/pagination';
import { buildPage } from '@/lib/pagination';
import type { JobLogFilter } from '@/lib/social-job-log';

import type { CommerceRepository, SocialJobLogRow } from '../repository';

/**
 * D-198 Milestone 3 — one page of the shop-wide job log.
 *
 * The rows and the total are read together, so the pager's "1 to 25 of 43"
 * describes the same filtered set the table shows. Nothing here writes: the
 * retry/dismiss controls stay on the product page that owns the job.
 */
export async function listSocialJobLogPage(
  repo: CommerceRepository,
  request: PageRequest,
  filter: JobLogFilter,
): Promise<Page<SocialJobLogRow>> {
  const [rows, total] = await Promise.all([
    repo.listSocialJobLog({
      limit: request.pageSize,
      offset: request.offset,
      status: filter.status,
      channel: filter.channel,
    }),
    repo.countSocialJobLog({ status: filter.status, channel: filter.channel }),
  ]);
  return buildPage(rows, total, request);
}
