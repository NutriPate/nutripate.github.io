(function () {
  window.ownerForm = function () {
    const owner = (typeof state !== 'undefined' && state.owner) || {};
    const name = owner.name || '';
    const email = owner.email || window.nutripateAccountEmail || '';
    if (!name && !email) {
      if (typeof window.nutripateOpenAuth === 'function') window.nutripateOpenAuth('login');
      return;
    }
    const safe = typeof esc === 'function' ? esc : function (value) { return String(value || ''); };
    if (typeof openModal !== 'function') return;
    openModal('<h2>Профиль владельца</h2><div class="card mint-card"><p class="muted">Имя</p><b>' + safe(name || 'не указано') + '</b><p class="muted" style="margin-top:12px">Почта</p><b>' + safe(email || 'не указана') + '</b></div><button class="primary full" type="button" onclick="document.getElementById(\'modal\').close()">Закрыть</button>');
  };
  try { ownerForm = window.ownerForm; } catch (e) {}
  document.addEventListener('click', function (event) {
    const row = event.target.closest && event.target.closest('.more-parity .owner-row, [data-action="owner"]');
    if (!row) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    window.ownerForm();
  }, true);
}());
