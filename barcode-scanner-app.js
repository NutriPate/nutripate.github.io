(() => {
  const normalize = (value) => String(value || '').replace(/[^0-9a-z]/gi, '').toUpperCase();
  const escText = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const verifiedBarcodeIds = Object.freeze({ '4627109380206': 'food-4lapy-008' });
  const foodByCode = (code) => {
    const verifiedId = verifiedBarcodeIds[code];
    if (verifiedId) {
      const verifiedFood = foodById(verifiedId);
      if (verifiedFood) return verifiedFood;
    }
    const savedId = (state.barcodeMap || {})[code];
    if (savedId) {
      const saved = foodById(savedId);
      if (saved) return saved;
    }
    const fields = ['barcode', 'barCode', 'ean', 'ean13', 'ean8', 'gtin', 'upc', 'upcA', 'upcE', 'article', 'sku', 'vendorCode'];
    return catalog.find((food) => fields.some((field) => {
      const values = Array.isArray(food[field]) ? food[field] : [food[field]];
      return values.some((value) => normalize(value) === code);
    }));
  };
  const barcodeFoods = (query = '') => {
    const pet = activePet();
    const needle = query.trim().toLowerCase();
    return catalog.filter((food) => (!pet || food.species === pet.species) &&
      (!needle || `${food.brand || ''} ${food.name || ''}`.toLowerCase().includes(needle)))
      .slice(0, 12);
  };
  const showMatches = (query = '') => {
    const box = document.getElementById('barcodeFoodMatches');
    if (!box) return;
    const items = barcodeFoods(query);
    box.innerHTML = items.length
      ? items.map((food) => `<button type="button" class="more-row barcode-food-option" data-barcode-food="${escText(food.id)}"><span>${escText(food.brand || '')} · ${escText(food.name || '')}</span><span>Выбрать</span></button>`).join('')
      : '<p class="muted">По такому названию корм не найден.</p>';
  };
  const showUnknown = (code) => {
    window.__nutripatePendingBarcode = code;
    openModal(`<h2>Штрих-код ${escText(code)}</h2><p class="muted">Этого кода ещё нет в справочнике. Найдите точный корм и свяжите его с кодом — связь сохранится в аккаунте и появится на остальных устройствах.</p><label class="barcode-search-label">Найти корм<input id="barcodeFoodSearch" class="search" placeholder="Бренд или название"></label><div id="barcodeFoodMatches"></div><button class="soft-button full" type="button" onclick="modal.close()">Закрыть</button>`);
    showMatches('');
  };
  window.nutripateResolveBarcode = (raw) => {
    const code = normalize(raw);
    if (!code) { toast('Штрих-код не распознан. Попробуйте ещё раз.'); return; }
    const food = foodByCode(code);
    if (food) {
      toast(`Найден корм: ${food.brand || ''} · ${food.name || ''}`);
      foodDetails(food.id);
      return;
    }
    showUnknown(code);
  };
  window.nutripateChooseBarcodeFood = (id) => {
    const code = normalize(window.__nutripatePendingBarcode);
    const food = foodById(id);
    if (!code || !food) return;
    state.barcodeMap = Object.assign({}, state.barcodeMap || {}, { [code]: food.id });
    state.barcodeMapAt = Object.assign({}, state.barcodeMapAt || {}, { [code]: new Date().toISOString() });
    delete window.__nutripatePendingBarcode;
    save();
    $('modal')?.close();
    toast('Штрих-код связан с кормом и сохранён в аккаунте');
    foodDetails(food.id);
  };
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.data?.type !== 'nutripate-barcode') return;
    $('modal')?.close();
    window.nutripateResolveBarcode(event.data.code);
  });
  document.addEventListener('input', (event) => {
    if (event.target?.id === 'barcodeFoodSearch') showMatches(event.target.value);
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-barcode-food]');
    if (button) window.nutripateChooseBarcodeFood(button.dataset.barcodeFood);
  });
  window.nutripateOpenBarcodeScanner = () => {
    openModal(`<h2>Сканер штрих-кода</h2><p class="muted">Поместите все цифры товарного штрих-кода внутрь рамки. Можно также ввести цифры вручную.</p><iframe title="Сканер штрих-кода" src="/barcode-scanner.html?target=web&v=barcode-frame-3" allow="camera; autoplay" style="display:block;width:100%;height:min(62vh,560px);min-height:350px;border:0;border-radius:16px;background:#fff"></iframe><button class="soft-button full" type="button" onclick="modal.close()">Закрыть</button>`);
  };
  const oldViewFoods = viewFoods;
  viewFoods = function () {
    const html = oldViewFoods();
    return html.replace('<input class="search"', '<div class="barcode-entry" style="margin:0 0 12px"><button class="soft-button" type="button" data-action="barcode-scan">Сканировать штрих-код</button></div><input class="search"');
  };
  const oldActions = actions;
  actions = function (name) {
    if (name === 'barcode-scan') return window.nutripateOpenBarcodeScanner();
    return oldActions(name);
  };
  render();
})();
