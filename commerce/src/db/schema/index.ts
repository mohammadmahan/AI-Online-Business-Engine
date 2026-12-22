/**
 * D-172 — schema entry point consumed by `drizzle.config.ts` and by the
 * application layer. Re-exports every table, enum, relation and inferred model
 * type so a consumer imports from one place.
 */
export { commerce } from './schema';
export {
  productStatus,
  orderStatus,
  orderPaymentMethod,
  discountType,
  orderStatusSource,
  notificationChannel,
  notificationStatus,
  socialChannel,
  socialPostStatus,
  socialPublishJobStatus,
  operationalAlertKind,
  operationalAlertSeverity,
  operationalAlertStatus,
  stockMovementKind,
  stockMovementSource,
} from './enums';
export type {
  ProductStatus,
  OrderStatus,
  OrderPaymentMethod,
  DiscountType,
  OrderStatusSource,
  NotificationChannel,
  NotificationStatus,
  SocialChannel,
  SocialPostStatus,
  SocialPublishJobStatus,
  OperationalAlertKind,
  OperationalAlertSeverity,
  OperationalAlertStatus,
  StockMovementKind,
  StockMovementSource,
} from './enums';
export { categories, products, productVariants, productImages } from './catalog';
export { customers, orders, orderItems, orderStatusHistory } from './ordering';
export { notificationOutbox } from './notifications';
export { socialPostOutbox } from './social';
export { socialPublishJobs } from './social-publish-jobs';
export { socialDrafts } from './social-drafts';
export { operationalAlerts } from './operational-alerts';
export { stockMovements } from './stock-movements';
export { coupons } from './promotions';
export {
  categoriesRelations,
  productsRelations,
  productVariantsRelations,
  productImagesRelations,
  customersRelations,
  ordersRelations,
  orderItemsRelations,
  orderStatusHistoryRelations,
} from './relations';
