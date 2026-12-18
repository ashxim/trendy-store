export function isAdminRequest(request) {
  const token = request.headers.get('x-admin-token') || ''
  const expected = process.env.ADMIN_TOKEN || ''
  return Boolean(expected) && token === expected
}
