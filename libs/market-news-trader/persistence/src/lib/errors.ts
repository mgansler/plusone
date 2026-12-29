export function isUniqueConstraintError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  return ('sqlState' in error && error.sqlState === '23505') || ('code' in error && error.code === 'P2002')
}
