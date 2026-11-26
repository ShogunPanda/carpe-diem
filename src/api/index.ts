import { createSigner, createVerifier } from 'fast-jwt'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { parse } from 'yaml'
import type { Group, Member, User } from '../shared/models.ts'
import { weekdays } from '../shared/models.ts'

interface Config {
  baseUrl: string
  recurringDay: string
  users: User[]
  groups: Group[]
}

function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readConfig(text: string): Config {
  const data: unknown = parse(text)
  if (!isMapping(data) || typeof data.recurringDay !== 'string' || !weekdays.includes(data.recurringDay)) {
    throw new Error('Set recurringDay to an English weekday name.')
  }
  if (!isMapping(data.groups)) {
    throw new Error('Set groups to a mapping of group names to users.')
  }
  if (typeof data.baseUrl !== 'string') {
    throw new Error('Set baseUrl in config.yml.')
  }

  // Count a participant only once when they belong to several groups.
  const users = new Map<string, User>()
  const groups: Group[] = []
  for (const [group, entries] of Object.entries(data.groups)) {
    if (!isMapping(entries)) {
      throw new Error(`Expected a user-to-email mapping in ${group}.`)
    }

    const memberIds = new Set<string>()
    for (const [name, email] of Object.entries(entries)) {
      if (!name.trim() || typeof email !== 'string' || (email !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        throw new Error(`Invalid user or email in ${group}.`)
      }

      const id = email ? `email:${email.toLowerCase()}` : `name:${name.trim().toLowerCase()}`
      users.set(id, { id, name, email })
      memberIds.add(id)
    }
    groups.push({ name: group, memberIds: [...memberIds] })
  }

  if (!users.size) {
    throw new Error('Configure at least one user.')
  }
  return { baseUrl: data.baseUrl, recurringDay: data.recurringDay, users: [...users.values()], groups }
}

function readTokenFromCookie(request: FastifyRequest) {
  return request.headers.cookie
    ?.split(';')
    .map(part => part.trim())
    .find(part => part.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1)
}

type Availability = Pick<Member, 'zone' | 'hours'>

interface AvailabilityRoute {
  Body: Availability
}

function signingKey() {
  const secret = process.env.JWT_SECRET_KEY
  if (!secret?.trim()) {
    throw new Error('JWT_SECRET_KEY is required.')
  }
  return secret
}

const configUrl = new URL('../../config.yml', import.meta.url)
const cookieName = '__Host-carpe-diem'
const cookieAttributes = 'Path=/; HttpOnly; Secure; SameSite=Lax'

export async function createLoginLink(username: string) {
  const { users, baseUrl } = readConfig(await readFile(configUrl, 'utf8'))
  const production = process.env.NODE_ENV === 'production'
  const url = new URL('/login', production ? baseUrl : 'http://localhost:5173')
  if (production && url.protocol !== 'https:') {
    throw new Error('baseUrl must use HTTPS in production.')
  }

  const matches = users.filter(user => user.name.toLowerCase() === username.toLowerCase())
  if (matches.length !== 1) {
    throw new Error('Expected one configured member with that username.')
  }

  const token = createSigner({ key: signingKey(), algorithm: 'HS256', aud: 'login', expiresIn: '10m' })({
    sub: matches[0]!.id
  })
  url.searchParams.set('token', token)
  return { token, url: url.href }
}

interface LoginRoute {
  Querystring: { token?: string }
}

function openAvailabilityDatabase (app: FastifyInstance) {
  const db = new DatabaseSync(process.env.AVAILABILITY_DB ?? new URL('../../availability.sqlite', import.meta.url))
  app.addHook('onClose', async () => db.close())

  db.exec(`CREATE TABLE IF NOT EXISTS availability (
    username TEXT PRIMARY KEY COLLATE NOCASE, zone TEXT NOT NULL, hours TEXT NOT NULL, updated_at TEXT NOT NULL
  )`)

  const lookup = db.prepare('SELECT zone, hours, updated_at FROM availability WHERE username = ?')
  const save = db.prepare(`INSERT INTO availability (username, zone, hours, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(username) DO UPDATE SET zone = excluded.zone, hours = excluded.hours, updated_at = excluded.updated_at`)

  return { lookup, save }
}

export default async function api (app: FastifyInstance) {
  const key = signingKey()
  const verifier = (allowedAud: string) =>
    createVerifier({ key, algorithms: ['HS256'], requiredClaims: ['sub', 'exp', 'aud'], allowedAud })
  const verifySession = verifier('session')
  const verifyLogin = verifier('login')
  const signSession = createSigner({ key, algorithm: 'HS256', aud: 'session', expiresIn: '24h' })

  const { users, groups, recurringDay } = readConfig(await readFile(configUrl, 'utf8'))
  const members = new Map(users.map(user => [user.id, user]))

  const { lookup, save } = openAvailabilityDatabase(app)

  app.decorateRequest('memberId', '')
  app.addHook('onRequest', async (request, reply) => {
    reply.header('cache-control', 'no-store')
    if (request.routeOptions.url === '/login' && request.method === 'GET') {
      return
    }

    const token = request.headers.authorization
      ? /^Bearer ([^\s]+)$/i.exec(request.headers.authorization)?.[1]
      : readTokenFromCookie(request)
    let memberId: string | undefined
    if (token) {
      try {
        memberId = verifySession(token).sub
      } catch {
        // All invalid credentials receive the same challenge.
      }
    }
    if (!memberId || !members.has(memberId)) {
      return reply.code(401).header('www-authenticate', 'Bearer').send({ error: 'Unauthorized.' })
    }
    request.setDecorator('memberId', memberId)

    const path = request.url.split('?')[0]
    const method = path === '/config' ? 'GET' : path === '/availability' ? 'POST' : undefined
    if (method && request.method !== method) {
      return reply.code(405).header('allow', method).send({ error: 'Method not allowed.' })
    }
    if (method === 'POST' && request.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
      return reply.code(415).send({ error: 'Expected application/json.' })
    }
  })

  app.get<LoginRoute>('/login', async (request, reply) => {
    reply.header('referrer-policy', 'no-referrer')
    let id: string | undefined
    try {
      if (typeof request.query.token === 'string') {
        id = verifyLogin(request.query.token).sub
      }
    } catch {
      // Do not include the token or verification details in the response.
    }
    if (!id || !members.has(id)) {
      return reply.code(401).send({ error: 'Invalid or expired login link.' })
    }

    reply.header('set-cookie', `${cookieName}=${signSession({ sub: id })}; ${cookieAttributes}; Max-Age=86400`)
    return reply.redirect('/', 303)
  })

  app.post('/logout', async (_request, reply) => {
    return reply.header('set-cookie', `${cookieName}=; ${cookieAttributes}; Max-Age=0`).code(204).send()
  })

  app.get('/config', async request => ({
    currentMemberId: request.getDecorator<string>('memberId'),
    recurringDay,
    groups,
    members: users.map((user): Member => {
      const row = lookup.get(user.name)
      return row
        ? { ...user, zone: String(row.zone), hours: JSON.parse(String(row.hours)), updatedAt: String(row.updated_at) }
        : { ...user, zone: 'UTC', hours: Array(24).fill(null) }
    })
  }))

  app.post<AvailabilityRoute>(
    '/availability',
    {
      schema: {
        body: {
          type: 'object',
          required: ['hours', 'zone'],
          properties: {
            zone: { type: 'string', minLength: 1 },
            hours: {
              type: 'array',
              minItems: 24,
              maxItems: 24,
              items: { anyOf: [{ type: 'integer', minimum: 0, maximum: 5 }, { enum: [null, '?'] }] }
            }
          }
        }
      }
    },
    async (request, reply) => {
      const { hours, zone } = request.body
      const id = request.getDecorator<string>('memberId')
      try {
        Intl.DateTimeFormat('en', { timeZone: zone })
      } catch {
        return reply.code(400).send({ error: 'Invalid time zone.' })
      }

      const member = members.get(id)
      if (!member) {
        return reply.code(404).send({ error: 'Unknown member.' })
      }

      const updated = { ...member, zone, hours, updatedAt: new Date().toISOString() }
      save.run(member.name, zone, JSON.stringify(hours), updated.updatedAt)
      return updated
    }
  )
}
