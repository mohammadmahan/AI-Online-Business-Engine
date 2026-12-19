'use client';

import {
  ArrowLeft,
  Banknote,
  CreditCard,
  Lock,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { CheckoutTotals, OrderPlaced, PlaceOrderResult } from '@/contracts/storefront';
import {
  checkoutIdempotencyKey,
  clearCheckoutIdempotencyKey,
  type CheckoutIntent,
  type CheckoutKeyStorage,
} from '@/lib/checkout-idempotency';
import {
  checkoutCustomerErrors,
  type CheckoutFieldErrors,
  submitCheckout,
} from '@/lib/checkout-submit';
import { computeCheckoutTotals } from '@/lib/checkout-rules';
import { fieldA11y } from '@/lib/field-a11y';
import { formatCountFa, formatToman } from '@/lib/format';
import { IRAN_PROVINCES, citiesOf, composeShippingAddress } from '@/lib/iran-address';
import {
  DEFAULT_SHIPPING_METHOD_ID,
  NO_ELIGIBLE_CARRIER_MESSAGE,
  eligibleShippingOptions,
  estimateParcel,
  type ShippingConfig,
} from '@/lib/shipping';
import {
  CHECKOUT_TOTAL_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@/lib/storefront-display';
import { cn } from '@/lib/utils';
import { checkCartAvailabilityAction, placeOrderAction } from '@/server/actions/storefront';

import { useCart } from './cart-provider';
import { CheckoutFormSkeleton } from './checkout-skeleton';
import { SectionEyebrow, sfButton, sfField } from './storefront-primitives';

/**
 * `sessionStorage` when the browser allows it; otherwise an in-page fallback so
 * a blocked storage costs reusable keys, never the ability to checkout.
 */
const fallbackKeyStorage = new Map<string, string>();
const noopKeyStorage: CheckoutKeyStorage = {
  getItem: (key) => fallbackKeyStorage.get(key) ?? null,
  setItem: (key, value) => {
    fallbackKeyStorage.set(key, value);
  },
  removeItem: (key) => {
    fallbackKeyStorage.delete(key);
  },
};

function checkoutKeyStorage(): CheckoutKeyStorage {
  try {
    return window.sessionStorage;
  } catch {
    return noopKeyStorage;
  }
}

/**
 * D-172 §3.4 — one-step checkout.
 *
 * The order of operations is the point:
 *
 *  1. the CUSTOMER BLOCK is validated with the very same rules the server will
 *     apply (`@/lib/validation`), so a typo is caught before a round trip;
 *  2. the cart is PRE-FLIGHTED (`checkCartAvailabilityAction`) — an optimistic,
 *     non-authoritative read that warns about a sold-out line BEFORE an order is
 *     created, and shows the server's price when it differs from the stored one;
 *  3. the order is placed by `placeOrderAction`, which re-resolves prices, stock,
 *     the coupon and the totals inside the database transaction.
 *
 * Nothing here computes an authoritative number. The subtotal shown while typing
 * is the cart's display sum, the shipping amount comes from the same method table
 * the server uses, and the discount is NOT predicted client-side: a coupon's
 * eligibility depends on the SSOT, so the breakdown says the discount is applied
 * on the server rather than inventing one.
 *
 * The success state reports the gateway's own answer. Until a provider is chosen
 * the answer is `UNAVAILABLE` and the customer is told nothing was charged — the
 * order exists as `PENDING` for the boutique to handle (AC-8: never a faked
 * status).
 *
 * D-177 Phase 2D changes only the presentation: the checkout shell and its
 * inline order result use the storefront `--sf-*` layer. Submission order,
 * validation, idempotency, shipping, totals, payment status and focus behavior
 * are unchanged.
 *
 * Phone-number OTP (roadmap §3.4) is deliberately absent: the SMS provider is
 * now selected (decision row 74, Kavenegar) and its channel adapter exists in
 * `local/canonical/sms_adapter.py`, but no OTP issue/verify endpoint is built
 * yet, and a fake code entry would be worse than none. The number is validated
 * here and stored as the customer identity.
 */

/**
 * The form owns ONLY state and markup. The rules it applies (validation, the
 * pre-flight refusal, the price-change notice, and what a failed submission
 * means) live in `@/lib/checkout-submit`, where they are exercised without a
 * browser — the same split the PDP's selection rules use.
 */
export function CheckoutForm({ shippingConfig }: { shippingConfig: ShippingConfig }) {
  const { lines, subtotal, hydrated, clear } = useCart();

  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  /**
   * D-198 C1 — province and city are SEPARATE from the street line. The
   * selectors make the address unambiguous, and the server composes the stored
   * line from them (`province، city، street`).
   */
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponNotice, setCouponNotice] = useState<string | null>(null);
  const [shippingMethodId, setShippingMethodId] = useState(DEFAULT_SHIPPING_METHOD_ID);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<CheckoutFieldErrors>({});
  const [notes, setNotes] = useState<string[]>([]);
  const [result, setResult] = useState<PlaceOrderResult | null>(null);
  /**
   * A submission whose outcome is UNKNOWN (the call threw). Kept apart from
   * `result` on purpose: `result` is the server's own verdict, and a transport
   * failure has no verdict to report.
   */
  const [submitError, setSubmitError] = useState<string | null>(null);
  /**
   * The in-flight lock. `busy` re-renders the button as disabled, but React
   * commits that after the handler returns, so two submissions in the same tick
   * (a double click, or Enter plus a click) would otherwise both reach the
   * server — and the write path has no idempotency key, so that is two orders.
   */
  const inFlight = useRef(false);
  /**
   * The first invalid field is focused after a client-side validation failure,
   * so a keyboard or screen-reader user is taken to the error instead of being
   * left on a submit button with three alerts elsewhere on the page. The refs
   * are declared unconditionally, before the hydration early-return.
   */
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const provinceRef = useRef<HTMLSelectElement>(null);
  const cityRef = useRef<HTMLSelectElement>(null);
  const addressRef = useRef<HTMLTextAreaElement>(null);
  const postalRef = useRef<HTMLInputElement>(null);

  function focusFirstInvalid(next: CheckoutFieldErrors) {
    const order = ['fullName', 'phoneNumber', 'province', 'city', 'address', 'postalCode'] as const;
    const field = order.find((name) => next[name] !== undefined);
    if (field === undefined) {
      return;
    }
    // Wait for React to commit `aria-invalid`/`aria-describedby` before moving
    // focus, so the announcement includes the error that caused the move.
    requestAnimationFrame(() => {
      if (field === 'fullName') nameRef.current?.focus();
      else if (field === 'phoneNumber') phoneRef.current?.focus();
      else if (field === 'province') provinceRef.current?.focus();
      else if (field === 'city') cityRef.current?.focus();
      else if (field === 'address') addressRef.current?.focus();
      else postalRef.current?.focus();
    });
  }

  /** The cities of the chosen province, and nothing when none is chosen. */
  const cityOptions = citiesOf(province);

  const totalQuantity = lines.reduce((total, line) => total + line.quantity, 0);
  const parcel = estimateParcel(shippingConfig.parcelPolicy, totalQuantity);
  // Coverage must read the SAME address the server will store: province، city،
  // street. Using the street field alone hid city-scoped carriers (the local
  // courier) from a customer who had already chosen the city.
  const composedAddress = composeShippingAddress({ province, city, address });
  const eligible = parcel
    ? eligibleShippingOptions(shippingConfig, { address: composedAddress, parcel })
    : [];
  const selected = eligible.find((option) => option.carrierId === shippingMethodId) ?? eligible[0];
  const selectedCarrierId = selected?.carrierId ?? '';

  // Address/cart changes can invalidate the previous choice. Deriving the
  // effective selection (instead of syncing it in an effect) keeps the first
  // eligible option authoritative without a cascading render.
  const shipping = selected?.amount ?? 0;
  const preview: CheckoutTotals = computeCheckoutTotals({ subtotal, discount: 0, shipping });

  if (!hydrated) {
    return <CheckoutFormSkeleton />;
  }

  if (lines.length === 0 && !(result?.ok ?? false)) {
    return (
      <section
        aria-labelledby="checkout-empty-title"
        className="mx-auto mt-8 flex max-w-xl flex-col items-center gap-3 rounded-sf-lg border border-sf-edge bg-sf-surface px-6 py-12 text-center shadow-sf-soft sm:px-10"
      >
        <span
          aria-hidden="true"
          className="flex size-14 items-center justify-center rounded-sf-pill bg-sf-surface-muted text-sf-ink-muted"
        >
          <ShoppingBag size={22} strokeWidth={1.5} />
        </span>
        <SectionEyebrow>سبد خرید</SectionEyebrow>
        <h2
          id="checkout-empty-title"
          className="font-display text-sf-title font-semibold leading-[1.35] text-sf-ink"
        >
          سبد خرید خالی است
        </h2>
        <p className="max-w-sm text-sf-body leading-relaxed text-sf-ink-muted">
          برای ثبت سفارش ابتدا یک محصول، رنگ و اندازه انتخاب کنید.
        </p>
        <Link className={cn(sfButton.primary, 'mt-3')} href="/catalog">
          رفتن به فهرست محصولات
        </Link>
      </section>
    );
  }

  /**
   * Inline coupon button: the code is verified only on the server at order
   * placement, so this never claims a discount. It says when the code will be
   * checked and leaves `couponCode` untouched for the existing submit payload.
   */
  function handleCouponApply() {
    const code = couponCode.trim();
    setCouponNotice(
      code === ''
        ? 'ابتدا کد تخفیف را وارد کنید.'
        : `کد تخفیف «${code}» هنگام ثبت نهایی روی سرور بررسی و اعمال می‌شود.`,
    );
  }

  async function submit() {
    // One submission at a time. The lock is taken BEFORE any await, so a second
    // invocation in the same tick cannot reach the write path — `busy` alone
    // only disables the button on the next render.
    if (inFlight.current) {
      return;
    }
    setErrors({});
    setNotes([]);
    setResult(null);
    setSubmitError(null);
    setCouponNotice(null);

    // Validate the customer fields BEFORE the shipping pre-check. With an empty
    // address there is no eligible carrier, and the old carrier-first guard
    // returned before validation, leaving focus on the submit button and an
    // unrelated carrier notice instead of the first field error.
    const validationErrors = checkoutCustomerErrors({
      fullName,
      phoneNumber,
      province,
      city,
      address,
      postalCode,
    });
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      focusFirstInvalid(validationErrors);
      return;
    }
    if (selectedCarrierId === '') {
      setSubmitError(NO_ELIGIBLE_CARRIER_MESSAGE);
      return;
    }
    inFlight.current = true;
    setBusy(true);

    const keyStorage = checkoutKeyStorage();
    const intent: CheckoutIntent = {
      lines: lines.map((line) => ({ variantId: line.variantId, quantity: line.quantity })),
      customer: { fullName, phoneNumber, province, city, address, postalCode },
      couponCode: couponCode.trim() === '' ? null : couponCode,
      shippingMethodId: selectedCarrierId,
    };

    try {
      const outcome = await submitCheckout(
        {
          customer: { fullName, phoneNumber, province, city, address, postalCode },
          couponCode,
          shippingMethodId: selectedCarrierId,
          cartLines: lines,
          idempotencyKey: checkoutIdempotencyKey(intent, keyStorage),
        },
        { checkAvailability: checkCartAvailabilityAction, placeOrder: placeOrderAction },
      );

      if (outcome.status === 'invalid') {
        setErrors(outcome.errors);
        focusFirstInvalid(outcome.errors);
        return;
      }
      if (outcome.status === 'error') {
        // No verdict was received: say so, and claim nothing about the order.
        setSubmitError(outcome.message);
        return;
      }

      setNotes(outcome.notes);
      setResult(outcome.result);

      if (outcome.status === 'placed') {
        // The order exists (fresh or replayed): this intent must never be
        // resubmitted. The cart is cleared through the ordinary success path.
        clearCheckoutIdempotencyKey(keyStorage);
        clear();
        // §6.1 — a redirect-based provider: the adapter issued an authority and
        // persisted it on the order, and the customer pays on ZarinPal's page.
        // The order is still `PENDING` until the browser comes back and the
        // callback verifies; nothing here can mark it paid.
        if (outcome.result.payment.redirectUrl) {
          window.location.assign(outcome.result.payment.redirectUrl);
        }
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  // Visible errors must also be announced: each pair is decided in one place so
  // the message id, `aria-invalid` and `aria-describedby` cannot drift apart.
  const nameA11y = fieldA11y(errors.fullName, 'checkout-name-error');
  const phoneA11y = fieldA11y(errors.phoneNumber, 'checkout-phone-error');
  const provinceA11y = fieldA11y(errors.province, 'checkout-province-error');
  const cityA11y = fieldA11y(errors.city, 'checkout-city-error');
  const addressA11y = fieldA11y(errors.address, 'checkout-address-error');
  const postalA11y = fieldA11y(errors.postalCode, 'checkout-postal-error');

  // The order result is the whole surface once the order exists. Keeping the
  // now-cleared form and its zero-total summary beside it would read as a second,
  // contradictory checkout rather than a completed sandbox result.
  if (result !== null && result.ok) {
    return (
      <div className="mt-10 mx-auto max-w-3xl">
        {notes.map((note) => (
          <CheckoutNotice key={note} title="قیمت روی سرور به‌روز است">
            {note}
          </CheckoutNotice>
        ))}
        <CheckoutSuccess result={result} phoneNumber={phoneNumber} />
      </div>
    );
  }

  return (
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-10">
      <section
        aria-labelledby="checkout-customer-title"
        className="min-w-0 rounded-sf-lg border border-sf-edge bg-sf-surface p-5 shadow-sf-soft sm:p-8"
      >
        <header className="border-b border-sf-edge pb-5">
          <SectionEyebrow>مرحلهٔ ۲ از ۳ · اطلاعات ارسال</SectionEyebrow>
          <h2
            id="checkout-customer-title"
            className="mt-2 font-display text-2xl font-bold leading-[1.35] text-sf-ink"
          >
            اطلاعات ارسال
          </h2>
          <p className="mt-2 max-w-2xl text-sf-caption leading-relaxed text-sf-ink-muted">
            نام گیرنده، شمارهٔ موبایل و نشانی دقیق پستی. این اطلاعات فقط برای همین سفارش استفاده می‌شود.
          </p>
        </header>

        <form
          id="checkout-form"
          aria-label="فرم تسویهٔ خرید"
          className="mt-6 flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <CheckoutField
              label="نام و نام خانوادگی"
              htmlFor="checkout-name"
              required
              error={errors.fullName}
              errorId={nameA11y.errorId}
            >
              <input
                ref={nameRef}
                id="checkout-name"
                name="fullName"
                className={sfField}
                value={fullName}
                autoComplete="name"
                aria-required="true"
                {...nameA11y.inputProps}
                onChange={(event) => setFullName(event.target.value)}
              />
            </CheckoutField>

            <CheckoutField
              label="شمارهٔ موبایل"
              htmlFor="checkout-phone"
              required
              hint="۱۱ رقم و با ۰۹ شروع شود"
              error={errors.phoneNumber}
              errorId={phoneA11y.errorId}
            >
              <input
                ref={phoneRef}
                id="checkout-phone"
                name="phoneNumber"
                type="tel"
                className={sfField}
                inputMode="tel"
                dir="ltr"
                autoComplete="tel"
                aria-required="true"
                value={phoneNumber}
                {...phoneA11y.inputProps}
                onChange={(event) => setPhoneNumber(event.target.value)}
              />
            </CheckoutField>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <CheckoutField
              label="استان"
              htmlFor="checkout-province"
              required
              hint="از فهرست استان‌های ایران انتخاب کنید"
              error={errors.province}
              errorId={provinceA11y.errorId}
            >
              <select
                ref={provinceRef}
                id="checkout-province"
                name="province"
                className={sfField}
                value={province}
                autoComplete="address-level1"
                aria-required="true"
                {...provinceA11y.inputProps}
                onChange={(event) => {
                  setProvince(event.target.value);
                  // A city belongs to one province, so the old choice is cleared.
                  setCity('');
                }}
              >
                <option value="">استان را انتخاب کنید</option>
                {IRAN_PROVINCES.map((entry) => (
                  <option key={entry.name} value={entry.name}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </CheckoutField>

            <CheckoutField
              label="شهر"
              htmlFor="checkout-city"
              required
              hint={province === '' ? 'ابتدا استان را انتخاب کنید' : 'شهرهای استان انتخاب‌شده'}
              error={errors.city}
              errorId={cityA11y.errorId}
            >
              <select
                ref={cityRef}
                id="checkout-city"
                name="city"
                className={cn(
                  sfField,
                  'disabled:cursor-not-allowed disabled:bg-sf-muted/50 disabled:text-sf-ink-muted',
                )}
                value={city}
                disabled={cityOptions.length === 0}
                autoComplete="address-level2"
                aria-required="true"
                {...cityA11y.inputProps}
                onChange={(event) => setCity(event.target.value)}
              >
                <option value="">شهر را انتخاب کنید</option>
                {cityOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </CheckoutField>
          </div>

          <CheckoutField
            label="نشانی"
            htmlFor="checkout-address"
            required
            hint="خیابان، کوچه، پلاک و واحد (بدون نام استان و شهر)"
            error={errors.address}
            errorId={addressA11y.errorId}
          >
            <textarea
              ref={addressRef}
              id="checkout-address"
              name="address"
              className={cn(sfField, 'min-h-24 py-3')}
              rows={3}
              value={address}
              autoComplete="street-address"
              aria-required="true"
              {...addressA11y.inputProps}
              onChange={(event) => setAddress(event.target.value)}
            />
          </CheckoutField>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <CheckoutField
              label="کد پستی"
              htmlFor="checkout-postal"
              required
              hint="۱۰ رقم"
              error={errors.postalCode}
              errorId={postalA11y.errorId}
            >
              <input
                ref={postalRef}
                id="checkout-postal"
                name="postalCode"
                className={sfField}
                inputMode="numeric"
                dir="ltr"
                autoComplete="postal-code"
                aria-required="true"
                value={postalCode}
                {...postalA11y.inputProps}
                onChange={(event) => setPostalCode(event.target.value)}
              />
            </CheckoutField>

            <div className="flex min-w-0 flex-col gap-2">
              <CheckoutField
                label="کد تخفیف"
                htmlFor="checkout-coupon"
                hint="اختیاری — اعتبار کد هنگام ثبت نهایی روی سرور بررسی می‌شود"
              >
                <div className="flex items-stretch gap-2">
                  <input
                    id="checkout-coupon"
                    name="couponCode"
                    className={cn(sfField, 'sf-code min-w-0 flex-1')}
                    dir="ltr"
                    autoComplete="off"
                    placeholder="WELCOME15"
                    value={couponCode}
                    onChange={(event) => {
                      setCouponCode(event.target.value.toUpperCase());
                      setCouponNotice(null);
                    }}
                  />
                  <button
                    type="button"
                    className={cn(sfButton.quiet, 'shrink-0 px-4')}
                    onClick={handleCouponApply}
                  >
                    اعمال
                  </button>
                </div>
              </CheckoutField>
              {couponNotice !== null ? (
                <p role="status" className="text-sf-caption leading-relaxed text-sf-ink-muted">
                  {couponNotice}
                </p>
              ) : null}
            </div>
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="font-display text-sf-caption font-semibold text-sf-ink">روش ارسال</legend>
            {eligible.length === 0 ? (
              <p className="rounded-sf-lg border border-sf-edge bg-sf-surface p-4 text-sf-caption leading-relaxed text-sf-ink-muted">
                {NO_ELIGIBLE_CARRIER_MESSAGE}
              </p>
            ) : (
              eligible.map((option) => {
                const active = selectedCarrierId === option.carrierId;
                return (
                  <label
                    key={option.carrierId}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-sf-lg border p-3 text-sf-caption text-sf-ink transition-[border-color,background-color,box-shadow] duration-200 sm:p-4',
                      active
                        ? 'border-sf-ink bg-sf-surface shadow-sf-card ring-1 ring-sf-ink/15'
                        : 'border-sf-edge bg-sf-surface hover:border-sf-edge-strong hover:bg-sf-muted/40',
                    )}
                  >
                    <input
                      type="radio"
                      name="checkout-shipping"
                      className="sf-radio mt-0.5 shrink-0 cursor-pointer"
                      value={option.carrierId}
                      checked={active}
                      onChange={() => setShippingMethodId(option.carrierId)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <span className="font-display text-sm font-semibold text-sf-ink">
                          {option.carrierName}
                        </span>
                        <span className="sf-code shrink-0 text-sf-caption font-semibold text-sf-ink">
                          {option.amount === 0 ? 'هزینه با گیرنده' : formatToman(option.amount)}
                        </span>
                      </span>
                      <span className="mt-1 block leading-relaxed text-sf-ink-muted">
                        {option.deliveryEstimate.label}
                        {option.capabilities.pickupPoint ? ' · تحویل در نقطهٔ تحویل' : ''}
                      </span>
                    </span>
                  </label>
                );
              })
            )}
          </fieldset>

          {/* Payment follows the selected carrier on the server (local courier is
              cash on delivery; other carriers go through the gateway). Shown as
              a read-only active card so no client choice can drift from that rule. */}
          <fieldset className="flex flex-col gap-3">
            <legend className="font-display text-sf-caption font-semibold text-sf-ink">روش پرداخت</legend>
            {selected ? (
              <>
                <label className="flex cursor-default items-start gap-3 rounded-sf-lg border border-sf-ink bg-sf-surface p-4 text-sf-caption text-sf-ink shadow-sf-card ring-1 ring-sf-ink/15">
                  <input
                    type="radio"
                    name="checkout-payment"
                    className="sf-radio mt-0.5 shrink-0"
                    value={selected.cashOnDelivery ? 'CASH_ON_DELIVERY' : 'ONLINE'}
                    checked
                    readOnly
                    disabled
                    aria-describedby="checkout-payment-hint"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-display text-sm font-semibold text-sf-ink">
                      {selected.cashOnDelivery ? (
                        <Banknote aria-hidden="true" size={16} strokeWidth={1.5} />
                      ) : (
                        <CreditCard aria-hidden="true" size={16} strokeWidth={1.5} />
                      )}
                      {selected.cashOnDelivery ? 'پرداخت هنگام تحویل' : 'پرداخت آنلاین'}
                    </span>
                    <span
                      id="checkout-payment-hint"
                      className="mt-1 block leading-relaxed text-sf-ink-muted"
                    >
                      {selected.cashOnDelivery
                        ? 'مبلغ سفارش هنگام تحویل به مأمور ارسال پرداخت می‌شود؛ پرداخت آنلاین انجام نمی‌شود.'
                        : 'درگاه پرداخت آنلاین هنوز متصل نیست؛ سفارش با وضعیت «در انتظار پرداخت» ثبت می‌شود و هیچ مبلغی اکنون دریافت نمی‌شود.'}
                    </span>
                  </span>
                </label>
                <p className="text-sf-caption leading-relaxed text-sf-ink-muted">
                  روش پرداخت بر اساس روش ارسال انتخاب‌شده تعیین می‌شود.
                </p>
              </>
            ) : (
              <p className="rounded-sf-lg border border-sf-edge bg-sf-surface p-4 text-sf-caption leading-relaxed text-sf-ink-muted">
                روش پرداخت پس از انتخاب روش ارسال نمایش داده می‌شود.
              </p>
            )}
          </fieldset>
        </form>
      </section>

      <aside className="min-w-0 flex flex-col gap-6 lg:sticky lg:top-28">
        <section
          aria-labelledby="checkout-summary-title"
          className="min-w-0 rounded-sf-lg border border-sf-edge bg-sf-surface p-5 shadow-sf-card sm:p-6"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <SectionEyebrow>خلاصهٔ سفارش</SectionEyebrow>
              <h2
                id="checkout-summary-title"
                className="mt-2 font-display text-2xl font-bold leading-[1.35] text-sf-ink"
              >
                سبد خرید
              </h2>
            </div>
            <span className="mt-1 shrink-0 rounded-sf-pill border border-sf-edge bg-sf-canvas px-2.5 py-1 text-[0.6875rem] text-sf-ink-muted">
              تعداد: <span className="sf-code text-sf-ink">{formatCountFa(totalQuantity)}</span>
            </span>
          </header>

          <ul className="mt-4 flex flex-col border-t border-sf-edge" aria-label="اقلام سفارش">
            {lines.map((line) => (
              <li
                key={line.variantId}
                className="flex items-start gap-3 border-b border-sf-edge py-3"
              >
                {line.imageUrl ? (
                  <span className="block w-14 shrink-0 overflow-hidden rounded-sf bg-sf-muted sm:w-16">
                    {/* eslint-disable-next-line @next/next/no-img-element -- the media host is an open owner decision (D-172 G-5); same call as the cart row. */}
                    <img
                      src={line.imageUrl}
                      alt=""
                      width={160}
                      height={200}
                      loading="lazy"
                      decoding="async"
                      className="aspect-[4/5] w-full object-cover"
                    />
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex aspect-[4/5] w-14 shrink-0 items-center justify-center rounded-sf bg-sf-muted text-sf-ink-muted sm:w-16"
                  >
                    <ShoppingBag size={16} strokeWidth={1.5} />
                  </span>
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="break-words font-display text-sm font-semibold leading-snug text-sf-ink">
                    {line.productTitle}
                  </p>
                  <p className="text-[0.75rem] leading-relaxed text-sf-ink-muted">
                    {line.colorName} · اندازه <span className="sf-code">{line.size}</span> · تعداد{' '}
                    <span className="sf-code">{formatCountFa(line.quantity)}</span>
                  </p>
                  <p className="sf-code text-sf-caption font-semibold text-sf-ink">
                    {formatToman(line.unitPrice * line.quantity)}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <dl className="mt-4 flex flex-col gap-2.5 text-sf-caption">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-sf-ink-muted">{CHECKOUT_TOTAL_LABELS.subtotal}</dt>
              <dd className="text-sf-ink">{formatToman(preview.subtotal)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-sf-ink-muted">{CHECKOUT_TOTAL_LABELS.shipping}</dt>
              <dd className="text-sf-ink">{formatToman(preview.shipping)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-sf-ink-muted">{CHECKOUT_TOTAL_LABELS.discount}</dt>
              <dd className="text-sf-ink-muted">
                {couponCode.trim() === '' ? '—' : 'پس از بررسی سرور'}
              </dd>
            </div>
            <div className="mt-1 flex items-center justify-between gap-4 border-t border-sf-edge pt-3">
              <dt className="font-display text-sm font-semibold text-sf-ink">
                {CHECKOUT_TOTAL_LABELS.total}
              </dt>
              <dd className="font-display text-lg font-bold text-sf-ink">
                {formatToman(preview.total)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-[0.75rem] leading-relaxed text-sf-ink-muted">
            هزینهٔ ارسال بر اساس روش انتخاب‌شده و کد تخفیف پس از بررسی روی سرور محاسبه می‌شود.
          </p>

          <button
            type="submit"
            form="checkout-form"
            className={cn(sfButton.primary, 'mt-5 w-full disabled:opacity-60')}
            disabled={busy || eligible.length === 0}
            aria-busy={busy}
            aria-label="ثبت سفارش"
          >
            {busy ? (
              'در حال ثبت سفارش…'
            ) : (
              <>
                ثبت نهایی و پرداخت
                <ArrowLeft aria-hidden="true" size={16} />
              </>
            )}
          </button>

          <ul className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[0.75rem] text-sf-ink-muted">
            <li className="inline-flex items-center gap-1.5">
              <ShieldCheck aria-hidden="true" size={15} strokeWidth={1.5} className="text-sf-accent" />
              پرداخت امن
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Lock aria-hidden="true" size={14} strokeWidth={1.5} className="text-sf-accent" />
              اطلاعات شما محفوظ است
            </li>
            <li className="inline-flex items-center gap-1.5">
              <RotateCcw aria-hidden="true" size={14} strokeWidth={1.5} className="text-sf-accent" />
              بازگشت ۷ روزه
            </li>
          </ul>
        </section>

        {notes.map((note) => (
          <CheckoutNotice key={note} title="قیمت روی سرور به‌روز است">
            {note}
          </CheckoutNotice>
        ))}

        {result !== null && !result.ok ? (
          <CheckoutNotice title="سفارش ثبت نشد" tone="danger">
            {result.message}
            {result.field ? <span className="sf-code"> [{result.field}]</span> : null}
          </CheckoutNotice>
        ) : null}

        {submitError !== null ? (
          <CheckoutNotice title="نتیجهٔ ثبت سفارش تأیید نشد" tone="danger">
            {submitError}
          </CheckoutNotice>
        ) : null}

        {lines.length > 0 ? (
          <p className="text-sf-caption leading-relaxed text-sf-ink-muted">
            با ثبت سفارش، سفارش شما با وضعیت «در انتظار پرداخت» برای بررسی فروشگاه ثبت می‌شود.
          </p>
        ) : null}
      </aside>
    </div>
  );
}

/** The inline sandbox order result; it never claims a payment that did not occur. */
function CheckoutSuccess({ result, phoneNumber }: { result: OrderPlaced; phoneNumber: string }) {
  const paymentUnavailable = result.payment.status === 'UNAVAILABLE';
  const cashOnDelivery = result.paymentMethod === 'CASH_ON_DELIVERY';
  const description = result.replayed
    ? 'این سبد پیش‌تر ثبت شده بود؛ سفارش تازه‌ای ایجاد نشد و موجودی یا تخفیف دوباره مصرف نشد.'
    : cashOnDelivery
      ? 'سفارش ثبت شد. مبلغ سفارش هنگام تحویل به مأمور ارسال پرداخت می‌شود و پرداخت آنلاین انجام نمی‌شود.'
      : paymentUnavailable
        ? 'سفارش با وضعیت «در انتظار پرداخت» ثبت شده است؛ پرداخت آنلاین انجام نشده و هیچ مبلغی از مشتری دریافت نشده است.'
        : 'سفارش با وضعیت «در انتظار پرداخت» ثبت شده است.';

  return (
    <section
      role="status"
      aria-labelledby="checkout-result-title"
      className="relative overflow-hidden rounded-sf-lg border border-sf-ink bg-sf-surface p-5 shadow-sf-float sm:p-8"
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1 bg-linear-to-l from-transparent via-sf-accent/70 to-transparent"
      />
      <header>
        <SectionEyebrow>نتیجهٔ سفارش</SectionEyebrow>
        <h2
          id="checkout-result-title"
          className="mt-2 font-display text-2xl font-bold leading-[1.35] text-sf-ink"
        >
          سفارش ثبت شد
        </h2>
        <p className="mt-2 max-w-2xl text-sf-caption leading-relaxed text-sf-ink-muted">
          {description}
        </p>
      </header>

      <dl className="mt-6 flex flex-col gap-3 border-y border-sf-edge py-4 text-sf-caption">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <dt className="text-sf-ink-muted">شناسهٔ سفارش</dt>
          <dd className="sf-code break-all text-sf-ink">{result.orderId}</dd>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <dt className="text-sf-ink-muted">پیگیری سفارش</dt>
          <dd>
            <Link
              className="sf-link inline-flex min-h-12 items-center text-sf-caption"
              href={`/orders/track?order=${encodeURIComponent(result.orderId.replace(/[^0-9a-zA-Z]/g, '').slice(0, 8).toUpperCase())}&phone=${encodeURIComponent(phoneNumber.trim())}`}
            >
              صفحهٔ پیگیری سفارش
            </Link>
          </dd>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <dt className="text-sf-ink-muted">وضعیت پرداخت</dt>
          <dd>
            <span className="inline-flex items-center gap-2 rounded-sf-pill border border-sf-edge-strong bg-sf-canvas px-3 py-1 text-sf-caption text-sf-ink">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-sf-accent" />
              {PAYMENT_STATUS_LABELS[result.payment.status]}{' '}
              <span className="sf-code">{result.payment.status}</span>
            </span>
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-sf-caption leading-relaxed text-sf-ink-muted">
        {result.payment.message}
      </p>
      {result.payment.redirectUrl ? (
        <a className={cn(sfButton.primary, 'mt-4')} href={result.payment.redirectUrl}>
          ادامهٔ پرداخت در درگاه
        </a>
      ) : null}

      <h3 className="mt-8 font-display text-lg font-semibold text-sf-ink">جمع نهایی سفارش</h3>
      <dl className="mt-3 flex flex-col gap-2 text-sf-caption">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-sf-ink-muted">{CHECKOUT_TOTAL_LABELS.subtotal}</dt>
          <dd className="text-sf-ink">{formatToman(result.totals.subtotal)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-sf-ink-muted">
            {CHECKOUT_TOTAL_LABELS.discount}
            {result.couponApplied ? <span className="sf-code"> (اعمال شد)</span> : null}
          </dt>
          <dd className="text-sf-ink">{formatToman(result.totals.discount)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-sf-ink-muted">{CHECKOUT_TOTAL_LABELS.shipping}</dt>
          <dd className="text-sf-ink">{formatToman(result.totals.shipping)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-sf-edge pt-3">
          <dt className="font-medium text-sf-ink">{CHECKOUT_TOTAL_LABELS.total}</dt>
          <dd className="font-semibold text-sf-ink">{formatToman(result.totals.total)}</dd>
        </div>
      </dl>

      <Link className={cn(sfButton.quiet, 'mt-6')} href="/catalog">
        بازگشت به فهرست محصولات
      </Link>
    </section>
  );
}

/** The checkout's field contract, on the storefront layer. */
function CheckoutField({
  label,
  hint,
  error,
  errorId,
  htmlFor,
  children,
  required,
}: {
  label: string;
  hint?: string;
  error?: string;
  errorId?: string;
  htmlFor?: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={htmlFor}
        className="font-display text-sf-caption font-semibold leading-normal text-sf-ink"
      >
        {label}
        {required ? (
          <span aria-hidden="true" className="text-sf-accent">
            {' '}
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint ? <p className="text-sf-caption leading-relaxed text-sf-ink-muted">{hint}</p> : null}
      {error ? (
        <p id={errorId} className="text-sf-caption font-semibold text-sf-accent" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The checkout's notice contract; tone is a border, never colour-only meaning. */
function CheckoutNotice({
  title,
  children,
  tone = 'quiet',
}: {
  title: string;
  children: ReactNode;
  tone?: 'quiet' | 'danger';
}) {
  return (
    <div
      role="status"
      className={cn(
        'rounded-sf-lg border bg-sf-surface p-4 shadow-sf-soft',
        tone === 'danger' ? 'border-sf-accent' : 'border-sf-edge',
      )}
    >
      <p className="font-display text-base font-semibold text-sf-ink">{title}</p>
      <div className="mt-1 text-sf-caption leading-relaxed text-sf-ink-muted">{children}</div>
    </div>
  );
}
