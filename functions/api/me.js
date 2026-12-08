import { getCurrentUser, jsonResponse } from './_auth.js';

export async function onRequestGet({ request, env }) {
  const user = await getCurrentUser(request, env);
  return jsonResponse({ user: user || null });
}
