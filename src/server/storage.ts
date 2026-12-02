import type { R2Bucket } from '@cloudflare/workers-types'
import type { Member } from '../shared/models.ts'

export type Availability = Pick<Member, 'zone' | 'hours' | 'updatedAt'>
export type AvailabilityData = Record<string, Availability>

const objectKey = 'availability.json'

export async function readAvailability (bucket: R2Bucket): Promise<AvailabilityData> {
  const object = await bucket.get(objectKey)

  // A new bucket starts empty; the first successful write creates the JSON object.
  return object ? object.json<AvailabilityData>() : {}
}

export async function writeAvailability (bucket: R2Bucket, memberId: string, value: Availability): Promise<void> {
  // Re-read after conflicts so updates to different members cannot overwrite each other.
  for (let attempt = 0; attempt < 5; attempt++) {
    const object = await bucket.get(objectKey)
    const availability = object ? await object.json<AvailabilityData>() : {}
    availability[memberId] = value

    // Both replacement and first creation must be conditional on the state we read.
    const saved = await bucket.put(objectKey, JSON.stringify(availability), {
      onlyIf: object ? { etagMatches: object.etag } : { etagDoesNotMatch: '*' },
      httpMetadata: { contentType: 'application/json' }
    })
    if (saved) {
      return
    }
  }

  throw new Error('Availability changed too often. Please retry the save.')
}
