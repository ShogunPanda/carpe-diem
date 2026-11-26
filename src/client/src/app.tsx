import { Activity, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Member, PlannerConfig } from '../../shared/models.ts'
import { GroupPlannerPage } from './group-planner-page.tsx'
import { MyAvailabilityPage } from './my-availability-page.tsx'
import { Navbar } from './navbar.tsx'
import '../public/style.css'

const root = createRoot(document.getElementById('app')!)

function signOut () {
  root.render(
    <main className="@container mx-auto w-full max-w-[66rem] px-4 py-6">
      <strong className="text-2xl text-(--color-brand-700)">Carpe Diem</strong>
      <h2 className="mt-6 text-2xl font-semibold">You’re signed out</h2>
    </main>
  )
}

async function apiFetch (path: string, options: RequestInit = {}) {
  const response = await fetch(path, { ...options, credentials: 'same-origin', cache: 'no-store' })
  if (response.status === 401) {
    signOut()
    return
  }
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }
  return response
}

function App ({ recurringDay, members: initialMembers, groups, currentMemberId }: PlannerConfig) {
  const [path, setPath] = useState(() => window.location.pathname)
  const editor = path === '/me'
  const [members, setMembers] = useState(initialMembers)
  const me = members.find(member => member.id === currentMemberId)!
  const [saveError, setSaveError] = useState('')
  const [logoutError, setLogoutError] = useState('')
  const pending = useRef(Promise.resolve())
  const revision = useRef(0)

  function save (member: Member) {
    const version = ++revision.current
    setMembers(current => current.map(entry => (entry.id === currentMemberId ? member : entry)))
    setSaveError('')
    // Serialize full snapshots so a slower request cannot overwrite a later edit.
    pending.current = pending.current
      .then(async () => {
        const { zone, hours } = member
        const result = await apiFetch('/availability', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ zone, hours })
        })
        if (!result) {
          return
        }
        const saved: Member = await result.json()
        if (version === revision.current) {
          setMembers(current => current.map(entry => (entry.id === currentMemberId ? saved : entry)))
        }
      })
      .catch(() => {
        if (version === revision.current) {
          setSaveError('Your changes have not been saved.')
        }
      })
  }

  useEffect(() => {
    const syncPath = () => setPath(window.location.pathname)
    window.addEventListener('popstate', syncPath)
    return () => window.removeEventListener('popstate', syncPath)
  }, [])

  function navigate (to: string) {
    if (window.location.pathname !== to) {
      window.history.pushState(null, '', to)
      setPath(to)
    }
  }

  return (
    <main className="@container mx-auto w-full max-w-[66rem] px-4 py-6 sm:px-8 lg:px-12">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-300 pb-4">
        <strong className="text-2xl text-(--color-brand-700)">Carpe Diem</strong>
        <Navbar
          path={path}
          memberName={me.name}
          onNavigate={navigate}
          onLogout={() => {
            apiFetch('/logout', { method: 'POST' })
              .then(signOut)
              .catch(() => setLogoutError('Could not log out. Please try again.'))
          }}
        />
      </header>
      {logoutError && <p role="alert">{logoutError}</p>}
      {saveError && (
        <p role="alert">
          {saveError} <button onClick={() => save(me)}>Retry</button>
        </p>
      )}
      <Activity mode={editor ? 'hidden' : 'visible'}>
        <GroupPlannerPage recurringDay={recurringDay} members={members} groups={groups} defaultZone={me.zone} />
      </Activity>
      {editor && <MyAvailabilityPage recurringDay={recurringDay} member={me} onChange={member => save(member)} />}
    </main>
  )
}

async function start () {
  const loadingTimer = window.setTimeout(() => {
    root.render(
      <main role="status" className="grid min-h-dvh place-items-center">
        Loading ...
      </main>
    )
  }, 2000)
  try {
    const response = await apiFetch('/config')
    if (!response) {
      return
    }
    const config: PlannerConfig = await response.json()
    root.render(<App {...config} />)
  } catch (error) {
    root.render(<main role="alert">Could not load planner configuration: {String(error)}</main>)
  } finally {
    window.clearTimeout(loadingTimer)
  }
}

start().catch(console.error)
