import type { Vote } from '../../shared/models.ts'

// Tailwind exports
export const heading = 'mt-6 mb-3 text-2xl font-semibold'
export const subheading = 'mt-4 mb-2 text-lg font-semibold'
export const controls = 'my-4 flex flex-wrap items-start gap-3 rounded-lg border border-neutral-300 bg-neutral-100 p-4'
export const grid = 'grid grid-cols-2 @[600px]:grid-cols-4 gap-2'
export const field =
  'rounded-md border border-neutral-400 bg-white px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-(color:--color-brand-600)'
export const tableFrame = 'overflow-x-auto rounded-lg border border-neutral-300'
export const table =
  'w-full whitespace-nowrap text-center text-sm mb-0! border-0! [&_thead]:bg-neutral-100 [&_th]:px-3 [&_td]:px-3 [&_th]:py-2 [&_td]:py-2 [&_tr]:border-b [&_tr]:border-neutral-200 [&>tbody>tr:last-child]:border-b-0! [&>tbody>tr:last-child>*]:border-b-0!'

const ratings = [
  'bg-(--color-danger-300)',
  'bg-(--color-warning-200)',
  'bg-(--color-warning-100)',
  'bg-(--color-brand-100)',
  'bg-(--color-brand-200)',
  'bg-(--color-brand-300)'
]

export function rating (vote: Vote) {
  return typeof vote === 'number' ? ratings[vote] : vote === '?' ? 'bg-(--color-accent1-200)' : 'bg-neutral-200'
}
