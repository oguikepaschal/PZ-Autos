import Link from 'next/link'
import { AlertCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { Inventory } from '@/components/admin/Inventory'
import type { InventoryRow } from '@/components/admin/InventoryList'
import { formatCarTitle, getFreshnessTier } from '@/lib/formatters'
import { getAdminImageUrl } from '@/lib/images'
import type { CarWithSupplier } from '@/lib/supabase/types'

export const dynamic = 'force-dynamic'

type AdminListCar = CarWithSupplier & {
  car_images: { storage_path: string; is_cover: boolean }[]
}

export default async function AdminInventoryPage() {
  const supabase = await createClient()

  const { data: cars, error } = await supabase
    .from('cars')
    .select(
      '*, supplier:suppliers(id, name, supplier_type), card_taps(count), car_images(storage_path, is_cover)'
    )
    .in('status', ['draft', 'available', 'reserved'])
    .order('is_featured', { ascending: false })
    .order('featured_order', { ascending: true })
    .order('created_at', { ascending: false })

  if (error) throw error

  const typedCars = (cars ?? []) as unknown as AdminListCar[]
  const featuredIds = typedCars.filter((c) => c.is_featured).map((c) => c.id)
  const featuredCount = featuredIds.length

  // One derived list feeds both layouts, so the phone cards and the desktop
  // table can't disagree about a car. Only what they show crosses to the client.
  const rows: InventoryRow[] = typedCars.map((car) => {
    const cover = car.car_images.find((img) => img.is_cover) ?? car.car_images[0]
    return {
      car: {
        id: car.id,
        status: car.status,
        is_featured: car.is_featured,
        last_verified_at: car.last_verified_at,
      },
      title: formatCarTitle(car),
      supplier: car.supplier?.name ?? null,
      price: car.asking_price_ngn,
      year: car.year,
      createdAt: car.created_at,
      cardTaps: car.card_taps[0]?.count ?? 0,
      thumbUrl: cover ? getAdminImageUrl(cover.storage_path) : null,
      hasPhoto: car.car_images.length > 0,
      featuredIndex: car.is_featured ? featuredIds.indexOf(car.id) : -1,
    }
  })

  const live = typedCars.filter((c) => c.status === 'available' || c.status === 'reserved').length
  const drafts = typedCars.filter((c) => c.status === 'draft').length
  const tiers = typedCars.map((c) => getFreshnessTier(c.last_verified_at))
  const stale = tiers.filter((t) => t === 'stale').length
  const overdue = tiers.filter((t) => t === 'critical').length
  const summary = [
    `${live} live`,
    drafts > 0 && `${drafts} ${drafts === 1 ? 'draft' : 'drafts'}`,
    stale > 0 && `${stale} ${stale === 1 ? 'needs' : 'need'} a re-check`,
    overdue > 0 && `${overdue} overdue`,
  ]
    .filter(Boolean)
    .join(' · ')

  const emptyMessage = (
    <>
      No cars yet.{' '}
      <Link href="/admin/inventory/new" className="underline">
        Add your first one
      </Link>
      .
    </>
  )

  const featuredWarning = featuredCount > 6 && (
    <p role="alert" className="flex items-start gap-2 font-body text-sm text-signal-red">
      <AlertCircle size={18} aria-hidden="true" className="mt-px shrink-0" />
      {featuredCount} cars are featured — only the first 6 by order will show on the landing page.
      Unfeature {featuredCount - 6} more.
    </p>
  )

  return (
    <Inventory
      rows={rows}
      featuredCount={featuredCount}
      summary={summary}
      notice={featuredWarning || null}
      emptyMessage={emptyMessage}
    />
  )
}
