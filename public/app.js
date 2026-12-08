let currentUser = null;
let isRegisterMode = false;
let activeChatPeer = null;
let chatPollTimer = null;
let cachedUsers = [];
let cachedDialogs = [];

const fallbackAvatar = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#2a2f3d"/></svg>');

async function init() {
  const res = await fetch('/api/me');
  const data = await res.json();
  currentUser = data.user;

  if (currentUser) {
    document.getElementById('authSection').style.display = 'none';
    document.getElementById('mainNav').style.display = 'flex';
    document.getElementById('appContent').style.display = 'block';
    document.getElementById('authHeader').innerHTML = `<span class="muted">${escapeHtml(currentUser.username)}</span> <button class="btn-secondary" id="logoutBtn">Выйти</button>`;
    document.getElementById('logoutBtn').onclick = async () => {
      await fetch('/api/logout', { method: 'POST' });
      location.reload();
    };
    fillProfileForm();
    loadFeed();
  }
}

document.getElementById('showLoginBtn').onclick = () => toggleAuthMode(false);
document.getElementById('showRegBtn').onclick = () => toggleAuthMode(true);

function toggleAuthMode(reg) {
  isRegisterMode = reg;
  document.getElementById('showLoginBtn').classList.toggle('active', !reg);
  document.getElementById('showRegBtn').classList.toggle('active', reg);
  document.getElementById('authName').style.display = reg ? 'block' : 'none';
  document.getElementById('authSubmitBtn').textContent = reg ? 'Создать аккаунт' : 'Войти';
  document.getElementById('authError').textContent = '';
}

document.getElementById('authForm').onsubmit = async (e) => {
  e.preventDefault();
  const endpoint = isRegisterMode ? '/api/register' : '/api/login';
  const payload = {
    username: document.getElementById('authUser').value,
    displayName: document.getElementById('authName').value,
    password: document.getElementById('authPass').value
  };
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) {
    document.getElementById('authError').textContent = data.error || 'Ошибка';
  } else {
    location.reload();
  }
};

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.onclick = () => switchTab(btn.dataset.tab);
});

function switchTab(tab) {
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-view').forEach(v => v.style.display = 'none');
  document.getElementById(`tab-${tab}`).style.display = 'block';

  clearInterval(chatPollTimer);
  if (tab === 'feed') loadFeed();
  if (tab === 'search') loadUsers('');
  if (tab === 'chat') {
    loadDialogs();
    chatPollTimer = setInterval(() => { if (activeChatPeer) loadMessages(activeChatPeer.id); }, 3000);
  }
}

async function loadFeed() {
  const res = await fetch('/api/posts');
  const { posts } = await res.json();
  const list = document.getElementById('feedList');
  list.innerHTML = posts.map(p => `
    <div class="card">
      <div class="post-header">
        <div class="user-meta" onclick="openUserModalById(${p.user_id})">
          <img class="avatar" src="${p.avatar_url || fallbackAvatar}" onerror="this.src='${fallbackAvatar}'">
          <div>
            <strong>${escapeHtml(p.display_name)}</strong>
            <div class="muted">${escapeHtml(p.username)} · ${new Date(p.created_at).toLocaleString()}</div>
          </div>
        </div>
      </div>
      <div class="post-body">${escapeHtml(p.content)}</div>
    </div>
  `).join('') || '<div class="muted">Пока нет ни одного поста. Будь первым!</div>';
}

document.getElementById('publishPostBtn').onclick = async () => {
  const input = document.getElementById('postInput');
  if (!input.value.trim()) return;
  const res = await fetch('/api/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: input.value })
  });
  if (res.ok) {
    input.value = '';
    loadFeed();
  }
};

let searchTimer;
document.getElementById('searchInput').oninput = (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadUsers(e.target.value), 250);
};

async function loadUsers(q) {
  const res = await fetch('/api/users?q=' + encodeURIComponent(q));
  const { users } = await res.json();
  cachedUsers = users;
  const box = document.getElementById('usersList');

  box.innerHTML = users.map(u => {
    const isMe = u.id === currentUser.id;
    const actionBtn = isMe
      ? '<span class="muted">Это вы</span>'
      : (u.dm_open
          ? `<button class="btn-primary" onclick="startChatWith(${u.id})">Написать</button>`
          : '<span class="muted">ЛС закрыты</span>');

    return `
      <div class="card user-row">
        <div class="user-meta" onclick="openUserModal(${u.id})">
          <img class="avatar" src="${u.avatar_url || fallbackAvatar}" onerror="this.src='${fallbackAvatar}'">
          <div>
            <strong>${escapeHtml(u.display_name)}</strong>
            <div class="muted">${escapeHtml(u.username)}</div>
            <div class="muted">${escapeHtml(u.bio || '')}</div>
          </div>
        </div>
        <div>${actionBtn}</div>
      </div>
    `;
  }).join('') || '<div class="muted">Участники не найдены</div>';
}

async function openUserModalById(id) {
  if (!cachedUsers.length) await loadUsers('');
  openUserModal(id);
}

function openUserModal(id) {
  const u = cachedUsers.find(x => x.id === id);
  if (!u) return;
  document.getElementById('modalName').textContent = u.display_name;
  document.getElementById('modalUsername').textContent = u.username;
  document.getElementById('modalBio').textContent = u.bio || 'Нет описания';
  document.getElementById('modalAvatar').src = u.avatar_url || fallbackAvatar;
  document.getElementById('modalBanner').style.backgroundImage = u.banner_url ? `url('${u.banner_url}')` : '';

  const writeBtn = document.getElementById('modalWriteBtn');
  if (u.id === currentUser.id || !u.dm_open) {
    writeBtn.style.display = 'none';
  } else {
    writeBtn.style.display = 'inline-block';
    writeBtn.onclick = () => {
      document.getElementById('userModal').style.display = 'none';
      startChatWith(u.id);
    };
  }
  document.getElementById('userModal').style.display = 'flex';
}

document.getElementById('modalCloseBtn').onclick = () => {
  document.getElementById('userModal').style.display = 'none';
};

async function startChatWith(userId) {
  if (!cachedUsers.length) await loadUsers('');
  const peer = cachedUsers.find(u => u.id === userId);
  if (!peer) return;
  switchTab('chat');
  selectPeer(peer);
}

async function loadDialogs() {
  const res = await fetch('/api/messages');
  const { chats } = await res.json();
  cachedDialogs = chats;
  const sidebar = document.getElementById('chatDialogs');
  sidebar.innerHTML = chats.map(c => `
    <div class="chat-peer-item ${activeChatPeer?.id === c.id ? 'active' : ''}" onclick="selectPeerById(${c.id})">
      <img class="avatar" src="${c.avatar_url || fallbackAvatar}">
      <div>
        <div><strong>${escapeHtml(c.display_name)}</strong></div>
        <div class="muted">${escapeHtml(c.username)}</div>
      </div>
    </div>
  `).join('') || '<div class="muted" style="padding:10px;">Диалогов пока нет</div>';
}

function selectPeerById(id) {
  const peer = cachedDialogs.find(c => c.id === id) || cachedUsers.find(u => u.id === id);
  if (peer) selectPeer(peer);
}

function selectPeer(peer) {
  activeChatPeer = peer;
  document.getElementById('chatPeerHeader').textContent = `${peer.display_name} (${peer.username})`;
  document.getElementById('chatForm').style.display = peer.dm_open ? 'flex' : 'none';
  if (!peer.dm_open) {
    document.getElementById('chatPeerHeader').textContent += ' — ЛС закрыты';
  }
  loadMessages(peer.id);
  loadDialogs();
}

async function loadMessages(peerId) {
  const res = await fetch(`/api/messages?with=${peerId}`);
  const { messages } = await res.json();
  const box = document.getElementById('chatMessages');
  box.innerHTML = messages.map(m => `
    <div class="msg ${m.sender_id === currentUser.id ? 'me' : 'them'}">${escapeHtml(m.content)}</div>
  `).join('');
  box.scrollTop = box.scrollHeight;
}

document.getElementById('chatForm').onsubmit = async (e) => {
  e.preventDefault();
  if (!activeChatPeer) return;
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text) return;

  const res = await fetch('/api/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: activeChatPeer.id, content: text })
  });
  if (res.ok) {
    input.value = '';
    loadMessages(activeChatPeer.id);
  } else {
    const err = await res.json();
    alert(err.error || 'Не удалось отправить');
  }
};

function fillProfileForm() {
  document.getElementById('prevName').textContent = currentUser.display_name;
  document.getElementById('prevUsername').textContent = currentUser.username;
  document.getElementById('prevBio').textContent = currentUser.bio || 'Описание не заполнено';
  document.getElementById('prevAvatar').src = currentUser.avatar_url || fallbackAvatar;
  if (currentUser.banner_url) {
    document.getElementById('prevBanner').style.backgroundImage = `url('${currentUser.banner_url}')`;
  }

  document.getElementById('editName').value = currentUser.display_name;
  document.getElementById('editAvatar').value = currentUser.avatar_url || '';
  document.getElementById('editBanner').value = currentUser.banner_url || '';
  document.getElementById('editBio').value = currentUser.bio || '';
  document.getElementById('editDmOpen').checked = currentUser.dm_open === 1;
}

document.getElementById('profileForm').onsubmit = async (e) => {
  e.preventDefault();
  const payload = {
    displayName: document.getElementById('editName').value,
    avatarUrl: document.getElementById('editAvatar').value,
    bannerUrl: document.getElementById('editBanner').value,
    bio: document.getElementById('editBio').value,
    dmOpen: document.getElementById('editDmOpen').checked
  };
  const res = await fetch('/api/profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (res.ok) {
    document.getElementById('profileMsg').textContent = '✓ Сохранено!';
    setTimeout(() => location.reload(), 600);
  }
};

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
}

init();
