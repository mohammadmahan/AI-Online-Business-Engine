'use client';

import { FolderTree, Layers, Package, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import {
  Badge,
  Banner,
  Card,
  CardHeader,
  EmptyState,
  Field,
  buttonClass,
  inputClass,
} from '@/components/ui/primitives';
import type { CategoryAdminRow } from '@/server/repository';
import { formatCountFa, formatDateFa } from '@/lib/format';
import { cn } from '@/lib/utils';
import { createCategoryAction } from '@/server/actions/categories';

/**
 * D-172 §1.1 — category management UI.
 *
 * Creation only, on purpose: a rename changes storefront copy and a delete is
 * blocked by the products that reference the category (FK RESTRICT), so neither
 * is offered without an owner decision. The product count is shown for exactly
 * that reason — it answers "why can't I remove this?" before it is asked.
 *
 * Categories render as cards; when the stored `parent_id` links a category to
 * another, its children sit inside their parent card as a nested list, so the
 * hierarchy is readable without inventing one where none exists.
 */

type Result =
  | { kind: 'idle' }
  | { kind: 'ok'; name: string; slug: string }
  | { kind: 'error'; message: string; field?: string };

interface CategoryNode {
  row: CategoryAdminRow;
  children: CategoryNode[];
}

function buildCategoryTree(rows: CategoryAdminRow[]): CategoryNode[] {
  const nodes = new Map<string, CategoryNode>(
    rows.map((row) => [row.id, { row, children: [] }]),
  );
  const roots: CategoryNode[] = [];
  for (const node of nodes.values()) {
    const parentId = node.row.parentId;
    const parent = parentId === null || parentId === node.row.id ? undefined : nodes.get(parentId);
    if (parent === undefined) {
      roots.push(node);
    } else {
      parent.children.push(node);
    }
  }
  const visited = new Set<string>();
  const mark = (node: CategoryNode) => {
    if (visited.has(node.row.id)) {
      return;
    }
    visited.add(node.row.id);
    node.children.forEach(mark);
  };
  roots.forEach(mark);
  for (const node of nodes.values()) {
    if (!visited.has(node.row.id)) {
      roots.push(node);
      mark(node);
    }
  }
  return roots;
}

function CategoryCard({ node, path }: { node: CategoryNode; path: ReadonlySet<string> }) {
  if (path.has(node.row.id)) {
    return null;
  }
  const nextPath = new Set(path);
  nextPath.add(node.row.id);
  const { row } = node;
  return (
    <li className="min-w-0">
      <article
        className="rounded-cp-sm border border-edge bg-surface p-3.5 transition-colors duration-150 hover:border-edge-strong/70"
        data-category-card={row.id}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <span
              aria-hidden="true"
              className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-cp-sm bg-primary-soft text-primary-ink"
            >
              <FolderTree size={16} strokeWidth={1.7} />
            </span>
            <div className="min-w-0">
              <p className="break-words font-semibold leading-snug text-ink">{row.name}</p>
              <p className="mt-0.5 break-all text-cp-caption text-ink-muted">
                <span className="cp-code">{row.slug}</span>
              </p>
            </div>
          </div>
          <Badge tone={row.productCount > 0 ? 'primary' : 'neutral'}>
            <Package aria-hidden="true" size={12} strokeWidth={1.6} />
            {row.productCount > 0
              ? `${formatCountFa(row.productCount)} محصول`
              : 'بدون محصول'}
          </Badge>
        </div>

        {row.description === null ? null : (
          <p className="mt-2 text-cp-caption leading-relaxed text-ink-muted">{row.description}</p>
        )}

        <p className="mt-2.5 border-t border-edge pt-2 text-cp-caption text-ink-muted">
          ساخته‌شده: {formatDateFa(row.createdAt)}
        </p>
      </article>

      {node.children.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-2 border-s-2 border-primary/25 ps-3">
          {node.children.map((child) => (
            <CategoryCard key={child.row.id} node={child} path={nextPath} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function CategoryManager({ categories }: { categories: CategoryAdminRow[] }) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [result, setResult] = useState<Result>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setBusy(true);
    setResult({ kind: 'idle' });
    try {
      const response = await createCategoryAction({
        name,
        slug,
        description: description === '' ? null : description,
      });
      if (response.ok) {
        setResult({ kind: 'ok', name: response.data.name, slug: response.data.slug });
        setName('');
        setSlug('');
        setDescription('');
        return;
      }
      setResult({ kind: 'error', message: response.message, field: response.field });
    } catch {
      setResult({ kind: 'error', message: 'ثبت دسته انجام نشد؛ دوباره تلاش کنید.' });
    } finally {
      setBusy(false);
    }
  }

  const tree = buildCategoryTree(categories);

  return (
    <div className="flex flex-col gap-4">
      {result.kind === 'ok' ? (
        <Banner tone="success" title="دسته ثبت شد">
          دستهٔ «{result.name}» با نشانی <span className="cp-code">{result.slug}</span> ساخته شد و
          اکنون در فرم افزودن محصول قابل انتخاب است.
        </Banner>
      ) : null}
      {result.kind === 'error' ? (
        <Banner tone="danger" title="ثبت دسته انجام نشد">
          {result.message}
          {result.field ? <span className="cp-code"> [{result.field}]</span> : null}
        </Banner>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] lg:items-start">
        <Card>
          <CardHeader
            title="دستهٔ جدید"
            description="نام فارسی برای فروشگاه، نشانی لاتین برای آدرس صفحه."
          />
          <form className="grid gap-4" noValidate onSubmit={(event) => void submit(event)}>
            <Field label="نام دسته" htmlFor="category-name" required hint="مثال: مانتو کتانی">
              <input
                id="category-name"
                className={inputClass}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field
              label="نشانی (slug)"
              htmlFor="category-slug"
              required
              hint="فقط حروف کوچک لاتین، عدد و خط تیره — مثال: manto-ketani"
            >
              <input
                id="category-slug"
                className={cn(inputClass, 'cp-code')}
                dir="ltr"
                value={slug}
                onChange={(event) => setSlug(event.target.value.toLowerCase())}
              />
            </Field>
            <Field label="توضیح" htmlFor="category-description" hint="اختیاری — تا ۲۰۰۰ نویسه">
              <textarea
                id="category-description"
                className={inputClass}
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </Field>
            <div className="flex flex-col gap-2 border-t border-edge pt-4 sm:flex-row sm:items-center">
              <button type="submit" className={buttonClass.primary} disabled={busy}>
                <Plus aria-hidden="true" size={16} strokeWidth={1.8} />
                {busy ? 'در حال ثبت…' : 'ثبت دسته'}
              </button>
              <p className="text-cp-caption leading-relaxed text-ink-muted">
                زیرشاخه‌های موجود در درخت کنار دستهٔ والد نمایش داده می‌شوند.
              </p>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader
            title="درخت دسته‌ها"
            description="تعداد محصولات هر دسته؛ دستهٔ دارای محصول قابل حذف نیست."
            action={
              <Badge tone="neutral">
                <Layers aria-hidden="true" size={13} strokeWidth={1.6} />
                {formatCountFa(categories.length)} دسته
              </Badge>
            }
          />
          {categories.length === 0 ? (
            <EmptyState
              icon={<FolderTree size={20} strokeWidth={1.7} />}
              title="هنوز دسته‌ای ثبت نشده است"
              description="فرم را پر کنید تا فرم افزودن محصول فعال شود."
            />
          ) : (
            <ul className="flex flex-col gap-3 rounded-cp border border-edge bg-surface-muted/50 p-3" aria-label="درخت دسته‌بندی‌ها">
              {tree.map((node) => (
                <CategoryCard key={node.row.id} node={node} path={new Set()} />
              ))}
            </ul>
          )}
          <div className="mt-4 border-t border-edge pt-3">
            <Link className={buttonClass.neutral} href="/admin/products/new">
              افزودن محصول
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
