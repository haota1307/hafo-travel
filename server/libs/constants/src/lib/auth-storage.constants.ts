export const AUTH_SESSIONS_COLLECTION = 'auth_sessions';

export function roleAuthorizationCacheKey(roleId: string) {
  return `authz:v4:role:${roleId.toLowerCase()}`;
}
