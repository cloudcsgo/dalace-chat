import { getCurrentUser, jsonResponse } from './_auth.js';

export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare(`
    SELECT posts.id, posts.content, posts.created_at,
           users.id AS user_id, users.username, users.display_name, users.avatar_url
    FROM posts
    JOIN users ON posts.user_id = users.id
    ORDER BY posts.created_at DESC
    LIMIT 50
  `).all();
  return jsonResponse({ posts: results });
}

export async function onRequestPost({ request, env }) {
  const user = await getCurrentUser(request, env);
  if (!user) return jsonResponse({ error: 'Войдите, чтобы публиковать посты' }, 401);

  const body = await request.json().catch(() => ({}));
  const content = (body.content || '').trim();
  if (!content || content.length > 1000) {
    return jsonResponse({ error: 'Текст поста должен быть от 1 до 1000 символов' }, 400);
  }

  await env.DB.prepare('INSERT INTO posts (user_id, content) VALUES (?, ?)').bind(user.id, content).run();
  return jsonResponse({ ok: true });
}
