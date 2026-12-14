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
} from './enums';
export { categories, products, productVariants, productImages } from './catalog';
export { customers, orders, orderItems, orderStatusHistory } from './ordering';
export { notificationOutbox } from './notifications';
export { socialPostOutbox } from './social';
export { socialPublishJobs } from './social-publish-jobs';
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
