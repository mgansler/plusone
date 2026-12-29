export type PersistenceProject = {
  database: 'postgres' | 'sqlite'
  envName: string
  projectRoot: string
}

export const persistenceProjects: Record<string, PersistenceProject> = {
  elgato: {
    database: 'sqlite',
    envName: 'ELGATO_DATABASE_URL',
    projectRoot: 'libs/elgato/persistence',
  },
  energy: {
    database: 'sqlite',
    envName: 'ENERGY_DATABASE_URL',
    projectRoot: 'libs/energy/energy-persistence',
  },
  feeds: {
    database: 'postgres',
    envName: 'FEEDS_DATABASE_URL',
    projectRoot: 'libs/feeds/persistence',
  },
  gpx: {
    database: 'sqlite',
    envName: 'GPX_TOOLBOX_DATABASE_URL',
    projectRoot: 'libs/gpx-toolbox/persistence',
  },
  market: {
    database: 'sqlite',
    envName: 'MARKET_NEWS_TRADER_DATABASE_URL',
    projectRoot: 'libs/market-news-trader/persistence',
  },
  stgtrails: {
    database: 'sqlite',
    envName: 'STGTRAILS_DATABASE_URL',
    projectRoot: 'libs/stgtrails/persistence',
  },
  trailcare: {
    database: 'sqlite',
    envName: 'TRAILCARE_DATABASE_URL',
    projectRoot: 'libs/trailcare/persistence',
  },
}
