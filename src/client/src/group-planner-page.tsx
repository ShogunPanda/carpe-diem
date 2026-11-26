import { useState } from 'react'
import type { Group, Member } from '../../shared/models.ts'
import { scoreDay, weekdays } from '../../shared/models.ts'
import { PreferenceDetails } from './preference-details.tsx'
import { controls, field, heading, table, tableFrame } from './styling.tsx'
import { TimeZonePicker } from './timezone-picker.tsx'

interface GroupPlannerProps {
  defaultZone: string
  recurringDay: string
  members: Member[]
  groups: Group[]
}

function meetingDateLabel (date: string) {
  const day = Temporal.PlainDate.from(date)
  const suffix = { one: 'st', two: 'nd', few: 'rd', other: 'th', zero: 'th', many: 'th' }[
    new Intl.PluralRules('en', { type: 'ordinal' }).select(day.day)
  ]
  return `${day.toLocaleString('en-US', { month: 'long' })} ${day.day}${suffix}, ${day.year}`
}

export function GroupPlannerPage ({ recurringDay, members, groups, defaultZone }: GroupPlannerProps) {
  const weekday = weekdays.indexOf(recurringDay) + 1
  const today = Temporal.Now.plainDateISO('UTC')
  const [displayZone, setZone] = useState<string>()
  const zone = displayZone ?? defaultZone
  const [date, setDate] = useState(() => today.add({ days: (weekday - today.dayOfWeek + 7) % 7 }).toString())
  // January 1 of year 1 was a Monday. Anchor the weekly step without excluding past meetings.
  const firstDate = `0001-01-0${weekday}`
  const slots = date ? scoreDay(date, zone, members) : []
  const rows = [...slots].sort((a, b) => b.total - a.total || a.start - b.start || a.unavailable - b.unavailable)
  const best = rows[0]?.total ?? 0

  return (
    <>
      <h2 className={heading}>Find good time to meet</h2>

      <p>Compare recurring preferences for each possible meeting start. Higher totals mean a better fit.</p>
      <section className={controls}>
        <label className="grid gap-1 text-sm font-semibold">
          Date (UTC)
          <input
            className={field}
            type="date"
            value={date}
            min={firstDate}
            step={7}
            aria-describedby="meeting-weekday"
            onChange={e => {
              const input = e.currentTarget
              if (
                !input.value ||
                (input.validity.valid && Temporal.PlainDate.from(input.value).dayOfWeek === weekday)
              ) {
                setDate(input.value)
              }
            }}
          />
          <small id="meeting-weekday">{recurringDay} only</small>
        </label>
        <TimeZonePicker id="planner-zone" date={date || today.toString()} value={zone} onChange={setZone} />
      </section>
      {!date && <p>Choose a date to see results.</p>}
      {rows.length > 0 && (
        <section>
          <h2 className={heading}>
            {recurringDay} <time dateTime={date}>{meetingDateLabel(date)}</time>
          </h2>
          <div className={tableFrame}>
            <table data-cards="false" className={table}>
              <thead>
                <tr>
                  <th>Start</th>
                  <th aria-sort="descending">Score</th>
                  <th>Unavailable</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr
                    key={row.time + row.offset}
                    className={best > 0 && row.total === best ? 'bg-(--color-brand-100)' : ''}
                  >
                    <th>
                      {row.time}
                      {row.date !== date && <small> {row.date > date ? '+1' : '−1'}</small>}
                    </th>
                    <td>
                      <b>{row.total}</b>
                    </td>
                    <td>{row.unavailable}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {date && <PreferenceDetails groups={groups} members={members} slots={slots} date={date} />}
    </>
  )
}
