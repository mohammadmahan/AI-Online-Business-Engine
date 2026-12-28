import type {
  AdminSellerPayoutRequestRow,
  CommerceRepository,
  ProductApprovalQueueItem,
} from '../repository';
import { listPendingAdminSellerPayoutRequests } from './seller-payout-requests';
import { listPendingApprovals } from './seller-products';

/**
 * B-02 — the owner's combined pending-request queue for `/admin/approvals`.
 *
 * Every pending request type is read here so the page can show honest counts:
 *  - product approvals: every PENDING `product_approvals` row (store-owned
 *    products included, with `seller: null`);
 *  - payout requests: REQUESTED rows only, carrying the masked IBAN (the full
 *    IBAN never enters this list payload).
 *
 * The two reads fail independently: one failed source never hides the other,
 * and `counts` always reflects the rows actually returned.
 */
export interface AdminApprovalQueue {
  productApprovals: ProductApprovalQueueItem[];
  payoutRequests: AdminSellerPayoutRequestRow[];
  counts: { products: number; payouts: number; total: number };
  productsFailed: boolean;
  payoutsFailed: boolean;
}

export async function loadAdminApprovalQueue(
  repository: CommerceRepository,
): Promise<AdminApprovalQueue> {
  let productApprovals: ProductApprovalQueueItem[] = [];
  let productsFailed = false;
  try {
    productApprovals = await listPendingApprovals(repository);
  } catch {
    productsFailed = true;
  }

  const payoutRead = await listPendingAdminSellerPayoutRequests(repository);
  const payoutsFailed = !payoutRead.ok;
  const payoutRequests = payoutRead.ok ? payoutRead.rows : [];

  return {
    productApprovals,
    payoutRequests,
    counts: {
      products: productApprovals.length,
      payouts: payoutRequests.length,
      total: productApprovals.length + payoutRequests.length,
    },
    productsFailed,
    payoutsFailed,
  };
}
