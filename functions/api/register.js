import { hashPassword, jsonResponse } from './_auth.js';

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  let rawUser = (body.username || '').trim().toLowerCase();
  const password = body.password || '';
  const displayName = (body.displayName || '').trim();

  if (!rawUser.startsWith('@')) rawUser = '@' + rawUser;
  const cleanName = rawUser.slice(1);

  if (!/^[a-z0-9_]{4,20}$/.test(cleanName)) {
    return jsonResponse({ error: 'Юзернейм должен начинаться с @ и содержать минимум 4 символа (латиница, цифры, _)' }, 400);
  }
  if (password.length < 4) {
    return jsonResponse({ error: 'Пароль должен быть не короче 4 символов' }, 400);
  }

  const existing = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(rawUser).first();
  if (existing) {
    return jsonResponse({ error: 'Этот @юзернейм уже занят' }, 409);
  }

  const passHash = await hashPassword(password);
  const name = displayName || cleanName;

  const res = await env.DB.prepare(
    'INSERT INTO users (username, password_hash, display_name) VALUES (?, ?, ?) RETURNING id'
  ).bind(rawUser, passHash, name).first();

  return jsonResponse({ ok: true }, 200, {
    'Set-Cookie': `session_uid=${res.id}; Path=/; Max-Age=${30 * 24 * 3600}; SameSite=Lax; Secure`
  });
}
