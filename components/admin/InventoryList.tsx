'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowUpDown, Car, Check, ListChecks, MoreHorizontal, Search as SearchIcon, Star, UserRound } from 'lucide-react'
import { CarRowActions } from '@/components/admin/CarRowActions'
import { ActionSheet, sheetRowClass } from '@/components/admin/ActionSheet'
import { StaleIndicator } from '@/components/admin/StaleIndicator'
import { SignOutButton } from '@/components/admin/SignOutButton'
import { Wordmark } from '@/components/theme/Logo'
import { formatNGN } from '@/lib/formatters'
import { cn } from '@/lib/utils'

export interface InventoryRow {
  car: {
    id: string
    status: string
    is_featured: boolean
    last_verified_at: string
  }
  title: string
  supplier: string | null
  price: number
  year: number
  createdAt: string
  cardTaps: number
  thumbUrl: string | null
  hasPhoto: boolean
  featuredIndex: number
}

export type InventoryFilter = 'all' | 'stale' | 'critical'

const FILTERS: { id: InventoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'stale', label: 'Needs re-check' },
  { id: 'critical', label: 'Overdue' },
]

type Sort = 'newest' | 'oldest' | 'price-desc' | 'price-asc' | 'year-desc'

// short is what the sort button shows; label is the sheet row.
const SORTS: { id: Sort; label: string; short: string; compare: (a: InventoryRow, b: InventoryRow) => number }[] = [
  { id: 'newest', label: 'Newest', short: 'Newest', compare: (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) },
  { id: 'oldest', label: 'Oldest', short: 'Oldest', compare: (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) },
  { id: 'price-desc', label: 'Price high to low', short: 'Price ↓', compare: (a, b) => b.price - a.price },
  { id: 'price-asc', label: 'Price low to high', short: 'Price ↑', compare: (a, b) => a.price - b.price },
  { id: 'year-desc', label: 'Year newest first', short: 'Year', compare: (a, b) => b.year - a.year },
]

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  available: 'Available',
  reserved: 'Reserved',
}

// Select mode: null when off. Held by Inventory so the phone list, the table
// and the selection bar agree.
export interface Selection {
  ids: ReadonlySet<string>
  toggle: (id: string) => void
  set: (ids: string[]) => void
}

// Search and verification filter, held by Inventory for the same reason.
export interface Search {
  query: string
  setQuery: (query: string) => void
  filter: InventoryFilter
  setFilter: (filter: InventoryFilter) => void
  counts: Record<InventoryFilter, number>
}

export interface InventoryLayoutProps {
  // Every car in the inventory, and the ones the search and filter leave.
  rows: InventoryRow[]
  visible: InventoryRow[]
  search: Search
  featuredCount: number
  summary: string
  notice: React.ReactNode
  emptyMessage: React.ReactNode
  selection: Selection | null
  onStartSelecting: () => void
}

// The phone inventory: large title, search, verification filters and one card
// per car.
export function InventoryList({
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
  // Display order only: featuredIndex comes from the server's featured_order
  // sequence, so Featured #n and the position dropdown don't change with it.
  const [sort, setSort] = useState<Sort>('newest')
  const [sortOpen, setSortOpen] = useState(false)
  // The id outlives the open flag so the sheet keeps its content while it
  // animates closed.
  const [sheetCarId, setSheetCarId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)

  const activeSort = SORTS.find((s) => s.id === sort)!
  const sorted = [...visible].sort(activeSort.compare)
  const sheetRow = rows.find((row) => row.car.id === sheetCarId)

  return (
    <div className="flex flex-col gap-4 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Wordmark />
          <span className="font-body text-[13px] font-semibold tracking-[0.04em] text-text-muted">ADMIN</span>
        </div>
        <div className="flex items-center gap-2">
          {!selection && rows.length > 0 && (
            <button
              type="button"
              aria-label="Select cars"
              onClick={onStartSelecting}
              className="glass flex size-11 items-center justify-center rounded-full text-ink"
            >
              <ListChecks size={20} strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            aria-label="Account and sign out"
            onClick={() => setAccountOpen(true)}
            className="glass flex size-11 items-center justify-center rounded-full text-ink"
          >
            <UserRound size={20} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[34px] font-extrabold leading-[1.05] tracking-display">Inventory</h1>
        <p className="font-body text-[15px] text-text-muted">{summary}</p>
      </div>

      {notice}

      {/* Keeps scrolled cards from showing behind the status bar above the
          stuck search row. */}
      <div aria-hidden="true" className="fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top)] bg-bg-base" />

      <div className="sticky top-[env(safe-area-inset-top)] z-30 -mx-4 -my-2 flex gap-2 bg-bg-base px-4 py-2">
        <SearchField search={search} className="flex-1 rounded-xl px-3" />
        <button
          type="button"
          aria-label={`Sort: ${activeSort.label}`}
          onClick={() => setSortOpen(true)}
          className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-fill px-3 font-body text-sm font-semibold text-ink"
        >
          <ArrowUpDown size={18} strokeWidth={1.8} aria-hidden="true" />
          {activeSort.short}
        </button>
      </div>

      <FilterChips search={search} className="-my-1 overflow-x-auto scrollbar-hide" />

      {selection && sorted.length > 0 && (
        <label className="flex min-h-11 items-center gap-3 px-3 font-body text-[15px] font-semibold">
          <SelectAllCheckbox ids={sorted.map((row) => row.car.id)} selection={selection} className="size-6" />
          Select all shown
        </label>
      )}

      <ul className="flex flex-col gap-3">
        {sorted.map((row) =>
          selection ? (
            <li key={row.car.id}>
              <label className="flex items-center gap-3 rounded-[20px] bg-surface p-3">
                <input
                  type="checkbox"
                  aria-label={`Select ${row.title}`}
                  checked={selection.ids.has(row.car.id)}
                  onChange={() => selection.toggle(row.car.id)}
                  className="size-6 shrink-0 accent-ink"
                />
                <span className="flex min-w-0 flex-1 items-center gap-3">
                  <CardInfo row={row} showVerified />
                </span>
              </label>
            </li>
          ) : (
            <li key={row.car.id} className="flex flex-col gap-2.5 rounded-[20px] bg-surface p-3">
              <div className="flex items-center gap-2">
                <Link
                  href={`/admin/inventory/${row.car.id}/edit`}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-[14px]"
                >
                  <CardInfo row={row} />
                </Link>
                <button
                  type="button"
                  aria-label={`More actions for ${row.title}`}
                  onClick={() => {
                    setSheetCarId(row.car.id)
                    setSheetOpen(true)
                  }}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full bg-fill text-ink"
                >
                  <MoreHorizontal size={20} aria-hidden="true" />
                </button>
              </div>
              <div className="border-t border-hairline pt-2.5">
                <CarRowActions
                  car={row.car}
                  hasPhoto={row.hasPhoto}
                  featuredIndex={row.featuredIndex}
                  featuredCount={featuredCount}
                  section="verified"
                />
              </div>
            </li>
          )
        )}
        {sorted.length === 0 && (
          <li className="rounded-[20px] bg-surface px-4 py-8 text-center font-body text-text-muted">
            {rows.length === 0 ? emptyMessage : 'No cars match.'}
          </li>
        )}
      </ul>

      <ActionSheet
        open={sheetOpen && sheetRow !== undefined}
        onClose={() => setSheetOpen(false)}
        title={sheetRow?.title ?? 'Actions'}
      >
        {sheetRow && (
          <CarRowActions
            car={sheetRow.car}
            hasPhoto={sheetRow.hasPhoto}
            featuredIndex={sheetRow.featuredIndex}
            featuredCount={featuredCount}
            section="status"
            title={sheetRow.title}
            variant="sheet"
            onDone={() => setSheetOpen(false)}
          />
        )}
      </ActionSheet>

      <ActionSheet open={sortOpen} onClose={() => setSortOpen(false)} title="Sort by">
        {SORTS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={sort === id}
            onClick={() => {
              setSort(id)
              setSortOpen(false)
            }}
            className={cn(sheetRowClass, 'gap-2')}
          >
            {label}
            {sort === id && <Check size={18} aria-hidden="true" />}
          </button>
        ))}
      </ActionSheet>

      <ActionSheet open={accountOpen} onClose={() => setAccountOpen(false)} title="Account">
        <SignOutButton className={sheetRowClass} />
      </ActionSheet>
    </div>
  )
}

// The photo and text of one phone card, inside a link to the edit screen or,
// while selecting, a checkbox label.
function CardInfo({ row, showVerified }: { row: InventoryRow; showVerified?: boolean }) {
  return (
    <>
      <span className="relative flex size-[72px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-fill text-text-muted">
        {row.thumbUrl ? (
          <Image src={row.thumbUrl} alt="" fill unoptimized sizes="72px" className="object-cover" />
        ) : (
          <Car size={28} strokeWidth={1.5} aria-hidden="true" />
        )}
      </span>
      <span className="flex min-w-0 flex-col gap-[3px]">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-body text-base font-semibold leading-tight">{row.title}</span>
          {row.car.is_featured && (
            <Star
              size={15}
              aria-label="Featured"
              className="shrink-0 fill-signal-red text-signal-red"
            />
          )}
        </span>
        <span className="font-display text-[15px] font-bold tracking-[-0.01em] tabular-nums">
          {formatNGN(row.price)}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-body text-[13px] text-text-muted">
          <span className="rounded-full bg-fill px-2 py-0.5 font-semibold text-ink">
            {STATUS_LABEL[row.car.status] ?? row.car.status}
          </span>
          <span className="tabular-nums">
            {row.cardTaps} card {row.cardTaps === 1 ? 'tap' : 'taps'}
          </span>
          {row.car.is_featured && <span>Featured #{row.featuredIndex + 1}</span>}
        </span>
        {showVerified && <StaleIndicator lastVerifiedAt={row.car.last_verified_at} />}
      </span>
    </>
  )
}

// The search box of both layouts; each sets its own width and shape.
export function SearchField({ search, className }: { search: Search; className?: string }) {
  return (
    <label
      className={cn(
        'flex h-11 min-w-0 items-center gap-2 bg-fill text-text-muted transition-colors duration-200 ease-out focus-within:bg-signal-red/10 motion-reduce:transition-none',
        className
      )}
    >
      <SearchIcon size={18} strokeWidth={1.8} aria-hidden="true" />
      <span className="sr-only">Search inventory</span>
      <input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        value={search.query}
        onChange={(e) => search.setQuery(e.target.value)}
        placeholder="Search car or supplier"
        className="min-h-0 min-w-0 flex-1 appearance-none bg-transparent font-body text-ink outline-none placeholder:text-text-muted"
      />
    </label>
  )
}

export function FilterChips({ search, className }: { search: Search; className?: string }) {
  return (
    <div role="group" aria-label="Filter by verification" className={cn('flex gap-2', className)}>
      {FILTERS.map(({ id, label }) => {
        const on = search.filter === id
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() => search.setFilter(id)}
            className="flex h-11 shrink-0 items-center"
          >
            <span
              className={cn(
                'flex h-9 items-center gap-1.5 rounded-full px-3.5 font-body text-sm font-semibold transition-colors',
                on ? 'bg-ink text-ink-inverse' : 'bg-fill text-ink'
              )}
            >
              {label}
              {/* Tiers are recomputed on the client and can cross a 14- or 30-day
                  boundary between the server render and hydration. */}
              <span suppressHydrationWarning className="font-medium opacity-70 tabular-nums">
                {search.counts[id]}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

// Ticks or clears the given cars and leaves the rest of the selection alone.
export function SelectAllCheckbox({
  ids,
  selection,
  className,
  ...props
}: {
  ids: string[]
  selection: Selection
  className?: string
  'aria-label'?: string
}) {
  const all = ids.every((id) => selection.ids.has(id))
  return (
    <input
      {...props}
      type="checkbox"
      checked={all}
      onChange={() =>
        selection.set(all ? [...selection.ids].filter((id) => !ids.includes(id)) : [...selection.ids, ...ids])
      }
      className={cn('shrink-0 accent-ink', className)}
    />
  )
}
