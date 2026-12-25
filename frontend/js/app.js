const root = document.querySelector('#app');
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch]));

async function api(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }, ...options });
  const body = response.status === 204 ? {} : await response.json();
  if (!response.ok) throw new Error(body.error || 'Request failed.');
  return body;
}

function showError(form, message) {
  let el = form.querySelector('.error');
  if (!el) { el = document.createElement('p'); el.className = 'error'; el.setAttribute('role','alert'); form.prepend(el); }
  el.textContent = message;
}

function renderAuth(mode = 'login') {
  const registering = mode === 'register';
  root.innerHTML = `<div class="tabs"><button class="${registering ? '' : 'active'}" data-mode="login">Sign in</button><button class="${registering ? 'active' : ''}" data-mode="register">Join campus</button></div>
    <form id="auth-form" novalidate><div class="form-grid">${registering ? `<div class="field wide"><label for="fullName">Full name</label><input id="fullName" name="fullName" autocomplete="name" required maxlength="100"></div><div class="field"><label for="department">Department</label><input id="department" name="department" required maxlength="100"></div><div class="field"><label for="studyYear">Study year</label><select id="studyYear" name="studyYear" required><option value="">Choose…</option>${[1,2,3,4,5,6,7,8,9,10].map(n=>`<option value="${n}">${n}</option>`).join('')}</select></div>` : ''}<div class="field wide"><label for="email">College email</label><input id="email" name="email" type="email" autocomplete="email" required maxlength="254"></div><div class="field wide"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="${registering?'new-password':'current-password'}" required minlength="${registering?12:1}" maxlength="128"></div></div><button class="primary" type="submit">${registering?'Create account':'Sign in'}</button></form><p class="note">New student accounts need manual verification before marketplace access. Use your college email address.</p>`;
  root.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => renderAuth(button.dataset.mode)));
  root.querySelector('#auth-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget; const data = Object.fromEntries(new FormData(form));
    try { await api(registering ? '/api/register' : '/api/login', { method: 'POST', body: JSON.stringify(data) }); await boot(); }
    catch (error) { showError(form, error.message); }
  });
}

async function renderUser(user) {
  root.innerHTML = `<h2>Welcome, ${esc(user.full_name)}</h2><div class="status"><strong>Account status: ${esc(user.verification_status)}</strong><p class="note">${user.verification_status === 'verified' || user.role === 'admin' ? 'Your account can access the campus marketplace.' : 'An admin will review your student account. You can sign in here to check again after approval.'}</p></div>${user.role === 'admin' ? '<section id="queue"><h3>Student verification queue</h3><p class="note">Loading pending accounts…</p></section>' : ''}<button class="button" id="logout">Sign out</button>`;
  root.querySelector('#logout').addEventListener('click', async () => { await api('/api/logout', { method: 'POST' }); renderAuth(); });
  if (user.role === 'admin') loadQueue();
}

async function loadQueue() {
  const queue = root.querySelector('#queue');
  try {
    const { users } = await api('/api/admin/verifications');
    queue.innerHTML = `<h3>Student verification queue</h3>${users.length ? users.map((u) => `<article class="queue-item" data-id="${esc(u.id)}"><strong>${esc(u.full_name)}</strong><p>${esc(u.email)} · ${esc(u.department)} · Year ${esc(u.study_year)}</p><div class="actions"><button class="primary" data-decision="verified">Approve</button><button data-decision="rejected">Reject</button></div></article>`).join('') : '<p class="note">No accounts waiting for review.</p>'}`;
    queue.querySelectorAll('[data-decision]').forEach((button) => button.addEventListener('click', async () => {
      const row = button.closest('[data-id]');
      try { await api(`/api/admin/verifications/${encodeURIComponent(row.dataset.id)}`, { method: 'PATCH', body: JSON.stringify({ decision: button.dataset.decision }) }); row.remove(); }
      catch (error) { showError(queue, error.message); }
    }));
  } catch (error) { showError(queue, error.message); }
}

async function boot() {
  try { const { user } = await api('/api/session'); user ? renderUser(user) : renderAuth(); }
  catch { renderAuth(); }
}
boot();
