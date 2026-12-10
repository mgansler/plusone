export type E2eDbSetupExecutorSchema = {
  databaseFile: string
  databaseUrlEnv?: string
  env?: Record<string, string>
  seedFile?: string
  seedTsConfig?: string
}
