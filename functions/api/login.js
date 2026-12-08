import { hashPassword, jsonResponse } from './_auth.js';

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  let rawUser = (body.username || '').trim().toLowerCase();
  if (!rawUser.startsWith('@')) rawUser = '@' + rawUser;
  const passHash = await hashPassword(body.password || '');

  const user = await env.DB.prepare(
    'SELECT id FROM users WHERE username = ? AND password_hash = ?'
  ).bind(rawUser, passHash).first();

  if (!user) {
    return jsonResponse({ error: 'Неверный @юзернейм или пароль' }, 401);
  }

  return jsonResponse({ ok: true }, 200, {
    'Set-Cookie': `session_uid=${user.id}; Path=/; Max-Age=${30 * 24 * 3600}; SameSite=Lax; Secure`
  });
}
