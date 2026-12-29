export function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (('sqlState' in error && error.sqlState === '23505') || ('code' in error && error.code === 'P2002'))
  )
}
