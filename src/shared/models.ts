export const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export interface User {
  id: string
  name: string
  email: string
}

export interface Group {
  name: string
  memberIds: string[]
}

export type Vote = number | '?' | null

export interface Member extends User {
  zone: string
  hours: Vote[]
  updatedAt?: string
}

export interface PlannerConfig {
  currentMemberId: string
  recurringDay: string
  groups: Group[]
  members: Member[]
}

export function scoreDay (date: string, zone: string, members: Member[]) {
  const day = Temporal.PlainDate.from(date)
  const end = day.add({ days: 1 }).toZonedDateTime('UTC')
  const slots = []

  // Keep the meeting's UTC day fixed when viewing it from another time zone.
  for (
    let start = day.toZonedDateTime('UTC');
    start.epochMilliseconds < end.epochMilliseconds;
    start = start.add({ hours: 1 })
  ) {
    const votes = members.map(member => {
      const local = start.withTimeZone(member.zone)
      return member.hours[local.hour] ?? null
    })
    const total = votes.reduce<number>((sum, vote) => sum + (typeof vote === 'number' ? vote : 0), 0)
    const local = start.withTimeZone(zone)
    slots.push({
      start: start.epochMilliseconds,
      unavailable: votes.filter(vote => vote === 0).length,
      date: local.toPlainDate().toString(),
      time: local.toPlainTime().toString({ smallestUnit: 'minute' }),
      offset: local.offset,
      votes,
      total
    })
  }
  return slots
}
