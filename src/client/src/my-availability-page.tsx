import Select from '#ui/Common/Select'
import type { Member, Vote } from '../../shared/models.ts'
import { controls, grid, heading, rating, subheading } from './styling.tsx'
import { TimeZonePicker } from './timezone-picker.tsx'

const labels = ['Impossible', 'Bad', 'Inconvenient', 'Tolerable', 'Good', 'Perfect']
const votes = [
  ...labels.map((label, i) => ({ value: String(i), label: `${i} · ${label}` })),
  { value: '?', label: '? · Unknown' },
  { value: 'empty', label: '— · No response' }
]

function hourLabel (hour: number) {
  return `${String(hour % 24).padStart(2, '0')}:00`
}

interface MyAvailabilityProps {
  recurringDay: string
  member: Member
  onChange: (member: Member) => void
}

export function MyAvailabilityPage ({ recurringDay, member, onChange }: MyAvailabilityProps) {
  function changeVote (hour: number, value: string) {
    const vote: Vote = value === 'empty' ? null : value === '?' ? '?' : Number(value)
    onChange({ ...member, hours: member.hours.map((old, i) => (i === hour ? vote : old)) })
  }

  // eslint-disable-next-line @stylistic/multiline-ternary
  const lastUpdate = member.updatedAt ? (
    <time dateTime={member.updatedAt}>
      {new Date(member.updatedAt).toLocaleDateString('en', { dateStyle: 'long', timeZone: member.zone })}
    </time>
  ) : (
    'Not yet updated'
  )

  return (
    <article>
      <h2 className={heading}>
        {member.name} availability for {recurringDay}
      </h2>
      <h3 className="text-sm text-neutral-800">Last updated: {lastUpdate}</h3>

      <section className={controls}>
        <TimeZonePicker
          id="personal-zone"
          value={member.zone}
          date={Temporal.Now.plainDateISO('UTC').toString()}
          onChange={zone => onChange({ ...member, zone })}
        />
      </section>

      <div className={grid}>
        {member.hours.map((vote, hour) => (
          <div
            key={hour}
            className={`grid min-w-0 grid-cols-1 gap-1 rounded-lg border border-neutral-300 p-2 sm:p-4 ${rating(vote)}`}
          >
            <strong className="font-(family-name:--font-ibm-plex-mono)">
              {hourLabel(hour)} - {hourLabel(hour + 1)}
              {hour === 23 ? ' +1' : ''}
            </strong>
            <Select
              inline
              loading={false}
              className="w-full min-w-0 [&_button]:min-w-0! [&_button]:font-normal! [&_button>span]:min-w-0 [&_button>span>span]:block! [&_button>span>span]:truncate [&_svg]:shrink-0"
              dropdownClassName="w-(--radix-select-trigger-width) max-w-full max-h-(--radix-select-content-available-height)! overscroll-contain [&_[role=option]]:font-normal!"
              ariaLabel={`Availability at ${hourLabel(hour)}`}
              values={votes}
              value={String(vote ?? 'empty')}
              onChange={value => changeVote(hour, value)}
            />
          </div>
        ))}
      </div>

      <section aria-label="Availability legend" className="mt-12">
        <h3 className={subheading}>Voting guide</h3>
        <p>
          Rate meeting starts in your local time. Each vote covers starts within that hour. Changing your zone keeps
          your local hours.
        </p>

        <ul
          role="list"
          className={`${grid} mt-4 list-none px-0! [&>li]:mt-0! [&>li]:list-none [&>li]:rounded-md [&>li]:px-3 [&>li]:py-1 [&>li]:text-sm`}
        >
          {labels.map((text, i) => (
            <li key={text} className={rating(i)}>
              {i} · {text}
            </li>
          ))}
          <li className={rating('?')}>? · Unknown</li>
          <li className={rating(null)}>— · No response</li>
        </ul>
      </section>
    </article>
  )
}
