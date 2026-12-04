(() => {
  const free = `<article class="plan-tier"><h3>Бесплатно</h3><ul><li>Один профиль питомца</li><li>До 3 кормов для выбора в месяц</li><li>Расчёт суточной нормы и порций</li><li>Отметка кормления и прогресс за сегодня</li><li>Записи веса и базовый график</li><li>Каталог кормов и справочник пород</li></ul></article>`;
  const pro = `<article class="plan-tier pro"><h3>PRO</h3><ul><li>Несколько профилей питомцев</li><li>Выбор кормов без месячного лимита</li><li>Полная история кормлений, сравнение и второй корм</li><li>Фото питомца</li><li>Сканер штрихкода и добавление своего корма</li><li>Напоминания, заметки и лакомства</li><li>PDF-отчёт для ветеринара</li></ul></article>`;
  const comparison = `<section class="plan-comparison" aria-label="Возможности тарифов"><h2>Что входит в тарифы</h2>${free}${pro}</section>`;

  function proActive() {
    return typeof window.nutripateProIsActive === 'function' && window.nutripateProIsActive(state);
  }
  if (typeof window.nutripateProStatus === 'function' && !window.nutripateProStatus.nutripateVerified) {
    const originalStatus = window.nutripateProStatus;
    const verifiedStatus = function (value = state) {
      if (proActiveFor(value)) return originalStatus(value);
      return { title: 'PRO не активен', detail: 'На этом аккаунте нет подтверждённой действующей подписки.' };
    };
    function proActiveFor(value) {
      return typeof window.nutripateProIsActive === 'function' && window.nutripateProIsActive(value);
    }
    verifiedStatus.nutripateVerified = true;
    window.nutripateProStatus = verifiedStatus;
  }
  function requirePro() {
    if (proActive()) return false;
    if (typeof toast === 'function') toast('Эта функция доступна с PRO');
    if (typeof window.proModal === 'function') window.proModal();
    return true;
  }

  if (typeof window.viewMore === 'function') {
    const original = window.viewMore;
    const wrapped = function () {
      const html = original.apply(this, arguments);
      let updated = html;
      if (updated.includes('<h2 class="more-heading">Подписка</h2>')) {
        updated = updated.replace('<h2 class="more-heading">Подписка</h2>', `${comparison}<h2 class="more-heading">Подписка</h2>`);
      }
      if (updated.includes('<section class="card mint-card more-pro">')) {
        updated = updated.replace('<section class="card mint-card more-pro">', `${comparison}<section class="card mint-card more-pro">`);
      }
      if (updated.includes('<div class="benefits">')) {
        // Keep all billing periods. A greedy match also consumed the first
        // two price cards because each card is immediately followed by the
        // next .price element.
        updated = updated.replace(/<div class="benefits">[\s\S]*?<\/div>(?=<div class="price)/, '');
      }
      return updated;
    };
    window.viewMore = wrapped;
    try { viewMore = wrapped; } catch (_) {}
  }

  if (typeof window.proModal === 'function') {
    const original = window.proModal;
    const rows = [
      ['Питомцы', '1', 'Несколько'],
      ['Выбор корма', 'До 3 в месяц', 'Без лимита'],
      ['Расчёт нормы и порций', '✓', '✓'],
      ['История кормлений', 'Сегодня', 'Полная'],
      ['Взвешивание', 'Записи и график', 'PDF-отчёт'],
      ['Второй корм и сравнение', '—', '✓'],
      ['Фото питомца', '—', '✓'],
      ['Сканер и свой корм', '—', '✓'],
      ['Напоминания, заметки, лакомства', '—', '✓'],
    ];
    window.proModal = function () {
      const result = original.apply(this, arguments);
      const table = document.querySelector('#modalContent .pro-table');
      if (table) table.innerHTML = `<div><b>Возможности</b><b>Бесплатно</b><b>PRO</b></div>${rows.map(row => `<div><span>${row[0]}</span><span>${row[1]}</span><strong>${row[2]}</strong></div>`).join('')}`;
      return result;
    };
  }

  if (typeof window.actions === 'function') {
    const original = window.actions;
    window.actions = function (name) {
      if (['compare', 'manual'].includes(name) && requirePro()) return;
      return original.apply(this, arguments);
    };
  }
  if (typeof window.startSecondaryFood === 'function') {
    const original = window.startSecondaryFood;
    window.startSecondaryFood = function () {
      if (requirePro()) return;
      return original.apply(this, arguments);
    };
  }
  if (typeof window.addSecondaryFoodWeb === 'function') {
    const original = window.addSecondaryFoodWeb;
    window.addSecondaryFoodWeb = function () {
      if (requirePro()) return;
      return original.apply(this, arguments);
    };
  }
  if (typeof window.selectFood === 'function') {
    const original = window.selectFood;
    window.selectFood = function () {
      if (state.secondaryPicking && requirePro()) {
        state.secondaryPicking = false;
        if (typeof save === 'function') save();
        return;
      }
      return original.apply(this, arguments);
    };
  }
  if (typeof window.saveManualFood === 'function') {
    const original = window.saveManualFood;
    window.saveManualFood = function () {
      if (requirePro()) return;
      return original.apply(this, arguments);
    };
  }
})();
