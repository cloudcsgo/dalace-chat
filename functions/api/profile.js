import { getCurrentUser, jsonResponse } from './_auth.js';

export async function onRequestPost({ request, env }) {
  const user = await getCurrentUser(request, env);
  if (!user) return jsonResponse({ error: 'Не авторизован' }, 401);

  const body = await request.json().catch(() => ({}));
  const displayName = (body.displayName || user.display_name).trim().slice(0, 40);
  const bio = (body.bio ?? user.bio).trim().slice(0, 300);
  const avatarUrl = (body.avatarUrl ?? user.avatar_url).trim().slice(0, 500);
  const bannerUrl = (body.bannerUrl ?? user.banner_url).trim().slice(0, 500);
  const dmOpen = body.dmOpen ? 1 : 0;

  await env.DB.prepare(
    'UPDATE users SET display_name = ?, bio = ?, avatar_url = ?, banner_url = ?, dm_open = ? WHERE id = ?'
  ).bind(displayName, bio, avatarUrl, bannerUrl, dmOpen, user.id).run();

  return jsonResponse({ ok: true });
}
