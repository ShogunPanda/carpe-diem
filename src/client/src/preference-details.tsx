import type { Group, Member, scoreDay } from '../../shared/models.ts'
import { heading, rating, subheading, table, tableFrame } from './styling.tsx'

interface PreferenceDetailsProps {
  groups: Group[]
  members: Member[]
  slots: ReturnType<typeof scoreDay>
  date: string
}

export function PreferenceDetails ({ groups, members, slots, date }: PreferenceDetailsProps) {
  const indices = new Map(members.map((member, index) => [member.id, index]))
  return (
    <section>
      <h3 className={heading}>Details</h3>
      {groups.map(group => (
        <section key={group.name} className="not-last:pb-6">
          <h4 className={subheading}>{group.name}</h4>
          <div className={tableFrame}>
            <table data-cards="false" className={table} aria-label={`${group.name} preferences`}>
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  {slots.map(slot => (
                    <th key={slot.start} scope="col">
                      {slot.time}
                      {slot.date !== date && <small> {slot.date > date ? '+1' : '−1'}</small>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {group.memberIds.map(id => {
                  const index = indices.get(id)!
                  const member = members[index]!
                  const updated = member.updatedAt
                    ? Temporal.Instant.from(member.updatedAt).toZonedDateTimeISO(member.zone).toPlainDate().toString()
                    : null
                  return (
                    <tr key={id}>
                      <th scope="row">
                        {member.name}
                        <small className="block text-[0.625rem] font-normal text-neutral-800" title="Last updated">
                          {updated ? <time dateTime={updated}>{updated}</time> : 'Not yet updated'}
                        </small>
                      </th>
                      {slots.map(slot => {
                        const vote = slot.votes[index]
                        return (
                          <td key={slot.start}>
                            <span
                              className={`inline-block min-w-8 rounded-md px-2 py-1 font-(family-name:--font-ibm-plex-mono) ${rating(vote ?? null)}`}
                            >
                              {vote ?? '—'}
                            </span>
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </section>
  )
}
