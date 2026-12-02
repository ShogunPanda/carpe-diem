import { createSigner, createVerifier } from 'fast-jwt'
import { parse } from 'yaml'
import type { Group, User } from '../shared/models.ts'
import { weekdays } from '../shared/models.ts'

export interface Config {
  baseUrl: string
  recurringDay: string
  users: User[]
  groups: Group[]
}

export type Audience = 'login' | 'session'

function signingKey (secret: string) {
  if (!secret?.trim()) {
    throw new Error('JWT_SECRET_KEY is required.')
  }

  return secret
}

function isMapping (value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function readConfig (text: string): Config {
  // Validate the roster before deriving membership and stable member IDs.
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

export async function signToken (memberId: string, audience: Audience, secret: string) {
  const sign = createSigner({
    key: signingKey(secret),
    algorithm: 'HS256',
    aud: audience,
    expiresIn: audience === 'login' ? '10m' : '24h'
  })

  return sign({ sub: memberId })
}

export async function verifyToken (token: string, audience: Audience, secret: string) {
  // Restrict both the signing algorithm and the credential's intended use.
  const verify = createVerifier({
    key: signingKey(secret),
    algorithms: ['HS256'],
    allowedAud: audience,
    requiredClaims: ['sub', 'exp', 'aud']
  })

  const payload = verify(token)
  if (typeof payload.sub !== 'string' || !payload.sub) {
    throw new Error('Invalid token subject.')
  }

  return payload.sub
}
