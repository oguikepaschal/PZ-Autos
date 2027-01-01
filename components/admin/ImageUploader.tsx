'use client'

import { useRef, useState } from 'react'
import { AlertCircle, Plus, X, Star } from 'lucide-react'
import { uploadCarImage, PhotoProcessingError } from '@/lib/supabase/storage'
import { removeCarImageFiles } from '@/app/admin/actions'
import { cn } from '@/lib/utils'

export interface PendingImage {
  storagePath: string
  previewUrl: string
  isCover: boolean
}

interface ImageUploaderProps {
  folderId: string
  images: PendingImage[]
  // Paths that already have a car_images row. Removing one of these only drops
  // it from the form; the edit form deletes its row and file on save.
  savedPaths: ReadonlySet<string>
  onChange: (images: PendingImage[]) => void
  // Controls laid over the large cover photo.
  coverOverlay?: React.ReactNode
  // Below md the cover runs edge to edge and the rest of the section is inset.
  bleed?: boolean
}

function processingMessage(positions: number[]): string {
  if (positions.length === 1) {
    return `Photo ${positions[0]} could not be processed. Try that photo again or export it as JPEG.`
  }
  const list = `${positions.slice(0, -1).join(', ')} and ${positions[positions.length - 1]}`
  return `Photos ${list} could not be processed. Try those photos again or export them as JPEG.`
}

export function ImageUploader({ folderId, images, savedPaths, onChange, coverOverlay, bleed }: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    setUploading(true)
    setError(null)

    // Each photo is handled on its own so one bad photo never blocks the
    // rest. Failed photos are reported by position in the selection — iOS
    // often renames picked photos to a generic name, so filenames don't help.
    const uploaded: PendingImage[] = []
    const unprocessable: number[] = []
    let uploadFailed = false
    const selected = Array.from(files)
    for (const [index, file] of selected.entries()) {
      try {
        const { storagePath, previewUrl } = await uploadCarImage(folderId, file)
        uploaded.push({ storagePath, previewUrl, isCover: false })
      } catch (err) {
        if (err instanceof PhotoProcessingError) unprocessable.push(index + 1)
        else uploadFailed = true
      }
    }

    if (uploaded.length > 0) {
      const next = [...images, ...uploaded]
      // First photo ever uploaded defaults to cover so a car is never left
      // without one.
      if (!next.some((img) => img.isCover)) {
        next[0] = { ...next[0]!, isCover: true }
      }
      onChange(next)
    }

    const messages: string[] = []
    if (unprocessable.length > 0) messages.push(processingMessage(unprocessable))
    if (uploadFailed) messages.push('Some photos failed to upload. Try again.')
    setError(messages.length > 0 ? messages.join(' ') : null)

    setUploading(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  async function handleRemove(index: number) {
    const target = images[index]
    if (!target) return
    const next = images.filter((_, i) => i !== index)
    if (target.isCover && next.length > 0) next[0] = { ...next[0]!, isCover: true }
    onChange(next)
    // A photo uploaded in this session has no row, so nothing else will clean
    // its file up. A saved one keeps its file until the row is deleted.
    if (!savedPaths.has(target.storagePath)) {
      void removeCarImageFiles([target.storagePath])
    }
  }

  function handleSetCover(index: number) {
    onChange(images.map((img, i) => ({ ...img, isCover: i === index })))
  }

  const coverIndex = Math.max(0, images.findIndex((img) => img.isCover))
  const cover = images[coverIndex]
  const coverShape = cn('relative aspect-[4/3] w-full lg:max-h-[48svh]', bleed ? 'md:rounded-2xl' : 'rounded-2xl')
  const inset = bleed && 'px-4 md:px-0'

  return (
    <section className="flex flex-col gap-2">
      <div className="relative">
        {cover ? (
          <div className={cn(coverShape, 'overflow-hidden bg-fill')}>
            {/* Contained, never cropped: the whole car shows whatever the photo's shape. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cover.previewUrl} alt="Cover photo" className="size-full object-contain" />
            <span className="glass absolute bottom-4 left-4 rounded-full px-2.5 py-1 font-body text-xs font-semibold text-ink">
              Cover
            </span>
            <button
              type="button"
              onClick={() => handleRemove(coverIndex)}
              aria-label="Remove cover photo"
              className="glass absolute right-4 bottom-4 flex size-11 items-center justify-center rounded-full text-ink"
            >
              <X size={18} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className={cn(
              coverShape,
              'flex flex-col items-center justify-center gap-1 border-[1.5px] border-dashed border-ink-3 font-body text-[15px] font-semibold text-ink disabled:opacity-60'
            )}
          >
            <Plus size={28} strokeWidth={2} aria-hidden="true" />
            {uploading ? 'Uploading…' : 'Add photos'}
          </button>
        )}
        {coverOverlay}
      </div>

      {cover && (
        <div className={cn('flex flex-col gap-2', inset)}>
          <div className="flex items-center justify-between gap-3 pl-1">
            <h2 className="font-body text-[13px] font-semibold uppercase tracking-[0.06em] text-text-muted">
              Photos · {images.length}
            </h2>
            {/* Up here so it stays in view however many photos there are. */}
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="flex h-11 items-center gap-1.5 rounded-full bg-fill px-4 font-body text-sm font-semibold text-ink disabled:opacity-60"
            >
              <Plus size={18} strokeWidth={2} aria-hidden="true" />
              {uploading ? 'Uploading…' : 'Add photos'}
            </button>
          </div>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {images.map((image, index) =>
              index === coverIndex ? null : (
                <li key={image.storagePath} className="relative aspect-square overflow-hidden rounded-[14px] bg-fill">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image.previewUrl} alt={`Photo ${index + 1}`} className="size-full object-cover" />
                  {/* Each 44px button is the hit area; the glass circle is the visual. */}
                  <button
                    type="button"
                    onClick={() => handleRemove(index)}
                    aria-label={`Remove photo ${index + 1}`}
                    className="absolute top-0 left-0 flex size-11 items-center justify-center"
                  >
                    <span className="glass flex size-7 items-center justify-center rounded-full text-ink">
                      <X size={14} strokeWidth={2.2} aria-hidden="true" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetCover(index)}
                    aria-label={`Set photo ${index + 1} as cover`}
                    className="absolute top-0 right-0 flex size-11 items-center justify-center"
                  >
                    <span className="glass flex size-7 items-center justify-center rounded-full">
                      <Star size={15} strokeWidth={1.8} aria-hidden="true" className="text-ink" />
                    </span>
                  </button>
                </li>
              )
            )}
          </ul>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
      {error && (
        <p role="alert" className={cn('flex items-start gap-2 px-1 font-body text-[15px] font-semibold text-signal-red', bleed && 'mx-4 md:mx-0')}>
          <AlertCircle size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}
      <p className={cn('px-1 font-body text-[13px] leading-snug text-text-muted', bleed && 'mx-4 md:mx-0')}>
        Tap a star to choose the cover. Photos are compressed and location data is removed on upload.
      </p>
    </section>
  )
}
