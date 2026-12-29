import { createRootRoute, Link, Outlet } from '@tanstack/react-router'

import { Route as CommandsRoute } from './commands'
import { Route as DiscoveryRoute } from './discovery'
import { Route as SettingsRoute } from './settings'

import { Route as DashboardRoute } from './index'

export const Route = createRootRoute({
  component: RootComponent,
})

function RootComponent() {
  return (
    <div className={'app-shell'}>
      <main className={'app-main'}>
        <Outlet />
      </main>

      <nav className={'bottom-nav'} aria-label={'Main navigation'}>
        <Link
          className={'bottom-nav-link'}
          activeOptions={{ exact: true }}
          activeProps={{ className: 'bottom-nav-link is-active' }}
          to={DashboardRoute.to}
        >
          <NavIcon name={'home'} />
          <span>Home</span>
        </Link>
        <Link
          className={'bottom-nav-link'}
          activeOptions={{ exact: true }}
          activeProps={{ className: 'bottom-nav-link is-active' }}
          to={CommandsRoute.to}
        >
          <NavIcon name={'scenes'} />
          <span>Scenes</span>
        </Link>
        <Link
          className={'bottom-nav-link'}
          activeOptions={{ exact: true }}
          activeProps={{ className: 'bottom-nav-link is-active' }}
          to={DiscoveryRoute.to}
        >
          <NavIcon name={'discover'} />
          <span>Add device</span>
        </Link>
        <Link
          className={'bottom-nav-link'}
          activeOptions={{ exact: true }}
          activeProps={{ className: 'bottom-nav-link is-active' }}
          to={SettingsRoute.to}
        >
          <NavIcon name={'settings'} />
          <span>Settings</span>
        </Link>
      </nav>
    </div>
  )
}

function NavIcon({ name }: { name: 'home' | 'scenes' | 'discover' | 'settings' }) {
  if (name === 'home') {
    return (
      <svg viewBox={'0 0 24 24'} aria-hidden={'true'}>
        <path d={'m3.5 10 8.5-7 8.5 7v9.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V10Z'} />
        <path d={'M9 20.5v-6a3 3 0 0 1 6 0v6'} />
      </svg>
    )
  }

  if (name === 'scenes') {
    return (
      <svg viewBox={'0 0 24 24'} aria-hidden={'true'}>
        <path d={'M4 5.5h16M4 12h16M4 18.5h16'} />
        <circle cx={'7'} cy={'5.5'} r={'2'} />
        <circle cx={'16'} cy={'12'} r={'2'} />
        <circle cx={'10'} cy={'18.5'} r={'2'} />
      </svg>
    )
  }

  if (name === 'discover') {
    return (
      <svg viewBox={'0 0 24 24'} aria-hidden={'true'}>
        <circle cx={'10.8'} cy={'10.8'} r={'6.8'} />
        <path d={'m16 16 4.5 4.5M10.8 7.5v6.6M7.5 10.8h6.6'} />
      </svg>
    )
  }

  return (
    <svg viewBox={'0 0 24 24'} aria-hidden={'true'}>
      <circle cx={'12'} cy={'12'} r={'3'} />
      <path
        d={
          'M19.14 12.94c.04-.31.06-.62.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.28 7.28 0 0 0-1.63-.94l-.36-2.54A.49.49 0 0 0 13.89 2h-3.78a.49.49 0 0 0-.49.42l-.36 2.54a7.28 7.28 0 0 0-1.63.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.48a.5.5 0 0 0 .12.64l2.03 1.58a7.5 7.5 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .61.22l2.39-.96c.5.38 1.05.7 1.63.94l.36 2.54a.49.49 0 0 0 .49.42h3.78a.49.49 0 0 0 .49-.42l.36-2.54c.58-.24 1.13-.56 1.63-.94l2.39.96a.5.5 0 0 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58Z'
        }
      />
    </svg>
  )
}
