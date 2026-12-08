import { getCurrentUser, jsonResponse } from './_auth.js';

export async function onRequestGet({ request, env }) {
  const user = await getCurrentUser(request, env);
  if (!user) return jsonResponse({ error: 'Не авторизован' }, 401);

  const url = new URL(request.url);
  const peerId = parseInt(url.searchParams.get('with') || '0', 10);

  if (peerId > 0) {
    const { results } = await env.DB.prepare(`
      SELECT id, sender_id, receiver_id, content, created_at
      FROM messages
      WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
      ORDER BY id ASC LIMIT 100
    `).bind(user.id, peerId, peerId, user.id).all();
    return jsonResponse({ messages: results });
  }

  const { results } = await env.DB.prepare(`
    SELECT DISTINCT u.id, u.username, u.display_name, u.avatar_url, u.dm_open
    FROM users u
    JOIN messages m ON (u.id = m.sender_id OR u.id = m.receiver_id)
    WHERE (m.sender_id = ? OR m.receiver_id = ?) AND u.id != ?
  `).bind(user.id, user.id, user.id).all();

  return jsonResponse({ chats: results });
}

export async function onRequestPost({ request, env }) {
  const user = await getCurrentUser(request, env);
  if (!user) return jsonResponse({ error: 'Не авторизован' }, 401);

  const body = await request.json().catch(() => ({}));
  const receiverId = parseInt(body.to || '0', 10);
  const content = (body.content || '').trim();

  if (!receiverId || !content || content.length > 1000) {
    return jsonResponse({ error: 'Некорректное сообщение' }, 400);
  }

  const target = await env.DB.prepare('SELECT id, dm_open FROM users WHERE id = ?').bind(receiverId).first();
  if (!target) return jsonResponse({ error: 'Пользователь не найден' }, 404);
  if (target.dm_open === 0) {
    return jsonResponse({ error: 'Пользователь закрыл личные сообщения' }, 403);
  }

  await env.DB.prepare('INSERT INTO messages (sender_id, receiver_id, content) VALUES (?, ?, ?)').bind(user.id, receiverId, content).run();
  return jsonResponse({ ok: true });
}
