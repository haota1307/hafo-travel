export function publicWebOrigin() {
  return (
    process.env['AUTH_PUBLIC_ORIGIN'] ||
    (process.env['NODE_ENV'] === 'production' ? '' : 'http://localhost:3000')
  );
}
