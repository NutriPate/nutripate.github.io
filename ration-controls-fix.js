(() => {
  const appState = () => {
    try { if (typeof state !== 'undefined') return state; } catch (_) {}
    return window.state || {};
  };

  const currentPet = () => {
    try { if (typeof activePet === 'function') return activePet(); } catch (_) {}
    return typeof window.activePet === 'function' ? window.activePet() : null;
  };

  // Keep allergen choices out of the form unless the Allergy diagnosis is on.
  // Delegated handling plus a MutationObserver covers every petForm override
  // and every time the dialog content is replaced.
  function syncAllergenVisibility(root = document) {
    const sections = root.matches?.('.form-section')
      ? [root, ...root.querySelectorAll('.form-section')]
      : [...root.querySelectorAll('.form-section')];
    for (const section of sections) {
      const diagnosis = section.querySelector('input[name="diagnosis"]');
      diagnosis?.closest('.choice-grid')?.classList.add('diagnosis-chip-grid');
      const allergy = section.querySelector('input[name="diagnosis"][value="allergy"]');
      const allergen = section.querySelector('input[name="allergen"]');
      if (!allergy || !allergen) continue;
      const grid = allergen.closest('.choice-grid');
      grid?.classList.add('allergen-chip-grid');
      const hint = section.querySelector('.form-hint');
      const show = allergy.checked;
      if (grid) { grid.hidden = !show; grid.style.display = show ? 'grid' : ''; }
      if (hint) { hint.hidden = !show; hint.style.display = show ? 'block' : ''; }
      if (!show) section.querySelectorAll('input[name="allergen"]:checked').forEach(input => {
        input.checked = false;
      });
    }
  }

  const modalContent = document.getElementById('modalContent');
  if (modalContent) {
    syncAllergenVisibility(modalContent);
    new MutationObserver(() => syncAllergenVisibility(modalContent))
      .observe(modalContent, { childList: true, subtree: true });
  }
  document.addEventListener('change', event => {
    if (event.target?.matches?.('input[name="diagnosis"]')) {
      queueMicrotask(() => syncAllergenVisibility(event.target.closest('.form-section') || document));
    }
  });

  function rationContext(foodId) {
    const pet = currentPet();
    const current = appState();
    if (!pet) return null;
    const primaryId = current.selectedFoods?.[pet.id];
    const ration = current.ration?.[pet.id] || {};
    let hasSecondary = Boolean(ration.secondaryId);
    // Use the rendered ration as a fallback too: older saved accounts can
    // have the second item represented by the derived ration list.
    try {
      if (!hasSecondary && typeof window.rationItems === 'function') {
        hasSecondary = window.rationItems().length > 1;
      }
    } catch (_) {}
    if (!primaryId || primaryId === '__not_selected__' || !hasSecondary || foodId === primaryId) return null;
    return { pet, current, ration };
  }

  function syncSecondFoodLabel(root = document) {
    const content = root.matches?.('#modalContent') ? root : root.querySelector?.('#modalContent');
    if (!content?.querySelector('.food-detail')) return;
    const addButton = content.querySelector('.food-detail [data-add-ration].primary');
    if (!addButton) return;
    const context = rationContext(addButton.getAttribute('data-add-ration'));
    if (context) {
      if (addButton.textContent.trim() !== 'Заменить второй корм') addButton.textContent = 'Заменить второй корм';
      addButton.dataset.rationAction = 'replace-secondary';
    } else if (addButton.dataset.rationAction === 'replace-secondary') {
      if (addButton.textContent.trim() !== 'Добавить вторым кормом') addButton.textContent = 'Добавить вторым кормом';
      delete addButton.dataset.rationAction;
    }
  }

  // The dialog is rendered after this script starts, so observe it just like
  // the pet form. This avoids depending on which legacy foodDetails wrapper
  // happens to be the last one in the page.
  if (modalContent) {
    syncSecondFoodLabel(modalContent);
    new MutationObserver(() => syncSecondFoodLabel(modalContent))
      .observe(modalContent, { childList: true, subtree: true });
  }

  // The final food-detail renderer is wrapped several times by legacy fixes.
  // Run once after it finishes so the CTA reflects the active pet's saved
  // ration instead of depending on MutationObserver timing.
  const renderFoodDetails = window.foodDetails;
  if (typeof renderFoodDetails === 'function') {
    window.foodDetails = function (id) {
      const result = renderFoodDetails.apply(this, arguments);
      queueMicrotask(() => syncSecondFoodLabel(modalContent || document));
      return result;
    };
  }

  const addSecondary = window.addSecondaryFoodWeb;
  if (typeof addSecondary === 'function') {
    window.addSecondaryFoodWeb = function (id) {
      const pet = currentPet();
      const current = appState();
      const oldRation = pet && current.ration?.[pet.id];
      const oldSecondaryId = oldRation?.secondaryId;
      const oldShare = oldRation?.share;
      const result = addSecondary.apply(this, arguments);
      // Replacing an item keeps the user's existing split; adding the first
      // secondary food continues to use the app's normal default split.
      const nextState = appState();
      if (oldSecondaryId && pet && nextState.ration?.[pet.id]?.secondaryId === id && Number.isFinite(Number(oldShare))) {
        nextState.ration[pet.id].share = Number(oldShare);
        if (typeof window.save === 'function') window.save();
        else { try { if (typeof save === 'function') save(); } catch (_) {} }
        if (typeof window.render === 'function') window.render();
        else { try { if (typeof render === 'function') render(); } catch (_) {} }
      }
      return result;
    };
    try { addSecondaryFoodWeb = window.addSecondaryFoodWeb; } catch (_) {}
  }

  // Intercept the primary action before the older handler. If a second food
  // already exists, that action replaces it. The separate soft button still
  // replaces the primary food through the existing handler.
  window.addEventListener('click', event => {
    const button = event.target.closest?.('[data-add-ration]');
    if (!button || !button.classList.contains('primary')) return;
    const id = button.getAttribute('data-add-ration');
    if (!rationContext(id) && button.dataset.rationAction !== 'replace-secondary') return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (typeof window.addSecondaryFoodWeb === 'function') window.addSecondaryFoodWeb(id);
  }, true);
})();
