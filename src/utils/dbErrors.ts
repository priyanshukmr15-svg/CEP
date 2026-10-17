type DbError = { code?: string; constraint?: string };

function asDbError(error: unknown): DbError {
  return typeof error === 'object' && error !== null ? (error as DbError) : {};
}

// 23505 = unique constraint violated (e.g. email already used)
export function isUniqueViolation(error: unknown): boolean {
  return asDbError(error).code === '23505';
}

// 23503 = foreign key violated (e.g. board does not exist)
export function isForeignKeyViolation(error: unknown): boolean {
  return asDbError(error).code === '23503';
}

// Name of the rule that was broken, e.g. "users_email_key"
export function getConstraint(error: unknown): string | undefined {
  return asDbError(error).constraint;
}