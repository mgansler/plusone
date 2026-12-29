/**
 * Migrations Prisma 7 applied to each database. The Prisma 8 baselines start where the last of them ends, so an
 * unsigned database must have every one of them before it is adopted. The SQL is kept in fixtures/prisma7 for tests.
 */
export const prisma7Migrations: Record<string, ReadonlyArray<string>> = {
  elgato: ['20240107103816_init', '20240401072749_add_commands'],
  energy: ['20261216000000_energy_sync', '20261216010000_energy_auth'],
  feeds: [
    '20221016102110_init',
    '20221031080414_add_user_feed_settings',
    '20221031114929_add_expand_content',
    '20221206075030_add_feed_tags',
    '20221208073438_default_to_include_read_articles',
    '20221212083102_add_recently_read',
    '20221213090327_add_starred_articles',
    '20221220081210_remove_contentBody_column',
    '20240905111227_allow_disabling_feeds',
    '20241129070037_upgrade_to_v6',
  ],
  gpx: ['20261105120000_init', '20261208114633_add_activity_type', '20261209081000_add_route_activity_type'],
  market: ['20261128150000_init', '20261129200000_event_groups', '20261130170000_portfolio_history'],
  stgtrails: [
    '20240803070604_init',
    '20240929154214_add_threshold_per_area',
    '20241011195724_add_sunrise_sunset',
    '20241130111727_collect_temperature_data',
    '20250123192551_collect_wind_gusts',
    '20250309174426_add_country_and_state',
    '20251120090955_collect_snow_data',
  ],
  trailcare: [
    '20261031173511_init',
    '20261102125332_global_sweep_thresholds',
    '20261117164218_trail_care',
    '20261130110000_trail_status_and_sweep_pauses',
    '20261210142000_trail_reports',
  ],
}
