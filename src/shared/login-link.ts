#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { parseArgs } from 'node:util'
import open from 'open'
import { readConfig, signToken } from '../server/configuration.ts'

try {
  const args = process.argv.slice(2)
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      open: { type: 'boolean' },
      'base-url': { type: 'string' }
    }
  })
  let username = positionals[0]
  if (positionals.length > 1 || (args.length > 0 && !username)) {
    throw new Error('Usage: pnpm run login [--open] [--base-url <url>] <username>')
  }

  const config = readConfig(await readFile(new URL('../../config.yml', import.meta.url), 'utf8'))
  let baseUrl = values['base-url'] ?? (process.env.NODE_ENV === 'production' ? config.baseUrl : 'http://localhost:5173')
  let shouldOpen = values.open ?? false

  // Keep argument-based invocations non-interactive for scripts and automation.
  if (args.length === 0) {
    if (!stdin.isTTY || !stdout.isTTY) {
      throw new Error('Interactive login requires a terminal. Supply a username and optional flags instead.')
    }

    const prompt = createInterface({ input: stdin, output: stdout })
    try {
      baseUrl = (await prompt.question(`Base URL [${baseUrl}]: `)).trim() || baseUrl
      username = (await prompt.question('Username: ')).trim()
      const answer = (await prompt.question('Open the link in your browser? [y/N]: ')).trim().toLowerCase()
      shouldOpen = answer === 'y' || answer === 'yes'
    } finally {
      prompt.close()
    }
  }

  // Resolve the username against the same roster bundled into the Worker.
  if (!username) {
    throw new Error('A username is required.')
  }

  const matches = config.users.filter(user => user.name.toLowerCase() === username.toLowerCase())
  if (matches.length !== 1) {
    throw new Error('Expected one configured member with that username.')
  }

  // Permit plain HTTP only on loopback origins used for local development.
  const url = new URL('/login', baseUrl)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new Error('The base URL must use HTTPS unless it points to localhost.')
  }

  const secret = process.env.JWT_SECRET_KEY
  if (!secret?.trim()) {
    throw new Error('JWT_SECRET_KEY is required.')
  }

  const token = await signToken(matches[0]!.id, 'login', secret)
  url.searchParams.set('token', token)
  console.log(`Magic link: ${url.href}`)

  if (shouldOpen) {
    await open(url.href)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Could not create login link.')
  process.exitCode = 1
}
