'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CUSTOM_SUPPLIER, SupplierPicker, createOneOffSupplier } from './SupplierPicker'
import { ImageUploader, type PendingImage } from './ImageUploader'
import { useDiscardUnsavedPhotos } from './useDiscardUnsavedPhotos'
import { MakeModelFields } from './MakeModelFields'
import { ConstrainedSelect } from './ConstrainedSelect'
import {
  BottomBar,
  FormAside,
  FormError,
  Row,
  RowGroup,
  SelectRow,
  StackedRow,
  bottomBarSpace,
  formClass,
  formColumnsClass,
  formFieldsClass,
  primaryButtonClass,
  rowControlClass,
  rowSelectClass,
  secondaryButtonClass,
  stackedControlClass,
} from './FormRows'
import { createCarWithImages } from '@/lib/supabase/storage'
import { generateCarSlug } from '@/lib/slugify'
import { buildCarFormSchema, formatCarFormErrors } from '@/lib/carFormSchema'
import {
  BODY_TYPES,
  CONDITIONS,
  DEFAULT_CONDITION,
  DEFAULT_FUEL_TYPE,
  DEFAULT_STATE,
  DEFAULT_TRANSMISSION,
  DRIVETRAINS,
  ENGINE_LAYOUTS,
  FUEL_TYPES,
  NIGERIAN_STATES,
  TRANSMISSIONS,
  getYearOptions,
} from '@/lib/carOptions'
import type { Supplier } from '@/lib/supabase/types'
import type { PhotoScanResult } from '@/app/api/admin/scan-photos/route'

interface CarFormProps {
  suppliers: Pick<Supplier, 'id' | 'name' | 'supplier_type'>[]
}

const YEAR_OPTIONS = getYearOptions()

// A new car has no saved photos.
const NO_SAVED_PATHS: ReadonlySet<string> = new Set()

// Long enough that typing "Corolla" one letter at a time fires one request
// rather than seven, short enough that the specs land while the admin is still
// looking at the form.
const SUGGEST_DEBOUNCE_MS = 500

const SCAN_MESSAGES = {
  scanning: 'Reading your photos…',
  filled: 'Filled in from your photos. Check every detail before you post.',
  failed: 'Could not read the car from these photos. Fill in the details below.',
}

const NO_SPECS = { body_type: '', drivetrain: '', engine_layout: '' }

// The route's response schema already confines it to these lists, so this is a
// second line rather than the first: it exists so a schema drift, a stale
// deployment, or a hand-crafted response can never put a value on screen that
// the select couldn't hold. Same rule the form applies everywhere else — an
// enum field takes a value only if it is exactly one of its options.
function specInOptions(options: readonly string[], value: unknown): string {
  return typeof value === 'string' && options.includes(value) ? value : ''
}

export function CarForm({ suppliers: initialSuppliers }: CarFormProps) {
  const router = useRouter()
  const [folderId] = useState(() => crypto.randomUUID())
  const [suppliers, setSuppliers] = useState(initialSuppliers)
  const [supplierId, setSupplierId] = useState('')
  const [customSupplierName, setCustomSupplierName] = useState('')
  const [images, setImages] = useState<PendingImage[]>([])
  const markSaved = useDiscardUnsavedPhotos(images.map((img) => img.storagePath))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [make, setMake] = useState('')
  const [model, setModel] = useState('')
  const [variant, setVariant] = useState('')
  const [trim, setTrim] = useState('')
  const [year, setYear] = useState('')
  const [bodyType, setBodyType] = useState('')
  const [transmission, setTransmission] = useState<string>(DEFAULT_TRANSMISSION)
  const [fuelType, setFuelType] = useState<string>(DEFAULT_FUEL_TYPE)
  const [drivetrain, setDrivetrain] = useState('')
  const [engineLayout, setEngineLayout] = useState('')
  const [condition, setCondition] = useState<string>(DEFAULT_CONDITION)
  const [state, setState] = useState<string>(DEFAULT_STATE)
  // Controlled so the photo scan can write into them. Empty submits as null.
  const [mileage, setMileage] = useState('')
  const [exteriorColour, setExteriorColour] = useState('')
  const [interiorColour, setInteriorColour] = useState('')
  const [keyFeatures, setKeyFeatures] = useState('')
  // Which bottom-bar button is saving, for its label.
  const [submitIntent, setSubmitIntent] = useState<'draft' | 'available' | null>(null)

  const [scanStatus, setScanStatus] = useState<keyof typeof SCAN_MESSAGES | null>(null)

  // Keyed on the paths rather than the `images` array, so choosing a cover
  // photo doesn't fire another scan.
  const photoKey = images.map((image) => image.storagePath).join(',')

  // What the make and model hold when a scan comes back, which may differ from
  // when it was sent.
  const typedCar = useRef({ make, model })
  useEffect(() => {
    typedCar.current = { make, model }
  }, [make, model])

  // The specs the lookup last filled in. A field still holding its value is
  // the lookup's to update; anything else was chosen by the admin or read from
  // the photos, and is left alone.
  const lookedUpSpecs = useRef(NO_SPECS)

  // Looks up likely specs once Make, Model and Year are all present and fills
  // them in. Correcting the car runs it again. The abort guarantees a response
  // for "Camry" can never land after the admin has moved on to "Corolla".
  useEffect(() => {
    const trimmedMake = make.trim()
    const trimmedModel = model.trim()
    const controller = new AbortController()

    function applySpecs(next: typeof NO_SPECS) {
      const previous = lookedUpSpecs.current
      lookedUpSpecs.current = next
      setBodyType((current) => (!current || current === previous.body_type ? next.body_type : current))
      setDrivetrain((current) => (!current || current === previous.drivetrain ? next.drivetrain : current))
      setEngineLayout((current) => (!current || current === previous.engine_layout ? next.engine_layout : current))
    }

    const timer = setTimeout(async () => {
      // An incomplete car, or a failed lookup (429 included), takes back the
      // previous car's specs rather than leaving them on the wrong one.
      if (!trimmedMake || !trimmedModel || !year) {
        applySpecs(NO_SPECS)
        return
      }

      try {
        const res = await fetch('/api/admin/suggest-specs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ make: trimmedMake, model: trimmedModel, variant, trim, year: Number(year) }),
          signal: controller.signal,
        })
        const data = res.ok ? await res.json() : {}
        if (controller.signal.aborted) return

        applySpecs({
          body_type: specInOptions(BODY_TYPES, data.body_type),
          drivetrain: specInOptions(DRIVETRAINS, data.drivetrain),
          engine_layout: specInOptions(ENGINE_LAYOUTS, data.engine_layout),
        })
      } catch {
        if (!controller.signal.aborted) applySpecs(NO_SPECS)
      }
    }, SUGGEST_DEBOUNCE_MS)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [make, model, variant, trim, year])

  // Scans the photos once an upload has settled (ImageUploader only calls
  // onChange after the whole batch) and fills the fields that are still empty.
  // Anything already in a field is left alone.
  useEffect(() => {
    const storagePaths = photoKey ? photoKey.split(',') : []
    const controller = new AbortController()

    const timer = setTimeout(async () => {
      if (storagePaths.length === 0) {
        setScanStatus(null)
        return
      }

      setScanStatus('scanning')
      try {
        const res = await fetch('/api/admin/scan-photos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ storagePaths }),
          signal: controller.signal,
        })
        const scan: Partial<PhotoScanResult> = res.ok ? await res.json() : {}
        if (controller.signal.aborted) return

        const fill = (set: (update: (current: string) => string) => void, value?: string | number | null) => {
          if (value != null) set((current) => current || String(value))
        }

        // If the admin has already typed a different car, the scan's other
        // details would describe the wrong one.
        const agrees = (typed: string, scanned?: string | null) =>
          !typed.trim() || typed.trim().toLowerCase() === scanned?.toLowerCase()
        if (agrees(typedCar.current.make, scan.make) && agrees(typedCar.current.model, scan.model)) {
          fill(setMake, scan.make)
          fill(setModel, scan.model)
          fill(setVariant, scan.variant)
          fill(setTrim, scan.trim)
          fill(setYear, scan.year)
          fill(setBodyType, scan.body_type)
          // A badge in the photos beats the lookup's most likely answer.
          const guess = lookedUpSpecs.current.drivetrain
          if (scan.drivetrain) {
            const seen = scan.drivetrain
            lookedUpSpecs.current = { ...lookedUpSpecs.current, drivetrain: '' }
            setDrivetrain((current) => (!current || current === guess ? seen : current))
          }
        }
        fill(setExteriorColour, scan.exterior_colour)
        fill(setInteriorColour, scan.interior_colour)
        fill(setMileage, scan.mileage_km)
        fill(setKeyFeatures, scan.key_features)

        setScanStatus(Object.values(scan).some((value) => value != null) ? 'filled' : 'failed')
      } catch {
        if (!controller.signal.aborted) setScanStatus('failed')
      }
    }, SUGGEST_DEBOUNCE_MS)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [photoKey])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    // Save draft keeps the car private; Post car publishes it. Reserving and
    // featuring happen from the edit screen once the car exists. Implicit
    // submission (Enter in a field) uses the first button, Save draft, so it
    // can never publish by accident.
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const status: 'draft' | 'available' = submitter?.value === 'available' ? 'available' : 'draft'

    const form = new FormData(e.currentTarget)
    const askingPrice = Number(form.get('asking_price_ngn'))
    const costPriceRaw = form.get('cost_price_ngn')

    if (!supplierId) {
      setError('Select or create a supplier')
      return
    }
    if (supplierId === CUSTOM_SUPPLIER && !customSupplierName.trim()) {
      setError('Enter a supplier name')
      return
    }

    const parsed = buildCarFormSchema().safeParse({
      make,
      model,
      variant,
      trim,
      year,
      body_type: bodyType,
      transmission,
      fuel_type: fuelType,
      drivetrain,
      engine_layout: engineLayout,
      condition,
      state,
    })
    if (!parsed.success) {
      setError(formatCarFormErrors(parsed.error))
      return
    }
    if (!askingPrice) {
      setError('Asking price is required')
      return
    }
    // A draft can be saved before the photos are taken; anything public needs one.
    if (status !== 'draft' && images.length === 0) {
      setError('Add at least one photo to publish')
      return
    }

    setSubmitting(true)
    setSubmitIntent(status)

    try {
      const slug = generateCarSlug(parsed.data)

      const resolvedSupplierId =
        supplierId === CUSTOM_SUPPLIER ? await createOneOffSupplier(customSupplierName) : supplierId

      await createCarWithImages(
        folderId,
        {
          slug,
          supplier_id: resolvedSupplierId,
          make: parsed.data.make,
          model: parsed.data.model,
          variant: parsed.data.variant,
          trim: parsed.data.trim,
          year: parsed.data.year,
          body_type: parsed.data.body_type,
          transmission: parsed.data.transmission,
          fuel_type: parsed.data.fuel_type,
          mileage_km: mileage ? Number(mileage) : null,
          exterior_colour: exteriorColour.trim() || null,
          interior_colour: interiorColour.trim() || null,
          engine_layout: parsed.data.engine_layout,
          drivetrain: parsed.data.drivetrain,
          condition: parsed.data.condition,
          description: (form.get('description') as string) || null,
          key_features: keyFeatures.trim()
            ? keyFeatures.split(',').map((s) => s.trim()).filter(Boolean)
            : undefined,
          location_area: (form.get('location_area') as string) || null,
          state: parsed.data.state,
          registration_plate: (form.get('registration_plate') as string) || null,
          cost_price_ngn: costPriceRaw ? Number(costPriceRaw) : null,
          asking_price_ngn: askingPrice,
          status,
          acquisition_notes: (form.get('acquisition_notes') as string) || null,
        },
        images.map((img, index) => ({
          storage_path: img.storagePath,
          is_cover: img.isCover,
          sort_order: index,
        }))
      )

      markSaved()
      router.push('/admin')
      router.refresh()
    } catch (err) {
      console.error(err)
      setError('Could not save this car. Nothing was created — check the fields and try again.')
    } finally {
      setSubmitting(false)
      setSubmitIntent(null)
    }
  }

  return (
    <form onSubmit={handleSubmit} data-lock-overscroll className={formClass}>
      {/* Phone: a glass top bar. From md up the admin header is the top. */}
      <header className="glass fixed inset-x-0 top-0 z-40 rounded-none border-x-0 border-t-0 pt-[env(safe-area-inset-top)] md:hidden">
        <div className="flex h-[52px] items-center justify-between px-4">
          <Link href="/admin" className="flex h-11 min-w-16 items-center font-body text-[17px] font-medium text-ink">
            Cancel
          </Link>
          <h1 className="font-body text-[17px] font-bold text-ink">New car</h1>
          <span className="min-w-16" aria-hidden="true" />
        </div>
      </header>

      <div
        className={`${formColumnsClass} px-4 pt-[calc(env(safe-area-inset-top)+68px)] md:px-0 md:pt-0 ${bottomBarSpace}`}
      >
        <FormAside
          error={error}
          actions={
            <BottomBar>
              <button type="submit" value="draft" disabled={submitting} className={secondaryButtonClass}>
                {submitIntent === 'draft' ? 'Saving…' : 'Save draft'}
              </button>
              <button type="submit" value="available" disabled={submitting} className={primaryButtonClass}>
                {submitIntent === 'available' ? 'Posting…' : 'Post car'}
              </button>
            </BottomBar>
          }
        >
          <h1 className="hidden font-display text-2xl font-extrabold tracking-display text-ink md:block">Add a car</h1>

          <ImageUploader folderId={folderId} images={images} savedPaths={NO_SAVED_PATHS} onChange={setImages} />

          <p role="status" className="px-1 font-body text-[15px] text-text-muted empty:hidden">
            {scanStatus && SCAN_MESSAGES[scanStatus]}
          </p>
        </FormAside>

        <div className={formFieldsClass}>
          <RowGroup title="Car">
            <MakeModelFields
              make={make}
              model={model}
              variant={variant}
              trim={trim}
              onMakeChange={setMake}
              onModelChange={setModel}
              onVariantChange={setVariant}
              onTrimChange={setTrim}
            />
            <SelectRow label="Year">
              <select name="year" value={year} onChange={(e) => setYear(e.target.value)} required className={rowSelectClass}>
                <option value="">Select</option>
                {YEAR_OPTIONS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </SelectRow>
          </RowGroup>

          <RowGroup title="Price">
            <Row label="Asking price">
              <input
                name="asking_price_ngn"
                type="number"
                inputMode="numeric"
                min={1}
                required
                placeholder="₦ amount"
                className={rowControlClass}
              />
            </Row>
          </RowGroup>

          <RowGroup title="Specs">
            <SelectRow label="Body type">
              <ConstrainedSelect name="body_type" options={BODY_TYPES} value={bodyType} onChange={setBodyType} placeholder="Select" />
            </SelectRow>
            <SelectRow label="Condition">
              <ConstrainedSelect name="condition" options={CONDITIONS} value={condition} onChange={setCondition} placeholder="Select" />
            </SelectRow>
            <SelectRow label="Transmission">
              <ConstrainedSelect
                name="transmission"
                options={TRANSMISSIONS}
                value={transmission}
                onChange={setTransmission}
                placeholder="Select"
              />
            </SelectRow>
            <SelectRow label="Fuel type">
              <ConstrainedSelect name="fuel_type" options={FUEL_TYPES} value={fuelType} onChange={setFuelType} placeholder="Select" />
            </SelectRow>
            <Row label="Mileage">
              <input
                name="mileage_km"
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="km"
                value={mileage}
                onChange={(e) => setMileage(e.target.value)}
                className={rowControlClass}
              />
            </Row>
            <Row label="Exterior">
              <input
                name="exterior_colour"
                placeholder="Colour"
                value={exteriorColour}
                onChange={(e) => setExteriorColour(e.target.value)}
                className={rowControlClass}
              />
            </Row>
            <Row label="Interior">
              <input
                name="interior_colour"
                placeholder="Colour"
                value={interiorColour}
                onChange={(e) => setInteriorColour(e.target.value)}
                className={rowControlClass}
              />
            </Row>
            <SelectRow label="Drivetrain">
              <ConstrainedSelect name="drivetrain" options={DRIVETRAINS} value={drivetrain} onChange={setDrivetrain} placeholder="Select" />
            </SelectRow>
            <SelectRow label="Engine layout">
              <ConstrainedSelect
                name="engine_layout"
                options={ENGINE_LAYOUTS}
                value={engineLayout}
                onChange={setEngineLayout}
                placeholder="Select"
              />
            </SelectRow>
          </RowGroup>

          <RowGroup title="Location">
            <SelectRow label="State">
              <ConstrainedSelect name="state" options={NIGERIAN_STATES} value={state} onChange={setState} placeholder="Select state" />
            </SelectRow>
            <Row label="Area">
              <input name="location_area" placeholder="LGA, never a street" className={rowControlClass} />
            </Row>
          </RowGroup>

          <RowGroup title="Description" footer="Equipment only. Drivetrain, colour, mileage and trim have their own fields above. 4MATIC, xDrive and quattro are AWD.">
            <StackedRow label="Key features">
              <input
                name="key_features"
                value={keyFeatures}
                onChange={(e) => setKeyFeatures(e.target.value)}
                placeholder="Reverse camera, Leather seats, Sunroof"
                className={stackedControlClass}
              />
            </StackedRow>
            <StackedRow label="Description">
              <textarea
                name="description"
                rows={4}
                placeholder="Clean, accident-free unit. Full service history, new tyres and cold AC. Duty fully paid."
                className={stackedControlClass}
              />
            </StackedRow>
          </RowGroup>

          <RowGroup title="Only you see this" locked footer="Supplier and cost price never appear on the public site.">
            <SupplierPicker
              suppliers={suppliers}
              value={supplierId}
              onChange={setSupplierId}
              onSupplierCreated={(s) => setSuppliers((prev) => [...prev, s])}
              customName={customSupplierName}
              onCustomNameChange={setCustomSupplierName}
            />
            <Row label="Cost price">
              <input name="cost_price_ngn" type="number" inputMode="numeric" min={0} placeholder="₦ amount" className={rowControlClass} />
            </Row>
            <Row label="Plate">
              <input name="registration_plate" autoCapitalize="characters" autoCorrect="off" placeholder="Optional" className={rowControlClass} />
            </Row>
            <StackedRow label="Acquisition notes">
              <textarea name="acquisition_notes" rows={2} className={stackedControlClass} />
            </StackedRow>
          </RowGroup>

          <div className="lg:hidden">
            <FormError message={error} />
          </div>
        </div>
      </div>
    </form>
  )
}
