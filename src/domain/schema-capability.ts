const MISSING_SCHEMA_CODES = new Set(['42P01', '42703', 'PGRST200', 'PGRST202', 'PGRST204', 'PGRST205']);
export function isMissingOptionalSchema(error: { code?: string }) { return Boolean(error.code && MISSING_SCHEMA_CODES.has(error.code)); }
