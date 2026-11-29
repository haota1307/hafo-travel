export const AUTH_SESSIONS_COLLECTION = 'auth_sessions';

export function roleAuthorizationCacheKey(roleId: string) {
  return `authz:v1:role:${roleId.toLowerCase()}`;
}
