(() => {
  const originalPetForm = window.petForm;
  if (typeof originalPetForm === 'function') {
    const wrappedPetForm = function () {
      const result = originalPetForm.apply(this, arguments);
      const sections = [...document.querySelectorAll('#modalContent .form-section')];
      const section = sections.find(item => item.textContent.includes('Здоровье и аллергии'));
      if (!section) return result;

      const allergy = section.querySelector('input[name="diagnosis"][value="allergy"]');
      const grids = section.querySelectorAll('.choice-grid');
      const allergenGrid = grids[1];
      const hint = section.querySelector('.form-hint');
      if (!allergy || !allergenGrid) return result;

      const syncAllergenVisibility = () => {
        const show = allergy.checked;
        allergenGrid.style.display = show ? 'grid' : 'none';
        if (hint) hint.style.display = show ? 'block' : 'none';
      };
      section.querySelectorAll('input[name="diagnosis"]').forEach(input => {
        input.addEventListener('change', syncAllergenVisibility);
      });
      syncAllergenVisibility();
      return result;
    };
    window.petForm = wrappedPetForm;
    try { petForm = wrappedPetForm; } catch (_) {}
  }

  const originalFoodDetails = window.foodDetails;
  if (typeof originalFoodDetails === 'function') {
    const wrappedFoodDetails = function (id) {
      const result = originalFoodDetails.apply(this, arguments);
      const pet = typeof window.activePet === 'function' ? window.activePet() : null;
      if (!pet) return result;

      const primaryId = state.selectedFoods && state.selectedFoods[pet.id];
      const secondaryId = state.ration && state.ration[pet.id] && state.ration[pet.id].secondaryId;
      if (!primaryId || !secondaryId || id === primaryId || id === secondaryId) return result;

      const addButton = document.querySelector('#modalContent [data-add-ration]');
      if (addButton && /добавить вторым кормом/i.test(addButton.textContent || '')) {
        addButton.textContent = 'Заменить второй корм';
        addButton.dataset.rationAction = 'secondary';
      }
      return result;
    };
    window.foodDetails = wrappedFoodDetails;
    try { foodDetails = wrappedFoodDetails; } catch (_) {}
  }

  // Intercept this explicit action before the legacy text-based click handler.
  window.addEventListener('click', event => {
    const button = event.target.closest && event.target.closest('[data-ration-action="secondary"]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    const id = button.getAttribute('data-add-ration');
    if (typeof window.addSecondaryFoodWeb === 'function') window.addSecondaryFoodWeb(id);
  }, true);
})();
