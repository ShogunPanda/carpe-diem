#!/usr/bin/env node
import { parseArgs } from 'node:util'
import open from 'open'
import { createLoginLink } from '../api/index.ts'

try {
  const {
    positionals: [username, ...extra],
    values
  } = parseArgs({
    allowPositionals: true,
    options: { open: { type: 'boolean' } }
  })
  if (!username || extra.length) {
    throw new Error('Usage: pnpm login-link [--open] <username>')
  }

  const { token, url } = await createLoginLink(username)
  console.log(`Token: ${token}\nMagic link: ${url}`)

  if (values.open) {
    await open(url)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Could not create login link.')
  process.exitCode = 1
}
