import type { ReactNode } from 'react'

import { AreaToggle } from '../components/area-toggle'

type AdminSectionProps = {
  id: string
  title: string
  children: ReactNode
  expanded: boolean
  onToggle: () => void
}

export function AdminSection({ id, title, children, expanded, onToggle }: AdminSectionProps) {
  const panelId = `admin-section-${id}`

  return (
    <section>
      <AreaToggle name={title} expanded={expanded} controls={panelId} onToggle={onToggle} className="section-title" />
      {expanded && <div id={panelId}>{children}</div>}
    </section>
  )
}
