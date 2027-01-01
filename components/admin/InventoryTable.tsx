import Link from 'next/link'
import { ListChecks } from 'lucide-react'
import { CarRowActions } from '@/components/admin/CarRowActions'
import {
  FilterChips,
  SearchField,
  SelectAllCheckbox,
  type InventoryLayoutProps,
} from '@/components/admin/InventoryList'
import { formatNGN } from '@/lib/formatters'
import { cn } from '@/lib/utils'

// The inventory from md up: search and filters in a row that stays under the
// header, then the table. Select mode adds a checkbox column.
export function InventoryTable({
  rows,
  visible,
  search,
  featuredCount,
  summary,
  notice,
  emptyMessage,
  selection,
  onStartSelecting,
}: InventoryLayoutProps) {
  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display font-extrabold text-2xl tracking-display text-ink">Inventory</h1>
          <p className="font-body text-sm text-text-muted">{summary}</p>
        </div>
        <div className="flex items-center gap-2">
          {!selection && rows.length > 0 && (
            <button
              type="button"
              onClick={onStartSelecting}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-fill px-5 font-body text-sm font-semibold text-ink"
            >
              <ListChecks size={18} strokeWidth={1.8} aria-hidden="true" />
              Select
            </button>
          )}
          <Link
            href="/admin/inventory/new"
            className="inline-flex h-11 items-center rounded-full bg-ink text-ink-inverse font-body font-semibold text-sm px-5"
          >
            Add car
          </Link>
        </div>
      </div>

      {notice && <div className="mb-4">{notice}</div>}

      <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-30 -mt-3 mb-1 flex flex-wrap items-center gap-3 bg-bg-base py-3">
        <SearchField search={search} className="max-w-96 min-w-56 flex-1 rounded-full px-4" />
        <FilterChips search={search} />
        <p role="status" className="ml-auto font-body text-sm text-text-muted tabular-nums">
          {visible.length < rows.length && `${visible.length} of ${rows.length} cars`}
        </p>
      </div>

      <div className="rounded-xl bg-surface overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-fill">
            <tr>
              {selection && (
                <th className="p-0">
                  {visible.length > 0 && (
                    <label className="flex size-11 items-center justify-center">
                      <SelectAllCheckbox
                        ids={visible.map((row) => row.car.id)}
                        selection={selection}
                        aria-label="Select all shown"
                        className="size-5"
                      />
                    </label>
                  )}
                </th>
              )}
              {['Car', 'Supplier', 'Status', 'Price', 'Card taps', 'Verified', 'Featured'].map((heading) => (
                <th
                  key={heading}
                  className="font-body text-xs font-semibold uppercase tracking-wide text-text-muted px-4 py-3"
                >
                  {heading}
                </th>
              ))}
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {visible.map((row) => {
              const actionProps = {
                car: row.car,
                hasPhoto: row.hasPhoto,
                featuredIndex: row.featuredIndex,
                featuredCount,
              }
              const checked = selection?.ids.has(row.car.id) ?? false
              return (
                <tr
                  key={row.car.id}
                  onClick={(e) => {
                    // A click anywhere in the row ticks it, except on a control
                    // (or in a dialog one of them opened).
                    if (!(e.target as Element).closest('a, button, label, dialog')) selection?.toggle(row.car.id)
                  }}
                  className={cn(selection && 'cursor-pointer', checked && 'bg-fill')}
                >
                  {selection && (
                    <td className="p-0">
                      <label className="flex size-11 cursor-pointer items-center justify-center">
                        <input
                          type="checkbox"
                          aria-label={`Select ${row.title}`}
                          checked={checked}
                          onChange={() => selection.toggle(row.car.id)}
                          className="size-5 shrink-0 accent-ink"
                        />
                      </label>
                    </td>
                  )}
                  <td className="px-4 py-2 font-body text-sm text-ink font-semibold">{row.title}</td>
                  <td className="px-4 py-2 font-body text-sm text-text-muted">{row.supplier ?? '—'}</td>
                  <td className="px-4 py-2 font-body text-sm text-ink capitalize">{row.car.status}</td>
                  <td className="px-4 py-2 font-body text-sm text-ink tabular-nums">{formatNGN(row.price)}</td>
                  <td className="px-4 py-2 font-body text-sm text-ink tabular-nums">{row.cardTaps}</td>
                  <td className="px-4 py-2">
                    <CarRowActions {...actionProps} section="verified" />
                  </td>
                  <td className="px-4 py-2">
                    <CarRowActions {...actionProps} section="featured" />
                  </td>
                  <td className="px-4 py-2">
                    <CarRowActions {...actionProps} section="status" title={row.title} />
                  </td>
                </tr>
              )
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={selection ? 9 : 8} className="px-4 py-8 text-center font-body text-text-muted">
                  {rows.length === 0 ? emptyMessage : 'No cars match.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
