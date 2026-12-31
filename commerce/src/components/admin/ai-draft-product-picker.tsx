import { buttonClass, inputClass } from '@/components/ui/primitives';

export interface AiDraftProductOption {
  id: string;
  title: string;
  slug: string;
}

/**
 * Batch-5b — GET product picker for the AI draft review screen.
 *
 * The selected product is the only thing the URL carries; no draft text or
 * approval data is ever taken from the query string. A real form keeps the
 * control usable without JavaScript and keeps the 48px touch floor.
 */
export function AiDraftProductPicker({
  products,
  selectedProductId,
}: {
  products: readonly AiDraftProductOption[];
  selectedProductId: string | null;
}) {
  return (
    <form
      method="get"
      action="/admin/ai-drafts"
      className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end"
      data-ai-draft-product-picker
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <label
          htmlFor="ai-draft-product-select"
          className="text-cp-label font-semibold leading-5 text-ink"
        >
          محصول
        </label>
        <select
          id="ai-draft-product-select"
          name="product"
          className={inputClass}
          defaultValue={selectedProductId ?? ''}
          data-ai-draft-product-select
        >
          <option value="">یک محصول انتخاب کنید</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.title}
            </option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        className={`${buttonClass.primary} max-sm:w-full`}
        data-ai-draft-product-submit
      >
        نمایش پیش‌نویس‌ها
      </button>
    </form>
  );
}
