import type { ReactNode } from 'react'
import { useState } from 'react'

import { AreaToggle } from '../components/area-toggle'

type AdminSectionProps = {
  id: string
  title: string
  children: ReactNode
}

export function AdminSection({ id, title, children }: AdminSectionProps) {
  const [expanded, setExpanded] = useState(true)
  const panelId = `admin-section-${id}`

  return (
    <section>
      <AreaToggle
        name={title}
        expanded={expanded}
        controls={panelId}
        onToggle={() => setExpanded((current) => !current)}
        className="section-title"
      />
      {expanded && <div id={panelId}>{children}</div>}
    </section>
  )
}
