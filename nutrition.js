/* Same RER/MER as Приложение/nutrition.py. Banker's rounding matches Python round(). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.NutriPateNutrition = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function pyRound(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    const sign = n < 0 ? -1 : 1;
    const x = Math.abs(n);
    const floor = Math.floor(x);
    const fraction = x - floor;
    if (Math.abs(fraction - 0.5) < 1e-9) return sign * (floor % 2 === 0 ? floor : floor + 1);
    return sign * Math.round(x);
  }

  function ageMonths(pet) {
    if (pet && pet.ageMonths !== null && pet.ageMonths !== undefined && pet.ageMonths !== '') {
      return Math.trunc(Number(pet.ageMonths));
    }
    const raw = String((pet && pet.birthDate) || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return 24;
    const y = Number(raw.slice(0, 4));
    const m = Number(raw.slice(5, 7));
    const now = new Date();
    return (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
  }

  function weightKg(pet) {
    const n = Number(pet && (pet.weightKg != null ? pet.weightKg : pet.weight));
    return Number.isFinite(n) && n > 0 ? n : 4;
  }

  function rer(weight) {
    return 70 * Math.pow(Math.max(Number(weight) || 0, 0.3), 0.75);
  }

  function goalWeight(pet) {
    const weight = weightKg(pet);
    const target = pet ? pet.targetWeightKg != null ? pet.targetWeightKg : pet.targetWeight : null;
    const t = Number(target);
    if (Number.isFinite(t) && t > 0 && t < weight * 0.95) return Math.round(t * 100) / 100;
    return null;
  }

  function isLosing(pet) {
    return goalWeight(pet) !== null && ageMonths(pet) >= 12;
  }

  function isSenior(pet) {
    const months = ageMonths(pet);
    const weight = weightKg(pet);
    if (pet && pet.species === 'cat') return months >= 84;
    if (weight > 40) return months >= 72;
    if (weight > 25) return months >= 84;
    if (weight > 10) return months >= 96;
    return months >= 108;
  }

  function derFactor(pet) {
    const months = ageMonths(pet);
    const diags = (pet && pet.diagnoses) || [];
    const activity = (pet && pet.activity) || 'medium';
    const cat = pet && pet.species === 'cat';
    const losing = isLosing(pet);
    if (months < 12) return cat ? (months < 4 ? 2.5 : months < 8 ? 2 : 1.8) : (months < 4 ? 3 : 2);
    if (losing) return cat ? 0.8 : 1;
    // FEDIAF 2025 table VII-9: neutered and/or indoor cats average 75 kcal/kg^0.67
    // (about 190 kcal, ~50 g dry or ~3 pouches of wet food for a 4 kg cat).
    // 100 kcal/kg^0.67 is the NRC figure for a lean outdoor cat. On a 66 kcal/100 g
    // pouch that is 380 g — about 4.5 pouches — which is too much for a house cat.
    // Only an intact cat marked "very high" activity steps up, and only to 85.
    if (cat) return activity === 'very_high' && !pet?.sterilized && !diags.includes('overweight') ? 85 : 75;
    if (diags.includes('overweight')) return 90;
    if (activity === 'very_high') return 150;
    if (activity === 'high') return 125;
    if (activity === 'low' || pet?.sterilized) return 95;
    return ageMonths(pet) <= 24 ? 130 : ageMonths(pet) > 84 ? 95 : 110;
  }

  function kcalAdjust(pet) {
    const n = pyRound(Number(pet && pet.kcalAdjust) || 0);
    return Math.max(-30, Math.min(30, n));
  }

  function kcalBase(pet) {
    const weight = weightKg(pet);
    const factor = derFactor(pet);
    let kcal;
    if (isLosing(pet)) {
      const goal = goalWeight(pet) || weight;
      if (pet && pet.species === 'cat') {
        // Count the indoor maintenance of the target weight, then take 20% off.
        // The old floor was 60% of RER at the current weight. For a profile of
        // 14 kg now and a 3 kg goal that floor alone was ~304 kcal, which is
        // 380 g of an 80 kcal/100 g pouch. The floor now stays near the goal.
        const maintenance = 75 * Math.pow(goal, 0.67);
        const floorWeight = Math.min(weight, goal / 0.8);
        kcal = Math.max(maintenance * 0.8, 0.6 * rer(floorWeight));
      } else {
        kcal = Math.max(rer(goal) * factor, 0.6 * rer(weight));
      }
    } else if (pet && pet.species === 'cat' && ageMonths(pet) >= 12) {
      // FEDIAF 2025: adult house cats use 75 kcal/kg^0.67.
      // An intact cat with very high activity uses 85.
      kcal = factor * Math.pow(weight, 0.67);
    } else if (pet && pet.species !== 'cat' && ageMonths(pet) >= 12) {
      // FEDIAF 2025 adult-dog starting values by activity/age, kcal/kg^0.75.
      kcal = factor * Math.pow(weight, 0.75);
    } else {
      kcal = rer(weight) * factor;
    }
    return pyRound(kcal);
  }

  function kcalNeed(pet) {
    if (!pet) return 0;
    return pyRound(kcalBase(pet) * (1 + kcalAdjust(pet) / 100));
  }

  function portionGrams(pet, food) {
    const kcal100 = foodEnergy(food).kcalPer100g;
    const grams = kcalNeed(pet) / kcal100 * 100;
    return Math.max(0, pyRound(grams / 5) * 5);
  }

  function foodBudgetKcal(pet, treatsKcal) {
    const need = kcalNeed(pet);
    const treats = Math.max(0, Number(treatsKcal) || 0);
    return pyRound(Math.max(need * 0.75, need - treats));
  }

  function rationGrams(pet, food, share = 100, treatsKcal = 0) {
    const kcal100 = foodEnergy(food).kcalPer100g;
    const percent = Math.max(0, Math.min(100, Number(share) || 0));
    if (!Number.isFinite(kcal100) || kcal100 <= 0 || percent <= 0) return 0;
    const kcal = foodBudgetKcal(pet, treatsKcal) * percent / 100;
    return Math.max(0, pyRound((kcal / kcal100 * 100) / 5) * 5);
  }

  // Wet catalog entries that contain old dry-food template values (for example
  // 368/390 kcal per 100 g) use a transparent species-level estimate instead.
  // A verified, plausible product value always takes precedence.
  function foodEnergy(food) {
    const form = String(food && food.form || '').toLowerCase();
    const value = Number(food && food.kcalPer100g);
    const valid = Number.isFinite(value) && value > 0 && (form !== 'wet' || value <= 180);
    if (valid) return { kcalPer100g: value, estimated: Boolean(food && food.caloriesEstimated) };
    const species = String(food && food.species || '').toLowerCase();
    return { kcalPer100g: form === 'wet' ? (species === 'dog' ? 100 : 80) : (species === 'dog' ? 360 : 370), estimated: true };
  }

  return { pyRound, ageMonths, rer, derFactor, kcalBase, kcalNeed, portionGrams, foodBudgetKcal, rationGrams, foodEnergy, goalWeight, isLosing };
});
