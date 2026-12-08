export async function hashPassword(password) {
  const data = new TextEncoder().encode(password + '_salt_v1');
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders }
  });
}

export async function getCurrentUser(request, env) {
  const cookie = request.headers.get('cookie') || '';
  const match = cookie.match(/(?:^|;\s*)session_uid=(\d+)/);
  if (!match) return null;
  const uid = parseInt(match[1], 10);
  return await env.DB.prepare(
    'SELECT id, username, display_name, bio, avatar_url, banner_url, dm_open FROM users WHERE id = ?'
  ).bind(uid).first();
}
