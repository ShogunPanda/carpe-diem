import BaseButton from '#ui/Common/BaseButton'
import type { MouseEvent } from 'react'

interface NavbarProps {
  path: string
  memberName: string
  onNavigate: (path: string) => void
  onLogout: () => void
}

export function Navbar ({ path, memberName, onNavigate, onLogout }: NavbarProps) {
  function follow (event: MouseEvent<HTMLAnchorElement>) {
    if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault()
      onNavigate(event.currentTarget.pathname)
    }
  }

  function linkProps (href: string) {
    const active = path === href
    return {
      href,
      role: 'link',
      kind: active ? 'primary' : 'neutral',
      'aria-current': active ? 'page' : undefined,
      onClick: follow
    } as const
  }

  return (
    <nav className="ml-auto flex flex-wrap gap-2" aria-label="Planner views">
      <BaseButton {...linkProps('/')}>Group planner</BaseButton>
      <BaseButton {...linkProps('/me')}>My availability ({memberName})</BaseButton>
      <BaseButton kind="neutral" onClick={onLogout}>
        Log out
      </BaseButton>
    </nav>
  )
}
