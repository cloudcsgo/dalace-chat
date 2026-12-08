import { jsonResponse } from './_auth.js';

export async function onRequestPost() {
  return jsonResponse({ ok: true }, 200, {
    'Set-Cookie': 'session_uid=; Path=/; Max-Age=0; SameSite=Lax; Secure'
  });
}
