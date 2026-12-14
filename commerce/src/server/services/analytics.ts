import { TOP_SELLER_LIMIT, buildAnalyticsOverview, type AnalyticsOverview } from '@/lib/analytics-rules';

import type { CommerceRepository } from '../repository';

/**
 * D-198 A9 — the overview dashboard's read.
 *
 * The arithmetic is pure (`@/lib/analytics-rules`); this function only decides
 * which reads it needs. Deliberately NOT paginated: revenue and the per-status
 * counts are aggregates over every order, so a page of them would be a number
 * that looks like a total and is not. The top-movers query is bounded by SQL
 * `LIMIT`, and the low-stock list is bounded after the threshold is applied.
 */
export async function getAnalyticsOverview(
  repo: CommerceRepository,
): Promise<AnalyticsOverview> {
  const [orders, inventory, topSellers] = await Promise.all([
    repo.listOrders(),
    repo.listInventory(),
    repo.listTopSellingProducts(TOP_SELLER_LIMIT),
  ]);
  return buildAnalyticsOverview({ orders, inventory, topSellers });
}
