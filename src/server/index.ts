import type { R2Bucket } from '@cloudflare/workers-types'
import configText from '../../config.yml?raw'
import type { Member, User } from '../shared/models.ts'
import type { Config } from './configuration.ts'
import { readConfig, signToken, verifyToken } from './configuration.ts'
import type { Availability } from './storage.ts'
import { readAvailability, writeAvailability } from './storage.ts'

export interface Env {
  JWT_SECRET_KEY: string
  AVAILABILITY_BUCKET: R2Bucket
}

interface HandlerContext {
  request: Request
  env: Env
  config: Config
  member: User
}

const cookieName = '__Host-carpe-diem'
const cookieAttributes = 'Path=/; HttpOnly; Secure; SameSite=Lax'
const responseHeaders = {
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff'
}

function errorResponse (status: number, error: string) {
  return Response.json({ error }, { status, headers: responseHeaders })
}

function sessionToken (request: Request) {
  // An explicit Authorization header must not fall back to a cookie if malformed.
  const authorization = request.headers.get('authorization')
  if (authorization !== null) {
    return /^Bearer ([^\s]+)$/i.exec(authorization)?.[1]
  }

  return request.headers
    .get('cookie')
    ?.split(';')
    .map(part => part.trim())
    .find(part => part.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1)
}

async function parseAvailability (request: Request): Promise<Availability | Response> {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return errorResponse(415, 'Expected application/json.')
  }

  // Bound streamed bodies as well as requests that declare Content-Length.
  const reader = request.body?.getReader()
  if (!reader) {
    return errorResponse(400, 'Expected a JSON body.')
  }

  const decoder = new TextDecoder()
  let text = ''
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }

      size += value.byteLength
      if (size > 8192) {
        await reader.cancel()
        return errorResponse(413, 'Request body is too large.')
      }

      text += decoder.decode(value, { stream: true })
    }

    text += decoder.decode()
  } finally {
    reader.releaseLock()
  }

  // Validate the JSON structure and votes before checking the time zone.
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return errorResponse(400, 'Invalid JSON body.')
  }

  if (typeof data !== 'object' || data === null || !('zone' in data) || !('hours' in data)) {
    return errorResponse(400, 'Expected zone and 24 hourly preferences.')
  }

  const { zone, hours } = data
  if (
    typeof zone !== 'string' ||
    !zone ||
    !Array.isArray(hours) ||
    hours.length !== 24 ||
    !hours.every(vote => vote === null || vote === '?' || (Number.isInteger(vote) && vote >= 0 && vote <= 5))
  ) {
    return errorResponse(400, 'Expected a time zone and 24 hourly preferences between 0 and 5, null or "?".')
  }

  try {
    Intl.DateTimeFormat('en', { timeZone: zone })
  } catch {
    return errorResponse(400, 'Invalid time zone.')
  }

  return { zone, hours }
}

async function loginHandler ({ member, env }: HandlerContext) {
  // Exchange the short-lived login credential for a session-only token.
  const session = await signToken(member.id, 'session', env.JWT_SECRET_KEY)

  return new Response(null, {
    status: 303,
    headers: {
      ...responseHeaders,
      location: '/',
      'set-cookie': `${cookieName}=${session}; ${cookieAttributes}; Max-Age=86400`
    }
  })
}

function logoutHandler () {
  return new Response(null, {
    status: 204,
    headers: { ...responseHeaders, 'set-cookie': `${cookieName}=; ${cookieAttributes}; Max-Age=0` }
  })
}

async function configHandler ({ member, config, env }: HandlerContext) {
  // Fetch one snapshot for the whole roster instead of reading R2 once per member.
  const availability = await readAvailability(env.AVAILABILITY_BUCKET)
  const members: Member[] = config.users.map(user => ({
    ...user,
    ...(availability[user.id] ?? { zone: 'UTC', hours: Array(24).fill(null) })
  }))

  return Response.json(
    {
      currentMemberId: member.id,
      recurringDay: config.recurringDay,
      groups: config.groups,
      members
    },
    { headers: responseHeaders }
  )
}

async function availabilityHandler ({ request, member, env }: HandlerContext) {
  const value = await parseAvailability(request)
  if (value instanceof Response) {
    return value
  }

  // Use the authenticated identity, never an identity supplied in the request body.
  const availability = { ...value, updatedAt: new Date().toISOString() }
  await writeAvailability(env.AVAILABILITY_BUCKET, member.id, availability)

  return Response.json({ ...member, ...availability }, { headers: responseHeaders })
}

const config = readConfig(configText)

export default {
  async fetch (request: Request, env: Env) {
    try {
      // Resolve the handler and allowed method before checking credentials.
      const url = new URL(request.url)
      let method: string
      let handler: (context: HandlerContext) => Response | Promise<Response>

      switch (url.pathname) {
        case '/login':
          method = 'GET'
          handler = loginHandler
          break
        case '/logout':
          method = 'POST'
          handler = logoutHandler
          break
        case '/config':
          method = 'GET'
          handler = configHandler
          break
        case '/availability':
          method = 'POST'
          handler = availabilityHandler
          break
        default:
          return errorResponse(404, 'Not found.')
      }

      if (request.method !== method) {
        const response = errorResponse(405, 'Method not allowed.')
        response.headers.set('allow', method)
        return response
      }

      if (!env.JWT_SECRET_KEY?.trim()) {
        return errorResponse(503, 'Authentication is not configured.')
      }

      // Login links and session credentials must never be interchangeable.
      const token = url.pathname === '/login' ? url.searchParams.get('token') : sessionToken(request)
      let memberId: string | undefined
      if (token) {
        try {
          memberId = await verifyToken(token, url.pathname === '/login' ? 'login' : 'session', env.JWT_SECRET_KEY)
        } catch {
          // Do not expose tokens or verification details in responses.
        }
      }

      // The token subject must still belong to the configured roster.
      const member = config.users.find(user => user.id === memberId)
      if (!member) {
        const response = errorResponse(
          401,
          url.pathname === '/login' ? 'Invalid or expired login link.' : 'Unauthorized.'
        )
        response.headers.set('www-authenticate', 'Bearer')
        return response
      }

      const response = await handler({ request, env, config, member })
      return response
    } catch {
      // Keep unexpected failures generic and never log authentication material.
      return errorResponse(500, 'Could not process the request.')
    }
  }
}
