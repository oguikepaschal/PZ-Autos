import { AlertCircle, ChevronRight, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'

// iOS-style grouped rows for the add and edit forms: a caption above a
// rounded surface, then 52px rows with the label on the left and a native
// control on the right. Rows are direct children of the group and run the
// full card width; the hairline above each is drawn by a pseudo-element
// inset 16px from the left, over a transparent border that keeps the
// row's box unchanged. A focused row tints with the signal red token, and
// the first and last rows carry the card's corner radius so the tint
// follows it (the card can't clip: the Combobox list overflows it).

export const rowControlClass =
  'min-h-0 w-full min-w-0 appearance-none bg-transparent text-right font-body text-ink outline-none placeholder:text-text-muted'

export const rowSelectClass = cn(rowControlClass, 'pr-6 text-text-muted [text-align-last:right]')

export const rowClass =
  'relative flex min-h-[52px] items-center gap-3 border-t border-transparent pl-4 pr-4 transition-colors duration-200 ease-out first:rounded-t-2xl first:border-t-0 last:rounded-b-2xl before:absolute before:-top-px before:left-4 before:right-0 before:h-px before:bg-hairline first:before:hidden focus-within:bg-signal-red/10 motion-reduce:transition-none'

interface RowGroupProps {
  title: string
  locked?: boolean
  footer?: string
  children: React.ReactNode
}

export function RowGroup({ title, locked = false, footer, children }: RowGroupProps) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center gap-1.5 px-1 font-body text-[13px] font-semibold uppercase tracking-[0.06em] text-text-muted">
        {locked && <Lock size={13} strokeWidth={2} aria-hidden="true" />}
        {title}
      </h2>
      <div className="rounded-2xl bg-surface">{children}</div>
      {footer && <p className="px-1 font-body text-[13px] leading-snug text-text-muted">{footer}</p>}
    </section>
  )
}

// A label-left, control-right row. The <label> wraps the control, so tapping
// anywhere on the row focuses it.
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className={rowClass}>
      <span className="w-[118px] shrink-0 font-body text-base text-ink">{label}</span>
      <span className="flex min-w-0 flex-1 items-center justify-end">{children}</span>
    </label>
  )
}

// A select row with a chevron, the native picker opening on tap.
export function SelectRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Row label={label}>
      <span className="relative flex w-full items-center">
        {children}
        <ChevronRight
          size={16}
          strokeWidth={2.2}
          aria-hidden="true"
          className="pointer-events-none absolute right-0 text-ink-3"
        />
      </span>
    </Row>
  )
}

// A full-width row for long text: the label above, the field below.
export function StackedRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className={cn(rowClass, 'flex-col items-stretch gap-1 py-3')}>
      <span className="font-body text-base text-ink">{label}</span>
      {children}
    </label>
  )
}

export const stackedControlClass =
  'w-full min-w-0 resize-y bg-transparent font-body text-ink outline-none placeholder:text-text-muted'

// Errors sit on the page background, not a card: signal red keeps 4.5:1 on
// both themes' background but not on the dark-mode card surface.
export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="flex items-start gap-2 px-1 font-body text-[15px] font-semibold text-signal-red">
      <AlertCircle size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
      {message}
    </p>
  )
}

// The form's submit buttons: a floating glass bar below lg, and from lg the
// foot of the photo column.
export function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2 max-lg:glass max-lg:fixed max-lg:inset-x-4 max-lg:bottom-[calc(26px+env(safe-area-inset-bottom))] max-lg:z-40 max-lg:mx-auto max-lg:max-w-2xl max-lg:rounded-[34px] max-lg:p-1.5 md:max-lg:inset-x-8">
      {children}
    </div>
  )
}

// The add and edit forms are one centred column, and from lg two: photos and
// the submit buttons on the left, fields on the right.
export const formClass = 'mx-auto md:max-w-2xl lg:max-w-none'
export const formColumnsClass = 'flex flex-col gap-[22px] lg:grid lg:grid-cols-5 lg:items-start lg:gap-8'
export const formFieldsClass = 'flex flex-col gap-[22px] lg:col-span-3'

// The left column stays on screen while the fields scroll. Its photos scroll
// on their own when they are taller than the window, so the buttons never
// leave it. A save error shows here from lg, beside the button that caused it.
export function FormAside({
  children,
  error,
  actions,
}: {
  children: React.ReactNode
  error: string | null
  actions: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-[22px] lg:sticky lg:top-24 lg:col-span-2 lg:max-h-[calc(100svh-7rem)]">
      <div className="flex flex-col gap-[22px] lg:-m-1 lg:min-h-0 lg:overflow-y-auto lg:p-1">{children}</div>
      {error && (
        <div className="hidden lg:block">
          <FormError message={error} />
        </div>
      )}
      {actions}
    </div>
  )
}

export const primaryButtonClass =
  'h-[52px] flex-[1.4] rounded-[26px] bg-ink font-body text-base font-bold text-ink-inverse transition-transform active:scale-[0.97] disabled:opacity-60'
export const secondaryButtonClass =
  'h-[52px] flex-1 rounded-[26px] bg-fill font-body text-base font-semibold text-ink transition-transform active:scale-[0.97] disabled:opacity-60'

// Room for the bottom bar (52px button + 12px padding + 26px lift) and a gap.
export const bottomBarSpace = 'pb-[calc(116px+env(safe-area-inset-bottom))] lg:pb-0'
