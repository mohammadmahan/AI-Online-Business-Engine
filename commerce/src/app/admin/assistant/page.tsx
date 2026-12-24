import { Bot } from 'lucide-react';
import type { Metadata } from 'next';

import { AssistantConsole } from '@/components/admin/assistant-console';
import { PageHeader } from '@/components/ui/primitives';
import { getRepository } from '@/server/db-context';
import { listProducts } from '@/server/services/products';

export const metadata: Metadata = { title: 'دستیار هوش مصنوعی' };
export const dynamic = 'force-dynamic';

/**
 * D-172 §4.1 / D-190 — merchant-facing AI copy assistant.
 *
 * The page reads only the product TITLES for the picker; the copy facts behind a
 * pick are read by the action, and a manual brief needs no database at all.
 *
 * Generation has two paths: the deterministic B7 renderer (default, offline,
 * five tones, three channels) and the loopback Python bridge over local Ollama
 * (one channel), which falls back to the deterministic renderer when the bridge
 * cannot answer. A missing engine is never a fake proposal.
 */
export default async function AssistantPage() {
  const repository = getRepository();
  const products =
    repository === null
      ? []
      : (await listProducts(repository)).map((product) => ({
          id: product.id,
          title: product.title,
        }));

  return (
    <>
      <PageHeader
        eyebrow="فروش و انتشار"
        title="دستیار هوش مصنوعی"
        description="ساخت متن سه‌کاناله با موتور قطعی B7 یا پیشنهاد تک‌کاناله با مدل محلی؛ فقط برای بازبینی، بدون ذخیره یا انتشار خودکار."
        icon={<Bot aria-hidden="true" size={20} strokeWidth={1.7} />}
      />
      <AssistantConsole products={products} />
    </>
  );
}
