/**
 * A photograph from `public/images`, exported by width as `<name>-<width>.avif` and `.webp`.
 * `widths` lists them smallest first; `sizes` says how wide it is drawn.
 */
export function Photo({
  name,
  widths,
  alt,
  sizes = '100vw',
  priority = false,
}: {
  name: string
  widths: number[]
  alt: string
  sizes?: string
  priority?: boolean
}) {
  const set = (ext: string) => widths.map((w) => `/images/${name}-${w}.${ext} ${w}w`).join(', ')
  const largest = widths[widths.length - 1]
  return (
    <picture>
      <source type="image/avif" srcSet={set('avif')} sizes={sizes} />
      <source type="image/webp" srcSet={set('webp')} sizes={sizes} />
      <img
        src={`/images/${name}-${largest}.webp`}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
      />
    </picture>
  )
}
