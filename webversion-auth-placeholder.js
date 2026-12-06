(function () {
  const SUPABASE_URL = 'https://lyepelkskwdgtuxiuoeo.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_Cvf2I4_-w96OttIJ6FQh-Q_1AFYh44X';
  const REDIRECT_URL = 'https://nutripate.github.io/webversion/';

  if (!window.supabase || typeof window.supabase.createClient !== 'function') return;

  // Supabase email OTP can take several seconds when its mail provider is slow.
  // Keep the UI responsive while allowing enough time for the request to finish.
  const AUTH_TIMEOUT_MS = 45000;
  const timeoutMessage = 'Сервер входа не ответил за 45 секунд. Проверьте соединение и попробуйте ещё раз.';
  async function boundedFetch(url, options = {}) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    const signal = options.signal;
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, AUTH_TIMEOUT_MS);
    try { return await fetch(url, { ...options, signal: controller.signal }); }
    catch (error) {
      if (controller.signal.aborted && !signal?.aborted) throw new Error(timeoutMessage);
      throw error;
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
  }
  async function boundedAuth(operation) {
    let timer;
    try {
      return await Promise.race([operation, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(timeoutMessage)), AUTH_TIMEOUT_MS);
      })]);
    } finally { clearTimeout(timer); }
  }

  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    global: { fetch: boundedFetch },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  });

  let accountEmail = '';
  let pushTimer = 0;
  let lastPayload = '';
  let lastRemoteAt = '';
  let syncing = false;
  let localRev = 0;
  let pendingEmail = '';
  let pendingMode = '';
  let pendingName = '';
  let authMode = 'login';
  let realtimeUid = '';
  let stateChannel = null;
  const AUTH_FROZEN = false;

  const style = document.createElement('style');
  style.textContent = `
    .welcome-login-form{text-align:left}
    .web-auth-login{margin-top:14px}
    .web-auth-screen{padding:8px 0 24px}
    .web-auth-back{border:0;background:transparent;padding:0;margin:0 0 18px;color:#07383a;font:18px Montserrat,sans-serif}
    .web-auth-screen h1{margin:0 0 8px;font:30px Montserrat,sans-serif;color:#07383a}
    .web-auth-screen>p{color:#53716f;margin:0 0 20px}
    .web-auth-form{display:grid;gap:12px}
    .web-auth-form label{display:grid;gap:6px;color:#53716f;font-size:13px}
    .web-auth-form input[type=text],.web-auth-form input[type=email]{width:100%;box-sizing:border-box;border:1px solid #d8e5e1;border-radius:14px;padding:14px 15px;background:#fff;color:#07383a;font:16px Montserrat,sans-serif}
    .web-auth-code{letter-spacing:0}
    .web-auth-note{font-size:12px;color:#53716f;margin-top:14px}
    .web-auth-error{color:#9b3b3b}
    .web-account-pro-status{display:grid;gap:4px;margin:12px 0;padding:14px 16px;border:1px solid #cce5df;border-radius:14px;background:#effaf8;color:#07383a}
    .web-account-pro-status b{font:600 14px Montserrat,sans-serif}
    .web-account-pro-status span{color:#405f5c;font:14px/1.45 Montserrat,sans-serif}
    .web-auth-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .web-auth-actions .primary,.web-auth-actions .soft-button{width:100%;min-height:48px}
    .web-auth-form label.web-auth-consent{display:flex;align-items:flex-start;gap:10px;color:#07383a;font-size:14px}
    .web-auth-consent input{width:18px;height:18px;margin-top:2px;accent-color:#12b6b8;flex:none}
    .web-auth-consent a{color:#0a8f8c;text-decoration:underline;text-underline-offset:2px}
    .web-auth-start{margin:18px 0 0;padding:14px;border:1px solid #d8e5e1;border-radius:16px;background:#f3fffd}
    .web-auth-start-title{margin:0 0 10px;text-align:center;color:#07383a;font:600 16px Montserrat,sans-serif}
    .account-pointer{display:grid;justify-items:center;gap:2px;margin:4px 0 18px;color:#0a8f8c;text-align:center}
    .account-pointer b{font-size:32px;line-height:1;font-weight:700}
    .account-pointer span{color:#53716f;font-size:14px}
    .web-own-name{display:grid;gap:6px;color:#53716f;font:14px Montserrat,sans-serif}
    .web-own-name input{width:100%;box-sizing:border-box;border:1px solid #d8e5e1;border-radius:14px;padding:14px 15px;background:#fff;color:#07383a;font:16px Montserrat,sans-serif}
    #accountAnchor .primary,#accountAnchor .soft-button{width:100%;min-height:48px;margin-top:8px}
    #appMain{padding-bottom:140px}
    #accountAnchor{scroll-margin-bottom:140px}
  `;
  document.head.appendChild(style);

  const oldBar = document.getElementById('emailSuggest');
  if (oldBar) oldBar.remove();
  document.body.classList.remove('has-email-suggest');

  function htmlEscape(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function ownerName() {
    if (typeof state !== 'undefined' && state.owner && state.owner.name) return state.owner.name;
    return '';
  }

  function ownNameForm() {
    return `<label class="web-own-name">Ваше имя<input id="webOwnName" type="text" maxlength="80" autocomplete="name" value="${htmlEscape(ownerName())}" placeholder="Как к вам обращаться"></label><button class="primary full" type="button" data-web-auth="rename">Сохранить имя</button>`;
  }

  const authScreen = () => {
    if (authMode === 'account' && accountEmail) {
      return `<section class="web-auth-screen"><button class="web-auth-back" type="button" data-web-auth="back">‹ Назад</button><h1>Аккаунт</h1><div class="web-account-pro-status"><b>${htmlEscape(proStatus().title)}</b><span>${htmlEscape(proStatus().detail)}</span></div><p>Укажите почту и запросите одноразовый код. Пароль не нужен.</p><div class="web-auth-form"><label>Почта<input id="webAuthEmail" type="email" autocomplete="email" value="${htmlEscape(accountEmail)}" placeholder="you@example.com"></label><label>Одноразовый код<input id="webAuthCode" class="web-auth-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></label><button class="soft-button full" type="button" data-web-auth="login">Получить код</button><button class="primary full" type="button" data-web-auth="enter">Войти</button>${ownNameForm()}<button class="soft-button full" type="button" data-web-auth="logout">Выйти</button></div><p class="web-auth-note" id="webAuthNote">Код приходит письмом от NutriPate.</p></section>`;
    }
    if (authMode === 'signup') {
      return `<section class="web-auth-screen"><button class="web-auth-back" type="button" data-web-auth="back">‹ Назад</button><h1>Создать аккаунт</h1><p>Имя, почта и одноразовый пароль из письма.</p><div class="web-auth-form"><label>Имя<input id="webAuthName" type="text" autocomplete="name" placeholder="Как к вам обращаться"></label><label>Почта<input id="webAuthEmail" type="email" autocomplete="email" placeholder="you@example.com"></label><label>Одноразовый пароль<input id="webAuthCode" class="web-auth-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></label><label class="web-auth-consent"><input id="webAuthConsent" type="checkbox"><a class="consent-policy-link" href="https://nutripate.github.io/privacy-policy-2026.pdf" target="_blank" rel="noopener">Я согласен(на) на обработку персональных данных</a></label><button class="soft-button full" type="button" data-web-auth="signup">Получить код</button><button class="primary full" type="button" data-web-auth="create">Создать аккаунт</button></div><p class="web-auth-note" id="webAuthNote">Без галочки аккаунт не создаётся.</p></section>`;
    }
    return `<section class="web-auth-screen"><button class="web-auth-back" type="button" data-web-auth="back">‹ Назад</button><h1>Вход</h1><p>Почта и одноразовый код из письма.</p><div class="web-auth-form"><label>Почта<input id="webAuthEmail" type="email" autocomplete="email" placeholder="you@example.com"></label><label>Одноразовый код<input id="webAuthCode" class="web-auth-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></label><button class="soft-button full" type="button" data-web-auth="login">Получить код</button><div class="web-auth-actions"><button class="primary full" type="button" data-web-auth="enter">Войти</button><button class="soft-button full" type="button" data-web-auth="open-signup">Создать аккаунт</button></div></div><p class="web-auth-note" id="webAuthNote">Код приходит письмом от NutriPate.</p></section>`;
  };

  function listenAccountState(uid) {
    if (!uid || realtimeUid === uid) return;
    realtimeUid = uid;
    if (stateChannel) client.removeChannel(stateChannel);
    stateChannel = client.channel('nutripate-state-' + uid)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_states', filter: 'user_id=eq.' + uid }, () => {
        setTimeout(() => pullAccount().catch(() => {}), 0);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'subscriptions', filter: 'auth_user_id=eq.' + uid }, () => {
        setTimeout(() => pullAccount().catch(() => {}), 0);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'subscriptions', filter: 'user_id=eq.' + uid }, () => {
        setTimeout(() => pullAccount().catch(() => {}), 0);
      })
      .subscribe();
  }

  function showAuth(mode) {
    if (AUTH_FROZEN && !accountEmail) {
      if (typeof toast === 'function') toast('Регистрация и вход временно приостановлены.');
      return;
    }
    if (mode === 'login' || mode === 'signup') authMode = mode;
    state.authScreen = authMode === "signup" ? "register" : "login";
    if (typeof modal !== 'undefined' && modal && modal.open && typeof modal.close === 'function') modal.close();
    const main = document.getElementById('appMain');
    if (main) main.innerHTML = authScreen();
    const bar = document.getElementById('emailSuggest');
    if (bar) bar.remove();
  }

  window.nutripateOpenAuth = showAuth;

  const welcomeScreen = () => `<section class="welcome-screen"><div class="welcome-brand">Nutri<span>Pate</span></div><h1>Добро пожаловать!</h1><img class="welcome-art" src="assets/welcome_pets.png" alt="Питомцы рядом"><h2>Здесь будет день<br>вашего питомца</h2><p class="welcome-lead">Всего один профиль — и важное всегда под рукой: корм, порция и время кормления.</p><button class="primary" data-action="start-onboarding">Добавить первого питомца</button><div class="web-auth-form welcome-login-form"><label>Почта<input id="webAuthEmail" type="email" autocomplete="email" placeholder="you@example.com"></label><label>Одноразовый код<input id="webAuthCode" class="web-auth-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></label><button class="soft-button full" type="button" data-web-auth="login">Получить код</button><div class="web-auth-actions"><button class="primary full" type="button" data-web-auth="enter">Войти</button><button class="soft-button full" type="button" data-web-auth="open-signup">Создать аккаунт</button></div><p class="web-auth-note" id="webAuthNote">Код приходит письмом от NutriPate.</p></div><div class="welcome-example"><b>Что понадобится</b><p>Возраст, вес, активность и особенности здоровья.</p></div></section>`;

  try { viewWelcome = welcomeScreen; } catch (e) {}

  function accountButtons() {
    if (accountEmail) return `<button class="soft-button" type="button" data-web-auth="open-login">Аккаунт</button>`;
    return `<button class="primary" type="button" data-web-auth="open-login">Войти</button>`;
  }

  function decorateWelcome() {
    const main = document.getElementById("appMain");
    if (!main) return;
    const section = main.querySelector(".welcome-screen");
    if (!section || section.querySelector("#webAuthCode")) return;
    const addPet = section.querySelector("[data-action='start-onboarding']");
    if (!addPet) return;
    const box = document.createElement("div");
    box.className = "web-auth-form welcome-login-form";
    box.innerHTML = '<label>Почта<input id="webAuthEmail" type="email" autocomplete="email" placeholder="you@example.com"></label><label>Одноразовый код<input id="webAuthCode" class="web-auth-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></label><button class="soft-button full" type="button" data-web-auth="login">Получить код</button><div class="web-auth-actions"><button class="primary full" type="button" data-web-auth="enter">Войти</button><button class="soft-button full" type="button" data-web-auth="open-signup">Создать аккаунт</button></div><p class="web-auth-note" id="webAuthNote">Код приходит письмом от NutriPate.</p>';
    addPet.insertAdjacentElement("afterend", box);
  }

  function markAccountNav() {
    const more = document.querySelector(".nav-item[data-tab='more']");
    if (!more) return;
    // Account status is shown inside the account section. The red exclamation
    // was confusing and looked like an application error to signed-out users.
    more.querySelectorAll(".nav-alert").forEach((badge) => badge.remove());
  }

  function accountSection() {
    if (accountEmail) {
      const pro = proStatus();
      return `<section class="more-section" id="accountAnchor"><h2>Аккаунт</h2><p class="muted">Почта ${htmlEscape(accountEmail)}</p><div class="web-account-pro-status"><b>${htmlEscape(pro.title)}</b><span>${htmlEscape(pro.detail)}</span></div>${ownNameForm()}<button class="soft-button full" type="button" data-web-auth="logout">Выйти</button></section>`;
    }
    return `<section class="more-section" id="accountAnchor"><h2>Аккаунт</h2><p class="muted">Имя, почта и одноразовый пароль из письма.</p><div class="web-auth-actions"><button class="primary full" type="button" data-web-auth="open-login">Войти</button><button class="soft-button full" type="button" data-web-auth="open-signup">Создать аккаунт</button></div></section>`;
  }

  function proStatus() {
    const active = window.nutripateProIsActive?.(state) || false;
    if (!active) return { title: 'PRO не активен', detail: 'На этом аккаунте нет подтверждённой действующей подписки.' };
    if (typeof window.nutripateProStatus === 'function') return window.nutripateProStatus();
    return { title: 'PRO активен', detail: 'Подписка подтверждена для этого аккаунта.' };
  }

  window.nutripateProIsActive = function (value = state) {
    const token = String(value && value.account && value.account.token || '');
    let userId = '';
    try {
      const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      userId = JSON.parse(atob(payload + '='.repeat((4 - payload.length % 4) % 4))).sub || '';
    } catch (_) {}
    const until = Date.parse(value && value.proUntil || '');
    return Boolean(value && value.pro && userId && value.proVerifiedFor === userId && Number.isFinite(until) && until > Date.now());
  };

  function accountPointer() {
    return "";
  }

  if (typeof viewMore === 'function') {
    const previousViewMore = viewMore;
    viewMore = function () { return accountSection() + previousViewMore(); };
  }

  function note(text, isError) {
    window.__authNote = text;
    const el = document.getElementById('webAuthNote');
    if (!el) { if (typeof toast === 'function') toast(text); return; }
    el.textContent = text;
    el.classList.toggle('web-auth-error', !!isError);
  }

  function explain(error) {
    const message = String(error && (error.message || error) || '');
    const lower = message.toLowerCase();
    if (/[А-Яа-яЁё]/.test(message)) return message;
    if (lower.includes('fetch') || lower.includes('network') || lower.includes('timeout') || lower.includes('abort') || lower.includes('lock')) return 'Не удалось связаться с сервером входа. Проверьте интернет и повторите запрос.';
    if (error?.code === 'over_email_send_rate_limit') return 'Сервис временно ограничил отправку писем. Попробуйте позже.';
    if (lower.includes('error sending') || lower.includes('smtp')) return 'Почтовый сервис не смог отправить код. Попробуйте позже.';
    const seconds = message.match(/(\d+)\s*second/i);
    if (lower.includes('rate') || lower.includes('once every') || lower.includes('security purposes')) return 'Вы сможете повторно запросить код через ' + (seconds ? seconds[1] : '60') + ' секунд.';
    if (lower.includes('otp') || lower.includes('expired') || lower.includes('token has')) return 'Этот код уже не действует. Нажмите «Получить код» и введите цифры из самого нового письма. Предыдущее письмо после этого не подойдёт.';
    if (lower.includes('email')) return 'Проверьте адрес почты.';
    if (/[А-Яа-яЁё]/.test(message)) return message;
    return 'Не получилось. Попробуйте ещё раз.';
  }

  function sameRow(left, right) {
    return ['date', 'time', 'at', 'kind', 'grams', 'kcal', 'text', 'name', 'weightKg', 'kg'].every((key) => left[key] === right[key]);
  }

  function mealCode(value) {
    const text = String(value || '').trim().toLowerCase();
    if (text === 'morning' || text.startsWith('утр')) return 'morning';
    if (text === 'day' || text.startsWith('дн')) return 'day';
    if (text === 'evening' || text.startsWith('веч')) return 'evening';
    return String(value || '');
  }

  function feedIdentity(row, petId) {
    const kind = (row && row.kind) || 'feed';
    if (kind === 'feed') return [petId, row.date, 'feed', mealCode(row.meal), row.foodId || row.name || ''].join('|');
    return [petId, row.date, kind, row.at || row.time || '', row.grams || '', row.text || row.name || ''].join('|');
  }

  function mirrorHistory(source, prefer) {
    const state = Object.assign({}, source || {});
    const feedDiary = Object.assign({}, state.feedDiary || {});
    let entries = Array.isArray(state.feedEntries) ? state.feedEntries.slice() : [];
    const removed = new Set((state.removedFeedIds || []).map(String));
    void prefer;
    entries.forEach((entry) => {
      if (!entry || !entry.petId) return;
      const row = { id: entry.id || [entry.petId, entry.date, entry.time || entry.at || '', entry.kind || 'feed', entry.meal || '', entry.grams || '', entry.text || ''].join('|'), date: entry.date, at: entry.at || entry.time || '', kind: entry.kind || 'feed', meal: (entry.kind || 'feed') === 'feed' ? mealCode(entry.meal) : (entry.meal || entry.kind || 'feed'), name: entry.name || entry.foodName || '', grams: entry.grams, kcal: entry.kcal, text: entry.text || '', foodId: entry.foodId, batch: entry.batch };
      if (removed.has(String(row.id))) return;
      const bucket = (feedDiary[entry.petId] || []).slice();
      if (!bucket.some((item) => item && feedIdentity(item, entry.petId) === feedIdentity(row, entry.petId))) bucket.push(row);
      feedDiary[entry.petId] = bucket;
    });
    const seen = new Set();
    const mergedEntries = [];
    Object.keys(feedDiary).forEach((petId) => {
      const kept = [];
      (feedDiary[petId] || []).forEach((row) => {
        if (!row) return;
        if ((row.kind || 'feed') === 'feed') row.meal = mealCode(row.meal);
        if (!row.id) row.id = [petId, row.date, row.at || row.time || '', row.kind || 'feed', row.meal || '', row.grams || '', row.text || ''].join('|');
        const slot = feedIdentity(row, petId);
        if (removed.has(String(row.id)) || removed.has(slot) || seen.has(slot)) return;
        seen.add(slot);
        kept.push(row);
        mergedEntries.push({ id: row.id, petId, date: row.date, time: row.at || row.time || '', kind: row.kind || 'feed', meal: row.meal || '', name: row.name || row.text || '', foodName: row.name || '', grams: row.grams, kcal: row.kcal, text: row.text || '', foodId: row.foodId, batch: row.batch });
      });
      if (kept.length) feedDiary[petId] = kept;
      else delete feedDiary[petId];
    });
    state.feedDiary = feedDiary;
    state.feedEntries = mergedEntries;
    return mirrorWeights(state);
  }

  function mirrorWeights(state) {
    const weightDiary = Object.assign({}, state.weightDiary || {});
    (Array.isArray(state.weights) ? state.weights : []).forEach((item) => {
      if (!item || !item.petId) return;
      const row = { date: item.date, weightKg: item.weightKg != null ? item.weightKg : item.kg, note: item.note || '', time: item.time || '' };
      const bucket = (weightDiary[item.petId] || []).slice();
      if (!bucket.some((saved) => saved && sameRow(saved, row))) bucket.push(row);
      weightDiary[item.petId] = bucket;
    });
    const seenWeights = new Set();
    const flat = [];
    Object.keys(weightDiary).forEach((petId) => {
      (weightDiary[petId] || []).forEach((row) => {
        if (!row) return;
        const kg = row.weightKg != null ? row.weightKg : row.kg;
        const marker = [petId, row.date, row.time || '', kg].join('|');
        if (seenWeights.has(marker)) return;
        seenWeights.add(marker);
        flat.push({ petId, date: row.date, kg, note: row.note || '', time: row.time || '' });
      });
    });
    state.weightDiary = weightDiary;
    state.weights = flat;
    return state;
  }

  function slim(source) {
    const state = JSON.parse(JSON.stringify(source || {}));
    delete state.account;
    delete state.authScreen;
    state.pets = (Array.isArray(state.pets) ? state.pets : []).map((pet) => {
      const copy = Object.assign({}, pet);
      if (typeof copy.photo === 'string' && copy.photo.startsWith('data:')) delete copy.photo;
      return copy;
    });
    state.owner = Object.assign({ name: '', email: '', privacyConsent: false }, state.owner || {});
    return mirrorHistory(state);
  }

  function entryKey(item) {
    if (!item || typeof item !== 'object') return '';
    return item.id || [item.petId, item.date, item.time, item.kind, item.grams, item.kcal, item.kg, item.note].join('|');
  }

  function union(localItems, remoteItems) {
    const map = new Map();
    for (const item of [...(remoteItems || []), ...(localItems || [])]) {
      const key = entryKey(item);
      if (key) map.set(key, item);
    }
    return [...map.values()];
  }

  function catalogBreeds(species) {
    const key = species === "dog" ? "dogs" : "cats";
    const data = typeof breedCatalogData !== "undefined" && breedCatalogData[key];
    if (Array.isArray(data) && data.length) return data.map((item) => ({ id: item.id, name: item.name }));
    if (typeof breedEntries === "function") {
      return breedEntries(species === "dog" ? "dog" : "cat").map((item) => ({ id: item.id, name: item.name }));
    }
    return [];
  }

  function alignBreed(pet) {
    if (!pet || typeof pet !== "object") return pet;
    const list = catalogBreeds(pet.species);
    const id = String(pet.breedId || "");
    const label = String(pet.breedLabel || pet.breed || "").trim();
    const found = list.find((item) => item.name === label) || list.find((item) => item.id === id);
    if (!found) return pet;
    pet.breedId = found.id;
    pet.breed = found.name;
    pet.breedLabel = found.name;
    return pet;
  }

  function alignAllBreeds() {
    if (typeof state === "undefined" || !Array.isArray(state.pets)) return false;
    let changed = false;
    state.pets.forEach((pet) => {
      const before = [pet.breedId, pet.breed, pet.breedLabel].join("|");
      alignBreed(pet);
      if ([pet.breedId, pet.breed, pet.breedLabel].join("|") !== before) changed = true;
    });
    return changed;
  }

  function stampOf(value) {
    const text = value && (value.updatedAt || value.savedAt) || "";
    const time = Date.parse(text);
    return Number.isFinite(time) ? time : 0;
  }

  function realFood(value) {
    const text = String(value || '').trim();
    return text && text !== '__not_selected__' ? text : '';
  }

  function laterStamp(left, right) {
    return String(left || '') >= String(right || '') ? String(left || '') : String(right || '');
  }

  function mergeStates(local, remote, email, proOnAccount, allowDraftClaim = false) {
    local = local || {};
    remote = remote || {};
    const localEmail = String(local.owner && local.owner.email || '').trim().toLowerCase();
    const sessionEmail = String(email || '').trim().toLowerCase();
    const otherPerson = Boolean(localEmail && sessionEmail && localEmail !== sessionEmail);
    const closed = Boolean(local.sessionClosed && stampOf(remote) > 0);
    const remoteIsCurrent = stampOf(remote) > 0 && stampOf(remote) >= stampOf(local);
    // A current cloud snapshot is authoritative. Never carry anonymous or
    // previous-account pets into a login; only fresh signup may claim a draft.
    const isolated = otherPerson || closed || remoteIsCurrent || Boolean(sessionEmail && !localEmail && !allowDraftClaim);
    const remoteWins = isolated || remoteIsCurrent;
    const removedPets = new Set((isolated ? (remote.removedPetIds || []) : [...(local.removedPetIds || []), ...(remote.removedPetIds || [])]).map(String));
    const tombs = Object.assign({}, remote.petTombstones || {}, isolated ? {} : (local.petTombstones || {}));
    Object.keys(tombs).forEach((id) => removedPets.add(String(id)));
    const petSource = isolated ? [[remote, remote.savedAt || remote.updatedAt || '']] : [[local, local.savedAt || local.updatedAt || ''], [remote, remote.savedAt || remote.updatedAt || '']];
    const byId = new Map();
    const petSide = new Map();
    for (const pair of petSource) {
      const side = pair[0] || {};
      const sideSaved = pair[1] || '';
      for (const pet of side.pets || []) {
        if (!pet || !pet.id || removedPets.has(String(pet.id))) continue;
        const previous = byId.get(pet.id);
        if (!previous) {
          byId.set(pet.id, Object.assign({}, pet));
          petSide.set(pet.id, sideSaved);
          continue;
        }
        const previousStamp = String(previous.updatedAt || '');
        const incomingStamp = String(pet.updatedAt || '');
        const takeIncoming = incomingStamp !== previousStamp ? incomingStamp > previousStamp : sideSaved >= (petSide.get(pet.id) || '');
        const winner = takeIncoming ? pet : previous;
        const other = takeIncoming ? previous : pet;
        const mergedPet = Object.assign({}, winner, { photo: winner.photo || other.photo || null });
        if (String(other.breedSetAt || "") > String(winner.breedSetAt || "")) {
          mergedPet.breed = other.breed;
          mergedPet.breedId = other.breedId;
          mergedPet.breedLabel = other.breedLabel;
          mergedPet.breedSetAt = other.breedSetAt;
        }
        byId.set(pet.id, mergedPet);
        if (takeIncoming) petSide.set(pet.id, sideSaved);
      }
    }
    const pets = [...byId.values()].map(alignBreed);
    const petIds = new Set(pets.map((pet) => pet.id));
    const owner = Object.assign({ name: '', email: '', privacyConsent: false }, remote.owner || {}, isolated ? {} : (local.owner || {}));
    const localOwnerAt = String(local.ownerUpdatedAt || '');
    const remoteOwnerAt = String(remote.ownerUpdatedAt || '');
    if (local.owner && local.owner.name && localOwnerAt && localOwnerAt >= remoteOwnerAt) owner.name = local.owner.name;
    else if (!(owner.name) && remote.owner && remote.owner.name) owner.name = remote.owner.name;
    if (email) owner.email = email;
    // Cached state flags can leak across accounts; only the authenticated
    // subscriptions lookup is allowed to grant PRO.
    const pro = Boolean(proOnAccount);
    const proPlan = pro ? (remote.proPlan || local.proPlan || 'account') : null;
    const source = remoteWins ? remote : local;
    const localActiveAt = String(local.activePetAt || '');
    const remoteActiveAt = String(remote.activePetAt || '');
    const activeSide = isolated ? remote : ((localActiveAt || remoteActiveAt)
      ? (localActiveAt > remoteActiveAt ? local : remote)
      : (pets.some((pet) => pet.id === remote.activePetId) ? remote : (pets.some((pet) => pet.id === local.activePetId) ? local : source)));
    const activePetId = pets.some((pet) => pet.id === activeSide.activePetId)
      ? activeSide.activePetId
      : (pets.some((pet) => pet.id === source.activePetId) ? source.activePetId : ((pets[0] && pets[0].id) || null));
    const localSaved = local.savedAt || local.updatedAt || '';
    const remoteSaved = remote.savedAt || remote.updatedAt || '';
    const mergePerPetMap = (key) => {
      const merged = {};
      if (isolated) return Object.assign({}, remote[key] || {});
      [local, remote].forEach((side) => {
        Object.entries(side[key] || {}).forEach(([id, value]) => {
          if (!petIds.has(id)) return;
          const prev = merged[id];
          const sideSaved = side === remote ? remoteSaved : localSaved;
          const stamp = value && typeof value === 'object'
            ? String(value.updatedAt || value.updated_at || value.savedAt || sideSaved)
            : String(sideSaved);
          if (!prev || stamp >= prev.stamp) merged[id] = { stamp, value };
        });
      });
      return Object.fromEntries(Object.entries(merged).map(([id, item]) => [id, item.value]));
    };
    const barcodeMap = {};
    const barcodeMapAt = {};
    (isolated ? [remote] : [local, remote]).forEach((side) => {
      Object.entries(side.barcodeMap || {}).forEach(([rawCode, foodId]) => {
        const code = String(rawCode || '').replace(/[^0-9a-z]/gi, '').toUpperCase();
        if (!code || !foodId) return;
        const sideSaved = side === remote ? remoteSaved : localSaved;
        const stamp = String((side.barcodeMapAt || {})[rawCode] || (side.barcodeMapAt || {})[code] || sideSaved);
        if (stamp >= (barcodeMapAt[code] || '')) {
          barcodeMap[code] = String(foodId);
          barcodeMapAt[code] = stamp;
        }
      });
    });
    const feedDiary = {};
    const weightDiary = {};
    if (!isolated) {
      [local, remote].forEach((side) => {
        Object.keys(side.feedDiary || {}).forEach((id) => { feedDiary[id] = (feedDiary[id] || []).concat(side.feedDiary[id] || []); });
        Object.keys(side.weightDiary || {}).forEach((id) => { weightDiary[id] = (weightDiary[id] || []).concat(side.weightDiary[id] || []); });
      });
    }
    const history = mirrorHistory(isolated ? remote : {
      feedDiary,
      feedEntries: [...(local.feedEntries || []), ...(remote.feedEntries || [])],
      weightDiary,
      weights: [...(local.weights || []), ...(remote.weights || [])],
      removedFeedIds: [...new Set([...(local.removedFeedIds || []), ...(remote.removedFeedIds || [])].map(String))],
    });
    const selectedFoods = {};
    const foodSetAt = {};
    const foodClearedAt = {};
    const ration = {};
    const rationSetAt = {};
    const foodPets = new Set([...petIds, ...Object.keys(local.selectedFoods || {}), ...Object.keys(remote.selectedFoods || {}), ...Object.keys(local.ration || {}), ...Object.keys(remote.ration || {})]);
    foodPets.forEach((petId) => {
      if (!petIds.has(petId)) return;
      const localFood = realFood((local.selectedFoods || {})[petId]);
      const remoteFood = realFood((remote.selectedFoods || {})[petId]);
      const localSet = ((local.foodSetAt || {})[petId]) || (localFood ? localSaved : '');
      const remoteSet = ((remote.foodSetAt || {})[petId]) || (remoteFood ? remoteSaved : '');
      const clearAt = isolated ? String((remote.foodClearedAt || {})[petId] || '') : laterStamp((local.foodClearedAt || {})[petId], (remote.foodClearedAt || {})[petId]);
      let chosen = null;
      let chosenAt = '';
      if (isolated) {
        chosen = remoteFood || null;
        chosenAt = remoteSet || remoteSaved;
      } else if (localFood && remoteFood && localFood !== remoteFood) {
        chosen = (remoteSet || localSet) ? (remoteSet >= localSet ? remoteFood : localFood) : (remoteSaved >= localSaved ? remoteFood : localFood);
        chosenAt = laterStamp(laterStamp(localSet, remoteSet), remoteSaved >= localSaved ? remoteSaved : localSaved);
      } else if (localFood || remoteFood) {
        chosen = localFood || remoteFood;
        chosenAt = laterStamp(localSet, remoteSet) || (localFood ? localSaved : remoteSaved);
      }
      if (chosen && clearAt && clearAt >= chosenAt) chosen = null;
      if (chosen) {
        selectedFoods[petId] = chosen;
        if (chosenAt) foodSetAt[petId] = chosenAt;
        const localRation = (local.ration || {})[petId];
        const remoteRation = (remote.ration || {})[petId];
        const localRationAt = String((local.rationSetAt || {})[petId] || '');
        const remoteRationAt = String((remote.rationSetAt || {})[petId] || '');
        const pickedRation = (localRationAt || remoteRationAt)
          ? (remoteRationAt >= localRationAt ? remoteRation : localRation)
          : (remoteSaved >= localSaved && remoteRation ? remoteRation : (localRation || remoteRation));
        if (pickedRation && pickedRation.secondaryId) ration[petId] = Object.assign({}, pickedRation);
        const pickedAt = remoteRationAt >= localRationAt ? (remoteRationAt || localRationAt) : (localRationAt || remoteRationAt);
        if (pickedAt) rationSetAt[petId] = pickedAt;
      } else if (clearAt) foodClearedAt[petId] = clearAt;
    });
    const favoritesByPet = {};
    const favoriteOnAt = {};
    const removedFavorites = {};
    if (!isolated) {
      const favPets = new Set([...Object.keys(local.favoritesByPet || {}), ...Object.keys(remote.favoritesByPet || {}), ...Object.keys(local.favoriteOnAt || {}), ...Object.keys(remote.removedFavorites || {})]);
      favPets.forEach((petId) => {
        if (!petIds.has(petId)) return;
        const ids = new Set([...(local.favoritesByPet && local.favoritesByPet[petId] || []), ...(remote.favoritesByPet && remote.favoritesByPet[petId] || [])].map(String));
        Object.keys((local.favoriteOnAt || {})[petId] || {}).forEach((id) => ids.add(id));
        Object.keys((remote.favoriteOnAt || {})[petId] || {}).forEach((id) => ids.add(id));
        Object.keys((local.removedFavorites || {})[petId] || {}).forEach((id) => ids.add(id));
        Object.keys((remote.removedFavorites || {})[petId] || {}).forEach((id) => ids.add(id));
        const kept = [];
        ids.forEach((foodId) => {
          const onTime = laterStamp(((local.favoriteOnAt || {})[petId] || {})[foodId], ((remote.favoriteOnAt || {})[petId] || {})[foodId]);
          const offTime = laterStamp(((local.removedFavorites || {})[petId] || {})[foodId], ((remote.removedFavorites || {})[petId] || {})[foodId]);
          const presentLocal = ((local.favoritesByPet || {})[petId] || []).map(String).includes(foodId);
          const presentRemote = ((remote.favoritesByPet || {})[petId] || []).map(String).includes(foodId);
          const on = laterStamp(laterStamp(onTime, presentLocal ? localSaved : ''), presentRemote ? remoteSaved : '');
          if (on && on >= offTime) {
            kept.push(foodId);
            favoriteOnAt[petId] = Object.assign({}, favoriteOnAt[petId], { [foodId]: on });
          } else if (offTime) {
            removedFavorites[petId] = Object.assign({}, removedFavorites[petId], { [foodId]: offTime });
          }
        });
        if (kept.length) favoritesByPet[petId] = kept;
      });
    } else {
      Object.assign(favoritesByPet, remote.favoritesByPet || {});
    }
    const state = {
      pets,
      activePetId,
      activePetAt: isolated ? remoteActiveAt : laterStamp(localActiveAt, remoteActiveAt),
      onboardingDone: pets.length > 0,
      owner,
      ownerUpdatedAt: localOwnerAt >= remoteOwnerAt ? localOwnerAt : remoteOwnerAt,
      selectedFoods,
      foodSetAt,
      foodClearedAt,
      ration,
      rationSetAt,
      favoritesByPet,
      favoriteOnAt,
      removedFavorites,
      favorites: [],
      removedPetIds: isolated ? (remote.removedPetIds || []) : [...removedPets],
      petTombstones: tombs,
      removedFeedIds: history.removedFeedIds || [],
      feedEntries: (history.feedEntries || []).filter((item) => item && petIds.has(item.petId)),
      weights: (history.weights || []).filter((item) => item && petIds.has(item.petId)),
      feedDiary: history.feedDiary || {},
      weightDiary: history.weightDiary || {},
      diaryDay: source.diaryDay || null,
      reminders: Object.assign({}, source.reminders || {}),
      stock: mergePerPetMap('stock'),
      barcodeMap,
      barcodeMapAt,
      savedAt: remoteWins ? (remote.updatedAt || remote.savedAt || new Date().toISOString()) : (local.savedAt || new Date().toISOString()),
      sessionClosed: false,
      pro,
      proPlan,
      proMonths: pro ? (source.proMonths || null) : null,
    };
    ["selectedFoods", "ration", "rationSetAt", "favoritesByPet", "feedDiary", "weightDiary", "stock"].forEach((key) => {
      Object.keys(state[key] || {}).forEach((id) => { if (!petIds.has(id)) delete state[key][id]; });
    });
    const before = JSON.stringify(slim(remote));
    const after = JSON.stringify(slim(state));
    return { state, changed: before !== after, needsApply: JSON.stringify(slim(local)) !== after, isolated };
  }

  async function pushAccount() {
    if (typeof window.nutripateReadState !== 'function') return;
    const { data } = await client.auth.getSession();
    if (!data.session) return;
    if (!lastRemoteAt) return;
    const rev = localRev;
    const user = data.session.user;
    let payload = null;
    let serial = '';
    let now = '';
    let committed = false;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const fresh = await client.from('app_states').select('state, updated_at').eq('user_id', user.id).limit(1);
      if (fresh.error) throw fresh.error;
      const serverRow = fresh.data && fresh.data[0];
      const serverAt = serverRow && serverRow.updated_at;
      const serverState = mirrorHistory((serverRow && serverRow.state) || {});
      if (serverAt) serverState.updatedAt = serverAt;
      payload = slim(mergeStates(window.nutripateReadState(), serverState, accountEmail, false).state);
      if (accountEmail) payload.owner.email = accountEmail;
      const nextMs = Math.max(Date.now(), serverAt ? Date.parse(serverAt) + 1 : 0);
      now = new Date(nextMs).toISOString();
      payload.updatedAt = now;
      serial = JSON.stringify(payload);
      if (serial === lastPayload) return;
      const row = { user_id: user.id, state: payload, updated_at: now };
      let saved;
      if (serverRow) {
        saved = await client.from('app_states').update({ state: payload, updated_at: now })
          .eq('user_id', user.id).eq('updated_at', serverAt).select('updated_at');
      } else {
        saved = await client.from('app_states').insert(row).select('updated_at');
        if (saved.error && saved.error.code === '23505') {
          await new Promise((resolve) => setTimeout(resolve, 30 * (attempt + 1)));
          continue;
        }
      }
      if (saved.error) throw saved.error;
      if (saved.data && saved.data.length) { committed = true; break; }
      await new Promise((resolve) => setTimeout(resolve, 30 * (attempt + 1)));
    }
    if (!committed) throw new Error('Изменения не удалось записать из-за параллельного сохранения. Повторите попытку.');
    const profile = {
      user_id: user.id,
      display_name: (payload.owner && payload.owner.name) || '',
      email: user.email || accountEmail,
    };
    await client.from('profiles').upsert(profile, { onConflict: 'user_id' });
    lastPayload = serial;
    lastRemoteAt = now;
    if (localRev !== rev) schedulePush();
  }

  function schedulePush() {
    localRev += 1;
    if (syncing) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushAccount().catch((error) => {
        console.warn('NutriPate sync did not complete', error);
        window.nutripateLastSyncError = error;
        if (typeof window.toast === 'function') window.toast('Не удалось синхронизировать данные. Проверьте интернет и повторите сохранение.');
      });
    }, 400);
  }

  window.nutripateAfterSave = schedulePush;
  window.nutripateSyncNow = async function () {
    clearTimeout(pushTimer);
    await pushAccount();
  };

  async function pullAccount() {
    if (syncing) return;
    syncing = true;
    try {
      const { data, error } = await client.auth.getUser();
      if (error || !data.user) {
        accountEmail = '';
        return;
      }
      accountEmail = data.user.email || '';
      window.nutripateAccountEmail = accountEmail;
      if (typeof state !== 'undefined') {
        const meta = data.user.user_metadata || {};
        state.owner = Object.assign({}, state.owner, { email: accountEmail });
        if (!state.owner.name && meta.display_name) state.owner.name = String(meta.display_name);
      }
      const sessionResult = await client.auth.getSession();
      const session = sessionResult.data && sessionResult.data.session;
      if (sessionResult.error || !session || session.user.id !== data.user.id) return;
      if (typeof window.nutripateAdoptSupabaseSession === 'function') {
        window.nutripateAdoptSupabaseSession(session);
      }
      listenAccountState(data.user.id);
      let serverPro = null;
      try {
        await client.rpc('claim_pending_subscriptions').catch(() => {});
        const subs = await client.from('subscriptions')
          .select('user_id, auth_user_id, ends_at, plan_code, months, status')
          .or(`user_id.eq.${data.user.id},auth_user_id.eq.${data.user.id}`)
          .eq('status', 'active')
          .order('ends_at', { ascending: false })
          .limit(20);
        if (subs.error) throw subs.error;
        const row = (subs.data || []).find(item =>
          (item.user_id === data.user.id || item.auth_user_id === data.user.id) &&
          Number.isFinite(Date.parse(item.ends_at || '')) && Date.parse(item.ends_at) > Date.now()
        );
        serverPro = row
          ? { pro: true, proUntil: row.ends_at, proPlan: row.plan_code || '', proMonths: Number(row.months) || null, verified: true }
          : { pro: false, proUntil: null, proPlan: null, proMonths: null, verified: true };
      } catch (e) {
        console.warn('NutriPate PRO status could not be verified', e);
        const cached = typeof window.nutripateReadState === 'function' ? window.nutripateReadState() : state;
        const until = Date.parse(cached && cached.proUntil || '');
        const verifiedCache = cached && cached.proVerifiedFor === data.user.id && cached.pro && Number.isFinite(until) && until > Date.now();
        serverPro = verifiedCache
          ? { pro: true, proUntil: cached.proUntil, proPlan: cached.proPlan || '', proMonths: Number(cached.proMonths) || null, verified: false }
          : { pro: false, proUntil: null, proPlan: null, proMonths: null, verified: false };
      }
      const rev = localRev;
      const stored = await client.from('app_states').select('state, updated_at').eq('user_id', data.user.id).limit(1);
      if (stored.error) throw stored.error;
      const row = stored.data && stored.data[0];
      const remote = mirrorHistory((row && row.state) || (data.user.user_metadata && data.user.user_metadata.nutripate) || {});
      if (row && row.updated_at) remote.updatedAt = row.updated_at;
      lastRemoteAt = remote.updatedAt || remote.savedAt || new Date().toISOString();
      const proOnAccount = Boolean(serverPro && serverPro.pro);
      if (typeof window.nutripateReadState !== 'function' || typeof window.nutripateReplaceState !== 'function') return;
      const allowDraftClaim = pendingMode === 'signup' && !String((window.nutripateReadState()?.owner || {}).email || '').trim();
      let merged = mergeStates(window.nutripateReadState(), remote || {}, accountEmail, proOnAccount, allowDraftClaim);
      if (localRev !== rev) merged = mergeStates(window.nutripateReadState(), remote || {}, accountEmail, proOnAccount, allowDraftClaim);
      if (pendingMode === 'signup' && pendingName) {
        merged.state.owner = Object.assign({}, merged.state.owner, { name: pendingName, email: accountEmail, privacyConsent: true, privacyConsentAt: new Date().toISOString() });
        merged.changed = true;
        pendingMode = '';
        pendingName = '';
      }
      if (pendingMode) pendingMode = '';
      if (serverPro) {
        const same = Boolean(merged.state.pro) === serverPro.pro && merged.state.proUntil === serverPro.proUntil && (merged.state.proPlan || '') === (serverPro.proPlan || '') && Number(merged.state.proMonths || 0) === Number(serverPro.proMonths || 0);
        const currentState = window.nutripateReadState() || {};
        const sameAccountMarker = (currentState.proVerifiedFor || null) === (serverPro.verified || serverPro.pro ? data.user.id : null);
        merged.state.pro = serverPro.pro;
        merged.state.proUntil = serverPro.proUntil;
        merged.state.proPlan = serverPro.proPlan;
        merged.state.proMonths = serverPro.proMonths;
        merged.state.proVerifiedFor = serverPro.verified || serverPro.pro ? data.user.id : null;
        if (!same || !sameAccountMarker) {
          merged.changed = true;
          merged.needsApply = true;
        }
      }
      if (merged.needsApply && typeof window.nutripateReplaceState === 'function') window.nutripateReplaceState(merged.state, { isolated: merged.isolated });
      syncing = false;
      if (merged.changed) await pushAccount();
    } finally {
      syncing = false;
    }
  }

  function signupConsent() {
    const box = document.getElementById('webAuthConsent');
    if (box && box.checked) return true;
    note('Поставьте галочку согласия. Без неё аккаунт не создаётся.', true);
    return false;
  }

  function signupName() {
    const name = (document.getElementById('webAuthName').value || '').trim();
    if (name.length < 2) {
      note('Напишите, как к вам обращаться.', true);
      return false;
    }
    pendingName = name;
    return true;
  }

  let sendingCode = false;
  function setCodeSending(isSending) {
    document.querySelectorAll('[data-web-auth="login"], [data-web-auth="signup"]').forEach((button) => {
      if (isSending) {
        if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent;
        button.disabled = true;
        button.textContent = 'Отправляем…';
        button.setAttribute('aria-busy', 'true');
      } else {
        button.disabled = false;
        button.textContent = button.dataset.idleLabel || 'Получить код';
        button.removeAttribute('aria-busy');
        delete button.dataset.idleLabel;
      }
    });
  }
  async function sendCode(createUser) {
    if (sendingCode) return;
    const email = (document.getElementById('webAuthEmail').value || '').trim().toLowerCase();
    const again = Math.ceil(60 - (Date.now() - (window.__codeSentAt || 0)) / 1000);
    if (window.__codeSentAt && again > 0) return note('Вы сможете повторно запросить код через ' + again + ' секунд.', true);
    if (!email.includes('@') || !email.includes('.')) return note('Проверьте адрес почты.', true);
    if (createUser && !signupName()) return;
    if (createUser && !signupConsent()) return;
    note('Отправляем код…');
    sendingCode = true;
    setCodeSending(true);
    let error = null;
    try {
      // Email OTP does not require the SDK session/refresh lock. Send it
      // directly so a stale session in another tab cannot block this request.
      const response = await boundedFetch(SUPABASE_URL + '/auth/v1/otp', {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          create_user: createUser,
          ...(createUser ? { data: { display_name: signupName(), privacy_consent: true } } : {}),
        }),
      });
      if (!response.ok) {
        const detailText = await boundedAuth(response.text()).catch(() => '');
        let detail = {};
        try { detail = detailText ? JSON.parse(detailText) : {}; } catch (_) {}
        error = { code: detail.error_code || detail.code, message: detail.msg || detail.message || detail.error_description || 'Ошибка сервера входа: ' + response.status };
      }
    } catch (failure) { error = failure; }
    finally {
      sendingCode = false;
      setCodeSending(false);
    }
    if (error) {
      const lower = String(error.message || error).toLowerCase();
      if (!createUser && (lower.includes('not found') || lower.includes('signup') || lower.includes('signups'))) {
        return note('Аккаунта на эту почту нет. Нажмите «Создать аккаунт», чтобы завести его именно на неё.', true);
      }
      return note(explain(error), true);
    }
    window.__codeSentAt = Date.now();
    pendingEmail = email;
    pendingMode = createUser ? 'signup' : 'login';
    if (createUser) note('Новый код отправлен на ' + email + '. Введите цифры из этого письма, включая ноль в начале. Код из предыдущего письма уже не подойдёт.');
    else note('Новый код отправлен на ' + email + '. Введите цифры из этого письма, включая ноль в начале. Код из предыдущего письма уже не подойдёт.');
  }

  async function verifyCode() {
    if (window.__verifyBusy) return;
    window.__verifyBusy = true;
    try {
    const email = (document.getElementById('webAuthEmail').value || '').trim().toLowerCase();
    const token = (document.getElementById('webAuthCode').value || '').replace(/\D/g, '');
    if (authMode === 'signup' && !signupName()) return;
    if (authMode === 'signup' && !signupConsent()) return;
    if (authMode === 'signup') pendingMode = 'signup';
    if (!email.includes('@')) return note('Сначала укажите почту.', true);
    if (pendingEmail && email !== pendingEmail) return note('Код запрошен для ' + pendingEmail, true);
    if (token.length < 6) return note('Введите все цифры из письма, включая ноль в начале.', true);
    note('Проверяем код…');
    let error = null;
    for (const type of ['email', 'magiclink', 'signup']) {
      const result = await boundedAuth(client.auth.verifyOtp({ email, token, type }));
      error = result && result.error;
      if (!error) break;
      const message = String(error.message || error.msg || '').toLowerCase();
      const code = String(error.code || error.error_code || '');
      if (code !== 'otp_expired' && !message.includes('expired') && !message.includes('token') && !message.includes('otp')) break;
    }
    if (error) {
      const session = await client.auth.getSession().catch(() => null);
      if (!(session && session.data && session.data.session)) return note(explain(error), true);
    }
    window.__authNote = '';
    await pullAccount();
    // Account-state hydration preserves the current screen by design. Once
    // OTP verification succeeds, explicitly leave the auth screen and land
    // on Today so the login form is not left mounted over the signed-in state.
    if (typeof state !== 'undefined' && state) state.authScreen = null;
    authMode = 'login';
    if (typeof tab !== 'undefined') tab = 'today';
    if (typeof toast === 'function') toast(pendingMode === 'signup' ? 'Аккаунт создан' : 'Вы вошли');
    document.getElementById('webAuthEmail')?.blur();
    document.getElementById('webAuthCode')?.blur();
    if (typeof render === 'function') render();
    } finally {
      window.__verifyBusy = false;
    }
  }

  async function saveOwnName(explicit) {
    const input = document.getElementById('webOwnName');
    const raw = explicit != null ? explicit : (input && input.value);
    const name = String(raw || '').replace(/\s+/g, ' ').trim();
    const fail = (text) => {
      if (document.getElementById('webAuthNote')) note(text, true);
      else if (typeof toast === 'function') toast(text);
    };
    try {
      if (name.length < 2) return fail('Напишите имя — хотя бы 2 буквы.');
      const sessionResult = await client.auth.getSession().catch(() => null);
      const session = sessionResult && sessionResult.data && sessionResult.data.session;
      if (!session) return fail('Сначала войдите, чтобы имя сохранилось в аккаунте.');
      if (typeof state !== 'undefined') {
        state.owner = Object.assign({}, state.owner, { name, email: accountEmail || (state.owner && state.owner.email) || '' });
        state.ownerUpdatedAt = new Date().toISOString();
        if (typeof save === 'function') save();
      }
      if (typeof render === 'function') render();
      if (typeof toast === 'function') toast('Имя сохранено');
      try {
        lastPayload = '';
        await pushAccount();
        const updated = await client.auth.updateUser({ data: { display_name: name } });
        if (updated && updated.error) fail('Имя сохранено на этом устройстве. На сервере пока не обновилось.');
      } catch (error) {
        console.error(error);
        fail('Имя сохранено на этом устройстве. На сервере пока не обновилось.');
      }
    } catch (error) {
      console.error(error);
      fail('Не удалось сохранить имя.');
    }
  }

  async function logout() {
    if (typeof window.nutripateSyncNow === 'function') {
      try { await window.nutripateSyncNow(); } catch (error) { console.warn('Logout sync did not complete', error); }
    }
    await client.auth.signOut();
    accountEmail = '';
    lastPayload = '';
    realtimeUid = '';
    if (stateChannel) { client.removeChannel(stateChannel); stateChannel = null; }
    if (typeof window.nutripateClearSupabaseSession === 'function') window.nutripateClearSupabaseSession();
    if (typeof window.nutripateReplaceState === 'function') {
      window.nutripateReplaceState({
        pets: [],
        activePetId: null,
        activePetAt: '',
        owner: { name: '', email: '', privacyConsent: false },
        selectedFoods: {},
        favorites: [],
        feedEntries: [],
        weights: [],
        diaryDay: null,
        sessionClosed: true,
      }, { isolated: true });
    } else if (typeof render === 'function') render();
    if (typeof toast === 'function') toast('Вы вышли. Данные остались в аккаунте.');
  }

  if (typeof actions === 'function' && !actions.nutripateSupabaseAuth) {
    const previousActions = actions;
    const accountActions = function (name) {
      if (name === 'login') { showAuth(accountEmail ? 'account' : 'login'); return; }
      if (name === 'logout') { logout().catch((error) => note(explain(error), true)); return; }
      return previousActions(name);
    };
    accountActions.nutripateSupabaseAuth = true;
    actions = accountActions;
  }

  document.addEventListener('click', function (event) {
    const button = event.target.closest('[data-web-auth]');
    if (!button) return;
    event.preventDefault();
    const action = button.dataset.webAuth;
    if (action === 'open') { showAuth(accountEmail ? 'account' : 'login'); return; }
    if (action === 'open-login' || action === 'show-login') { showAuth('login'); return; }
    if (action === 'open-signup' || action === 'show-signup') { showAuth('signup'); return; }
    if (action === 'back') { state.authScreen = null; if (typeof render === 'function') render(); return; }
    if (action === 'signup') { sendCode(true).catch((error) => note(explain(error), true)); return; }
    if (action === 'login') { sendCode(false).catch((error) => note(explain(error), true)); return; }
    if (action === 'enter' || action === 'create' || action === 'verify') { verifyCode().catch((error) => note(explain(error), true)); return; }
    if (action === 'logout') { logout().catch((error) => note(explain(error), true)); return; }
    if (action === 'rename') { saveOwnName().catch((error) => note(explain(error), true)); }
  });

  // The auth screen replaces appMain but leaves the bottom navigation visible.
  // Its normal click handlers are rebound by render(), which is intentionally
  // skipped while authScreen is active. Keep navigation usable from this screen.
  document.addEventListener('click', function (event) {
    const button = event.target.closest('.bottom-nav [data-tab]');
    if (!button || !state.authScreen) return;
    event.preventDefault();
    event.stopPropagation();
    state.authScreen = null;
    if (typeof tab !== 'undefined') tab = button.dataset.tab;
    if (typeof render === 'function') render();
  });

  if (typeof window.saveOwner === 'function' && !window.saveOwner.nutripateName) {
    const previousSaveOwner = window.saveOwner;
    const saveOwnerWithName = function () {
      const field = document.getElementById('ownerInputName');
      const typed = field ? field.value.replace(/\s+/g, ' ').trim() : '';
      previousSaveOwner();
      const saved = typeof state !== 'undefined' && state.owner ? state.owner.name : '';
      if (!accountEmail || typed.length < 2 || saved !== typed) return;
      saveOwnName(typed).catch(() => {});
    };
    saveOwnerWithName.nutripateName = true;
    window.saveOwner = saveOwnerWithName;
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") pullAccount().catch(() => {});
  });
  setInterval(() => { pullAccount().catch(() => {}); }, 30000);

  if (typeof window.savePet === "function" && !window.savePet.nutripateBreed) {
    const previousSavePet = window.savePet;
    const savePetWithBreed = function (id) {
      const result = previousSavePet.apply(this, arguments);
      if (alignAllBreeds() && typeof save === "function") save();
      return result;
    };
    savePetWithBreed.nutripateBreed = true;
    window.savePet = savePetWithBreed;
  }

  if (typeof window.deletePetWeb === "function" && !window.deletePetWeb.nutripateSync) {
    const previousDelete = window.deletePetWeb;
    const deleteAndSync = function (id) {
      const before = typeof window.nutripateReadState === 'function' ? window.nutripateReadState() : null;
      previousDelete(id);
      const after = typeof window.nutripateReadState === 'function' ? window.nutripateReadState() : null;
      const wasDeleted = Boolean(before && after && (before.pets || []).some((pet) => String(pet.id) === String(id)) && !(after.pets || []).some((pet) => String(pet.id) === String(id)));
      if (!wasDeleted) return false;
      if (typeof state !== "undefined" && (!state.pets || !state.pets.length)) {
        state.onboardingDone = false;
        if (typeof save === "function") save();
        if (typeof render === "function") render();
      }
      if (typeof window.nutripateSyncNow === 'function') {
        window.nutripateSyncNow().catch((error) => {
          console.warn('Pet deletion was not synced', error);
          if (typeof window.toast === 'function') window.toast('Питомец удалён на этом устройстве, но синхронизация не прошла. Проверьте интернет.');
        });
      }
      return true;
    };
    deleteAndSync.nutripateSync = true;
    window.deletePetWeb = deleteAndSync;
  }

  client.auth.onAuthStateChange((event) => {
    // Run Supabase reads after the auth callback releases its internal lock.
    if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') setTimeout(() => pullAccount().catch(() => {}), 0);
    if (event === 'SIGNED_OUT') {
      accountEmail = '';
      realtimeUid = '';
      if (stateChannel) { client.removeChannel(stateChannel); stateChannel = null; }
      if (typeof window.nutripateClearSupabaseSession === 'function') window.nutripateClearSupabaseSession();
    }
  });

  if (typeof window.enablePro === 'function' && !window.enablePro.nutripateAccount) {
    const originalEnablePro = window.enablePro;
    const accountEnablePro = function (plan) {
      client.auth.getSession().then(({ data }) => {
        if (!data || !data.session) {
          if (typeof toast === 'function') toast('Сначала войдите по почте. Pro запишется на неё и включится на телефоне, в Windows и в веб-версии.');
          if (typeof modal !== 'undefined' && modal && typeof modal.close === 'function') modal.close();
          showAuth('login');
          return;
        }
        originalEnablePro(plan);
      }).catch(() => {});
    };
    accountEnablePro.nutripateAccount = true;
    window.enablePro = accountEnablePro;
  }

  if (typeof remindersForm === "function" && !remindersForm.nutripateNote) {
    const originalReminders = remindersForm;
    const notedReminders = function () {
      originalReminders();
      const box = document.getElementById("modalContent");
      if (!box || box.querySelector(".web-remind-note")) return;
      const note = document.createElement("p");
      note.className = "muted web-remind-note";
      note.textContent = "Время порций сохраняется в аккаунте. Всплывающие уведомления приходят в приложении на телефоне и компьютере.";
      const title = box.querySelector("h2");
      if (title) title.after(note);
    };
    notedReminders.nutripateNote = true;
    remindersForm = notedReminders;
  }

  if (typeof render === "function") {
    const renderBeforeAccount = render;
    render = function () {
      const focused = document.activeElement;
      if (focused && (focused.id === "webAuthEmail" || focused.id === "webAuthCode" || focused.id === "webAuthName" || focused.id === "webAuthConsent")) return;
      if (alignAllBreeds() && !syncing && typeof save === "function") save();
      if (state.authScreen) {
        const nav = document.querySelector(".bottom-nav");
        if (nav) {
          nav.hidden = false;
          nav.style.setProperty("display", "grid", "important");
          nav.style.setProperty("visibility", "visible", "important");
        }
        const main = document.getElementById("appMain");
        if (main && !main.querySelector("#webAuthEmail")) main.innerHTML = authScreen();
        const kept = document.getElementById("webAuthNote");
        if (kept && window.__authNote) kept.textContent = window.__authNote;
        return;
      }
      renderBeforeAccount();
      markAccountNav();
      if (typeof activePet === "function" && !activePet()) {
        const nav = document.querySelector(".bottom-nav");
        if (nav) {
          nav.hidden = false;
          nav.style.setProperty("display", "grid", "important");
          nav.style.setProperty("visibility", "visible", "important");
        }
        decorateWelcome();
      }
    };
    render();
  }
})();
