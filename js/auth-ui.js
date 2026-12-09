/* ==========================================================================
   Auth UI — sign-in / sign-up dialog and the account view.
   Plain DOM, no framework; every async action reports through LOADER + toast.
   ========================================================================== */
const AUTH_UI = (() => {
  let mode = 'in';   // 'in' | 'up' | 'reset'

  function field(label, id, type, opts = {}) {
    return `<label class="f" for="${id}">${label}</label>
      <input class="input" id="${id}" type="${type}" autocomplete="${opts.ac || 'off'}"
        ${opts.required ? 'required' : ''} placeholder="${opts.ph || ''}" />`;
  }

  function shell(inner, title, sub) {
    return `<div class="overlay" data-close>
      <div class="dialog auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <div class="auth-head">
          <div class="auth-mark"><i class="fa-solid fa-graduation-cap"></i></div>
          <div>
            <h3 id="auth-title" style="margin:0">${title}</h3>
            <p class="muted small" style="margin:.15rem 0 0">${sub}</p>
          </div>
          <button class="icon-btn" data-x aria-label="বন্ধ">${GLYPH.cross}</button>
        </div>
        ${inner}
      </div>
    </div>`;
  }

  function open(initialMode) {
    mode = initialMode || 'in';
    render();
  }

  function render() {
    const root = $('#modal-root');
    const body = mode === 'reset'
      ? `${field('ইমেইল', 'a-email', 'email', { ac: 'email', required: true, ph: 'you@school.edu' })}
         <p class="tiny muted" style="margin-top:.6rem">পাসওয়ার্ড রিসেট লিংক ইমেইলে পাঠানো হবে।</p>
         <div class="row-end mt"><button class="btn primary" id="a-go">লিংক পাঠান</button></div>`
      : `${mode === 'up'
          ? field('আপনার নাম', 'a-name', 'text', { ac: 'name', ph: 'শিক্ষকের নাম' })
          : ''}
         ${field('ইমেইল', 'a-email', 'email', { ac: 'email', required: true, ph: 'you@school.edu' })}
         ${field('পাসওয়ার্ড', 'a-pass', 'password', { ac: mode === 'up' ? 'new-password' : 'current-password', required: true, ph: 'কমপক্ষে ৬ অক্ষর' })}
         ${mode === 'up' ? field('পাসওয়ার্ড আবার', 'a-pass2', 'password', { ac: 'new-password', required: true }) : ''}
         <div class="row-end mt"><button class="btn primary" id="a-go">
            ${mode === 'up' ? ic('user-plus') + ' অ্যাকাউন্ট খুলুন' : ic('right-to-bracket') + ' সাইন ইন'}
         </button></div>`;

    root.innerHTML = shell(`
      <div class="auth-tabs" role="tablist">
        <button class="auth-tab ${mode === 'in' ? 'on' : ''}" data-mode="in">${ic('right-to-bracket')} সাইন ইন</button>
        <button class="auth-tab ${mode === 'up' ? 'on' : ''}" data-mode="up">${ic('user-plus')} নতুন অ্যাকাউন্ট</button>
      </div>
      ${body}
      <div class="spread mt">
        <button class="link-btn" data-mode="reset">পাসওয়ার্ড ভুলে গেছেন?</button>
        <span class="tiny muted">${ic('lock')} Supabase Auth</span>
      </div>
      <p class="tiny muted mt" style="margin-bottom:0">প্রথম যে অ্যাকাউন্ট তৈরি হবে সেটি স্বয়ংক্রিয়ভাবে <b>অ্যাডমিন</b> হবে — প্রশ্ন ও উত্তর ব্যবস্থাপনার পূর্ণ অধিকার পাবে।</p>`,
      mode === 'up' ? 'নতুন অ্যাকাউন্ট' : mode === 'reset' ? 'পাসওয়ার্ড রিসেট' : 'শিক্ষক অ্যাকাউন্টে সাইন ইন',
      'লেসন প্ল্যান, ক্লাস টুলস ও প্রশ্ন ব্যবস্থাপনা');

    root.querySelector('[data-x]').onclick = close;
    root.querySelector('[data-close]').onclick = e => { if (e.target === e.currentTarget) close(); };
    root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode; render(); });
    const go = $('#a-go');
    go.onclick = submit;
    root.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); }));
  }

  async function submit() {
    const email = ($('#a-email')?.value || '').trim();
    const pass = $('#a-pass')?.value || '';
    const btn = $('#a-go');
    if (!email) return toast('ইমেইল দিন', 'err');
    if (mode !== 'reset' && pass.length < 6) return toast('পাসওয়ার্ড কমপক্ষে ৬ অক্ষর', 'err');
    if (mode === 'up' && pass !== $('#a-pass2').value) return toast('দুইবার লেখা পাসওয়ার্ড মিলছে না', 'err');
    if (btn) btn.disabled = true;
    const done = LOADER.start(mode === 'up' ? 'অ্যাকাউন্ট তৈরি হচ্ছে…' : mode === 'reset' ? 'লিংক পাঠানো হচ্ছে…' : 'সাইন ইন হচ্ছে…');
    try {
      if (mode === 'up') {
        await AUTH.signUp(email, pass, ($('#a-name')?.value || '').trim());
        toast('স্বাগতম! অ্যাকাউন্ট তৈরি হয়েছে', 'ok');
        close(); refreshAuthUI(); go('dashboard');
      } else if (mode === 'reset') {
        await AUTH.resetPassword(email);
        toast('রিসেট লিংক পাঠানো হয়েছে (ইনবক্স দেখুন)', 'ok');
        mode = 'in'; render();
      } else {
        await AUTH.signIn(email, pass);
        toast('সাইন ইন সফল', 'ok');
        close(); refreshAuthUI(); go('dashboard');
      }
    } catch (e) {
      toast(authError(e), 'err');
      if (btn) btn.disabled = false;
    } finally { done(); }
  }

  function authError(e) {
    const m = (e && (e.message || e.error_description)) || 'কিছু একটা ভুল হয়েছে';
    if (/Invalid login credentials/i.test(m)) return 'ইমেইল বা পাসওয়ার্ড সঠিক নয়';
    if (/Email not confirmed/i.test(m)) return 'ইমেইল এখনো যাচাই হয়নি';
    if (/already registered|User already exists/i.test(m)) return 'এই ইমেইলে অ্যাকাউন্ট আছে — সাইন ইন করুন';
    if (/rate limit|too many/i.test(m)) return 'অনেকবার চেষ্টা হয়েছে — কিছুক্ষণ পরে আবার চেষ্টা করুন';
    return m;
  }

  const close = () => { $('#modal-root').innerHTML = ''; };

  /* email confirmation link can land back with tokens in the URL */
  async function handleRedirect() {
    if (!/[#?&](access_token|error_description)=/.test(location.hash + location.search)) return false;
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    if (h.get('error_description')) { toast(h.get('error_description').replace(/\+/g, ' '), 'err'); return true; }
    if (h.get('access_token')) {
      await AUTH.restore();
      toast('ইমেইল যাচাই সম্পন্ন — সাইন ইন হয়েছে', 'ok');
      history.replaceState(null, '', location.pathname + location.search);
      refreshAuthUI();
      return true;
    }
    return false;
  }

  return { open, close, handleRedirect, get mode() { return mode; } };
})();

/* ---------------------------------------------------------------- sidebar */
function refreshAuthUI() {
  const box = $('#auth-box');
  if (!box) return;
  if (AUTH.isSignedIn()) {
    const admin = AUTH.isAdmin();
    box.innerHTML = `
      <button class="acct" id="acct-btn" title="অ্যাকাউন্ট">
        <span class="avatar">${esc((AUTH.displayName() || '?').trim().charAt(0))}</span>
        <span class="acct-meta">
          <b>${esc(AUTH.displayName())}</b>
          <span class="tiny muted">${admin ? 'অ্যাডমিন' : 'শিক্ষক'}</span>
        </span>
        ${ic('chevron-down')}
      </button>`;
    $('#acct-btn').onclick = () => go('account');
  } else {
    box.innerHTML = `<button class="btn primary w-full" id="signin-btn">${ic('right-to-bracket')} শিক্ষক সাইন ইন</button>`;
    $('#signin-btn').onclick = () => AUTH_UI.open('in');
  }
  const navStaff = $('#nav-staff');
  if (navStaff) navStaff.classList.toggle('hidden', !AUTH.isTeacher());
  const navAdmin = $('#nav-admin');
  if (navAdmin) navAdmin.classList.toggle('hidden', !AUTH.isAdmin());
}

/* ---------------------------------------------------------------- account view */
function renderAccount() {
  if (!AUTH.isSignedIn()) {
    $('#view').innerHTML = `<div class="view-head"><div><h1>${ic('right-to-bracket')} অ্যাকাউন্ট</h1>
      <p class="muted" style="margin:0">শিক্ষক অ্যাকাউন্টে সাইন ইন করে ড্যাশবোর্ড, লেসন প্ল্যান ও ক্লাস টুলস ব্যবহার করুন।</p></div></div>
      <div class="card empty"><span class="big">${ic('lock')}</span><b>সাইন ইন করা নেই</b>
        <p class="muted">গেস্ট হিসেবে প্রশ্নব্যাংক, প্র্যাকটিস ও প্রশ্নপত্র সবই ব্যবহার করতে পারবেন।</p>
        <div class="row" style="justify-content:center"><button class="btn primary" onclick="AUTH_UI.open('in')">সাইন ইন</button>
        <button class="btn" onclick="AUTH_UI.open('up')">নতুন অ্যাকাউন্ট</button></div></div>`;
    return;
  }
  const p = AUTH.profile || {};
  const role = p.role || 'teacher';
  $('#view').innerHTML = `
    <div class="view-head"><div><h1>${ic('user')} আমার অ্যাকাউন্ট</h1>
      <p class="muted" style="margin:0">${esc(AUTH.email())}</p></div>
      <button class="btn danger" id="signout">${ic('right-from-bracket')} সাইন আউট</button></div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
      <div class="card"><h3>${ic('id-card')} প্রোফাইল</h3>
        <label class="f">পূর্ণ নাম</label><input class="input" id="p-name" value="${esc(p.full_name || '')}">
        <label class="f">বিদ্যালয়</label><input class="input" id="p-school" value="${esc(p.school || '')}">
        <label class="f">ভূমিকা</label>
        <input class="input" value="${role === 'admin' ? 'অ্যাডমিন — পূর্ণ অধিকার' : role === 'teacher' ? 'শিক্ষক' : 'শিক্ষার্থী'}" disabled>
        <div class="row-end mt"><button class="btn primary" id="p-save">${ic('floppy-disk')} সংরক্ষণ</button></div>
      </div>
      <div class="card"><h3>${ic('shield-halved')} অ্যাক্সেস</h3>
        <ul class="plain">
          <li>${role === 'admin' ? ic('circle-check') : ic('circle-xmark')} প্রশ্ন ও উত্তর ব্যবস্থাপনা (ড্যাশবোর্ড)</li>
          <li>${ic('circle-check')} লেসন প্ল্যান তৈরি ও সংরক্ষণ</li>
          <li>${ic('circle-check')} ক্লাস রুটিন, উপস্থিতি, নম্বর ও নোটিশ</li>
          <li>${ic('circle-check')} প্রশ্নপত্র তৈরি ও প্রিন্ট</li>
        </ul>
        ${role === 'admin'
          ? `<p class="tiny muted">আপনি প্রথম ব্যবহারকারী, তাই অ্যাডমিন। নতুন শিক্ষকদের রোল অ্যাডমিন ড্যাশবোর্ড → ব্যবহারকারী থেকে বদলানো যাবে।</p>`
          : `<p class="tiny muted">প্রশ্ন সম্পাদনার জন্য অ্যাডমিনের অনুমতি দরকার।</p>`}
        <div class="row"><button class="btn" id="a-pp">পাসওয়ার্ড বদলান</button></div>
      </div>
    </div>`;

  $('#signout').onclick = async () => {
    const done = LOADER.start('সাইন আউট হচ্ছে…');
    await AUTH.signOut(); done();
    refreshAuthUI(); toast('সাইন আউট হয়েছে'); go('home');
  };
  $('#p-save').onclick = async () => {
    const done = LOADER.start('সংরক্ষণ হচ্ছে…');
    try {
      await AUTH.updateProfile({ full_name: $('#p-name').value.trim(), school: $('#p-school').value.trim() });
      done(); refreshAuthUI(); toast('প্রোফাইল সংরক্ষিত', 'ok');
    } catch (e) { done(); toast(e.message || 'সংরক্ষণ ব্যর্থ', 'err'); }
  };
  $('#a-pp').onclick = async () => {
    const pass = prompt('নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)');
    if (!pass) return;
    if (pass.length < 6) return toast('পাসওয়ার্ড ছোট', 'err');
    const done = LOADER.start('পাসওয়ার্ড বদলানো হচ্ছে…');
    try {
      const { error } = await AUTH.client.auth.updateUser({ password: pass });
      if (error) throw error;
      done(); toast('পাসওয়ার্ড বদলানো হয়েছে', 'ok');
    } catch (e) { done(); toast(e.message || 'ব্যর্থ', 'err'); }
  };
}
