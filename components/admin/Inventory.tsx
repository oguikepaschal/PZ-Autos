'use client'

import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/ConfirmDialog'
import {
  InventoryList,
  type InventoryFilter,
  type InventoryRow,
  type Search,
  type Selection,
} from '@/components/admin/InventoryList'
import { InventoryTable } from '@/components/admin/InventoryTable'
import { SaveStatus, useInstantSave } from '@/components/admin/useInstantSave'
import { markVerified, updateCarStatus } from '@/app/admin/actions'
import { getFreshnessTier } from '@/lib/formatters'

interface InventoryProps {
  rows: InventoryRow[]
  featuredCount: number
  summary: string
  notice: React.ReactNode
  emptyMessage: React.ReactNode
}

const barButtonClass =
  'inline-flex h-11 flex-1 items-center justify-center whitespace-nowrap rounded-full px-5 font-body text-[15px] font-semibold disabled:opacity-40 md:flex-none'

// Both inventory layouts and the search, filter and selection they share, so
// turning a phone sideways (which crosses md) keeps them. The rows are already
// loaded, so searching and filtering run on the client with no round trip.
export function Inventory(props: InventoryProps) {
  const { rows } = props
  const [ids, setIds] = useState<ReadonlySet<string> | null>(null)
  const [confirmSold, setConfirmSold] = useState(false)
  const { state, run, pending } = useInstantSave()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<InventoryFilter>('all')

  const tiers = new Map(rows.map((row) => [row.car.id, getFreshnessTier(row.car.last_verified_at)]))
  const search: Search = {
    query,
    setQuery,
    filter,
    setFilter,
    counts: {
      all: rows.length,
      stale: rows.filter((row) => tiers.get(row.car.id) === 'stale').length,
      critical: rows.filter((row) => tiers.get(row.car.id) === 'critical').length,
    },
  }
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  // In the server's order; the phone list applies its own sort on top.
  const visible = rows.filter((row) => {
    if (filter !== 'all' && tiers.get(row.car.id) !== filter) return false
    const text = `${row.title} ${row.supplier ?? ''}`.toLowerCase()
    return terms.every((term) => text.includes(term))
  })

  const selection: Selection | null = ids && {
    ids,
    toggle: (id) => {
      const next = new Set(ids)
      if (!next.delete(id)) next.add(id)
      setIds(next)
    },
    set: (next) => setIds(new Set(next)),
  }

  // From the rows, so a car that has left the inventory is never acted on.
  const selected = rows.filter((row) => ids?.has(row.car.id))
  // A draft has to be published first, the same as its row actions.
  const sellable = selected.filter((row) => row.car.status !== 'draft')
  const drafts = selected.length - sellable.length
  // Ticks survive a new search, so say when the buttons reach past the screen.
  const hidden = selected.filter((row) => !visible.includes(row)).length
  const carIds = (list: InventoryRow[]) => list.map((row) => row.car.id)
  // Stay in select mode after a save, ready for the next batch. On a failure
  // the ticks stay so it can be tried again.
  const clear = () => setIds(new Set())

  const layoutProps = { ...props, visible, search, selection, onStartSelecting: clear }

  return (
    <div>
      {/* Phone: large title, search, filters and one card per car. */}
      <div className="md:hidden">
        <InventoryList {...layoutProps} />
      </div>

      {/* Tablet and up: the table. */}
      <div className="hidden md:block">
        <InventoryTable {...layoutProps} />
      </div>

      {selection && (
        <>
          {/* Lets the last car scroll clear of the bar. */}
          <div aria-hidden="true" className="h-14 md:h-24" />
          <div
            data-selecting
            role="group"
            aria-label="Selected cars"
            className="glass fixed inset-x-3 bottom-[calc(16px+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md flex-col gap-2 rounded-[28px] p-3 md:w-fit md:max-w-none md:flex-row md:items-center md:gap-4 md:rounded-full md:py-2 md:pr-2 md:pl-6"
          >
            <div className="flex items-center gap-3 pl-2 md:pl-0">
              <span aria-live="polite" className="font-body text-[15px] font-semibold tabular-nums">
                {selected.length} selected
                {hidden > 0 && <span className="font-normal text-text-muted"> · {hidden} not shown</span>}
              </span>
              <SaveStatus state={state} />
              <button
                type="button"
                disabled={pending}
                onClick={() => setIds(null)}
                className="ml-auto inline-flex h-11 items-center px-3 font-body text-[15px] font-semibold text-ink disabled:opacity-40 md:ml-0 md:px-0"
              >
                Done
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pending || selected.length === 0}
                onClick={() => run(() => markVerified(carIds(selected)), clear)}
                className={`${barButtonClass} bg-fill text-ink`}
              >
                Mark verified
              </button>
              <button
                type="button"
                disabled={pending || sellable.length === 0}
                onClick={() => setConfirmSold(true)}
                className={`${barButtonClass} bg-ink text-ink-inverse`}
              >
                Mark sold
              </button>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirmSold}
        onClose={() => setConfirmSold(false)}
        onConfirm={() => {
          setConfirmSold(false)
          run(() => updateCarStatus(carIds(sellable), 'sold', undefined), clear)
        }}
        title={`Mark ${sellable.length} ${sellable.length === 1 ? 'car' : 'cars'} as sold?`}
        description={sellable.map((row) => row.title).join(', ')}
        hint={
          drafts > 0
            ? `${drafts} ${drafts === 1 ? 'draft is' : 'drafts are'} left out. Publish first.`
            : 'They move to the archive, where you can restore them.'
        }
        confirmLabel="Mark sold"
      />
    </div>
  )
}
