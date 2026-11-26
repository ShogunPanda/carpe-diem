import { useMemo } from 'react'
import Select from 'react-select'
import { field } from './styling.tsx'

interface TimeZonePickerProps {
  id: string
  date: string
  value: string
  onChange: (zone: string) => void
}

const zones = [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone'), 'Asia/Kolkata'])].sort()

export function useZoneOptions (date: string) {
  return useMemo(() => {
    const instant = Temporal.Instant.from(`${date}T12:00:00Z`)
    return zones.map(value => ({
      value,
      label: `${value.replaceAll('_', ' ')} (UTC${instant.toZonedDateTimeISO(value).offset})`
    }))
  }, [date])
}

export function TimeZonePicker ({ id, date, value, onChange }: TimeZonePickerProps) {
  const options = useZoneOptions(date)
  return (
    <div className="grid w-full max-w-sm gap-1">
      <label className="text-sm font-semibold" htmlFor={id}>
        Time zone
      </label>
      <Select
        className="font-normal"
        inputId={id}
        menuPlacement="auto"
        menuShouldScrollIntoView={false}
        options={options}
        value={options.find(option => option.value === value)}
        onChange={option => {
          if (option && option.value !== value) {
            onChange(option.value)
          }
        }}
        noOptionsMessage={() => 'No matching time zones'}
        unstyled
        classNames={{
          control: () => field,
          menu: () => 'mt-1 rounded-md border border-neutral-300 bg-white p-1 shadow-lg',
          option: state =>
            `rounded px-3 py-2 text-sm ${state.isSelected ? 'bg-(--color-brand-700) text-white' : state.isFocused ? 'bg-neutral-100' : ''}`,
          noOptionsMessage: () => 'p-3 text-sm text-neutral-800'
        }}
      />
    </div>
  )
}
