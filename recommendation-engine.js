/* NutriPate recommendation. Same gates and groups as the desktop matcher. */
(function () {
  const ALLERGENS = {
    chicken: ['курин', 'куриц', 'цыпл', 'цыпля', 'chicken'],
    beef: ['говя', 'beef'],
    fish: ['рыб', 'лосос', 'тунец', 'тунц', 'треск', 'форел', 'сельд', 'минтай', 'камбал', 'сельдь'],
    lamb: ['баран', 'ягнён', 'ягнен', 'ягнят', 'lamb'],
    turkey: ['индей', 'turkey'],
    duck: ['утк', 'утин', 'duck'],
    dairy: ['молок', 'молоч', 'сыр', 'dairy', 'йогурт'],
    egg: ['яйц', 'яичн', 'egg'],
    grain: ['пшениц', 'кукуруз', 'ячмен', 'овёс', 'овес', 'ржи', 'рожь', 'глютен', 'злак'],
    soy: ['соя', 'соев', 'soy']
  };
  const DOG_SIZE = {
    'dog-01': 'mini', 'dog-02': 'mini', 'dog-07': 'mini',
    'dog-04': 'small', 'dog-06': 'small', 'dog-10': 'small', 'dog-13': 'small', 'dog-14': 'small', 'dog-24': 'small',
    'dog-03': 'medium', 'dog-11': 'medium', 'dog-15': 'medium', 'dog-21': 'medium', 'dog-22': 'medium',
    'dog-05': 'large', 'dog-08': 'large', 'dog-12': 'large', 'dog-16': 'large', 'dog-17': 'large', 'dog-19': 'large', 'dog-20': 'large', 'dog-25': 'large',
    'dog-09': 'giant', 'dog-23': 'giant'
  };
  const SIZE_COMPAT = {
    mini: ['mini', 'small', 'any'], small: ['mini', 'small', 'any'], medium: ['small', 'medium', 'any'],
    large: ['medium', 'large', 'any'], giant: ['large', 'any']
  };
  const OBESITY = new Set(['cat-01', 'cat-02', 'cat-03', 'cat-09', 'cat-15', 'cat-16', 'cat-21', 'cat-23', 'cat-27', 'cat-28', 'cat-30', 'cat-32', 'cat-33', 'dog-03', 'dog-08', 'dog-11', 'dog-12', 'dog-14', 'dog-15']);
  const JOINTS = new Set(['cat-02', 'cat-04', 'cat-05', 'cat-16', 'cat-17', 'cat-19', 'cat-20', 'cat-23', 'dog-03', 'dog-05', 'dog-08', 'dog-09', 'dog-12', 'dog-16', 'dog-23']);
  const HIGH_METABOLISM = new Set(['cat-06', 'cat-07', 'cat-08', 'cat-10', 'cat-11', 'cat-12', 'cat-13', 'cat-14', 'cat-19', 'cat-20', 'cat-24', 'cat-25', 'cat-29', 'cat-35', 'dog-01', 'dog-02', 'dog-07', 'dog-10', 'dog-19']);
  const HAIRBALL = new Set(['cat-01', 'cat-04', 'cat-05', 'cat-09', 'cat-14', 'cat-16', 'cat-17', 'cat-22']);
  const DIAG_PRIORITY = ['ckd', 'liver', 'diabetes', 'heart', 'urolithiasis', 'allergy', 'gi', 'joints', 'overweight'];
  const STRICT = new Set(['ckd', 'liver', 'heart', 'diabetes', 'gi', 'urolithiasis']);
  const DIAG_ALIASES = { kidney: 'ckd', kidney_failure: 'ckd', renal: 'ckd', почки: 'ckd', мкб: 'urolithiasis', struvite: 'urolithiasis', stones: 'urolithiasis', diabetes_mellitus: 'diabetes', gastrointestinal: 'gi', жкт: 'gi', печень: 'liver', сердце: 'heart' };
  const DIAG_PLAIN = { ckd: 'почек', liver: 'печени', diabetes: 'диабета', heart: 'сердца', urolithiasis: 'мочекаменной болезни', allergy: 'аллергии', gi: 'желудка и кишечника', joints: 'суставов', overweight: 'лишнего веса' };
  const DIAG_WHY = { ckd: 'ветеринарная почечная диета с контролем фосфора', liver: 'ветеринарная диета для поддержки печени', diabetes: 'ветеринарная диабетическая диета', heart: 'ветеринарная диета с контролем натрия', urolithiasis: 'ветеринарная урологическая диета', gi: 'ветеринарная диета для желудка и кишечника' };
  const KIBBLE = { mini: 'мелкие гранулы под маленькую собаку', small: 'гранулы под небольшую собаку', medium: 'гранулы среднего размера', large: 'крупные гранулы под большую собаку', giant: 'крупные гранулы под очень крупную собаку' };
  const QUALITY = new Set(['AlphaPet', 'AJO', 'Craftia', 'Craftia Galena', 'Bowl Wow', 'Savita', 'Award', 'Мираторг', 'FLORIDA', 'Blitz', 'Karmy', 'Mr.Buffalo', 'Best Dinner', 'Night Hunter', 'Organix', 'Grandin', 'Savarra']);
  const num = value => { const n = Number(value); return Number.isFinite(n) ? n : null; };
  const hay = food => `${food?.name || ''} ${food?.composition || ''}`.toLowerCase();
  const ageMonths = pet => { const n = Number(pet?.ageMonths); return Number.isFinite(n) ? n : 24; };
  const weightKg = pet => num(pet?.weightKg) || 0;
  const normalizeDiagnoses = values => {
    const out = [];
    (values || []).forEach(raw => {
      let code = String(raw || '').trim().toLowerCase();
      code = DIAG_ALIASES[code] || code;
      if (code && code !== 'healthy' && !out.includes(code)) out.push(code);
    });
    return out;
  };
  const sizeFromWeight = kg => !kg ? null : kg < 5 ? 'mini' : kg < 10 ? 'small' : kg < 22 ? 'medium' : kg < 40 ? 'large' : 'giant';
  const kibbleSize = (pet, breedId) => {
    const byWeight = sizeFromWeight(weightKg(pet));
    const byBreed = DOG_SIZE[breedId];
    if (ageMonths(pet) < 12 && (byBreed === 'large' || byBreed === 'giant')) return byBreed;
    return byWeight || byBreed || null;
  };
  const adultRange = breed => {
    const nums = String(breed?.weightText || '').match(/\d+[.,]?\d*/g);
    if (!nums || nums.length < 2) return null;
    const pair = nums.slice(-2).map(item => Number(item.replace(',', '.'))).sort((a, b) => a - b);
    if (pair[1] / Math.max(pair[0], 0.3) > 5) return null;
    return pair;
  };
  const looksHeavy = (pet, breed) => {
    if (ageMonths(pet) < 12) return false;
    if ((pet.diagnoses || []).includes('overweight')) return true;
    const range = adultRange(breed);
    const kg = weightKg(pet);
    return !!(range && kg > range[1] * 1.12);
  };
  const typicalRange = text => adultRange({ weightText: text });
  const medCodes = food => {
    const aliases = { renal: 'ckd', kidney: 'ckd', hepatic: 'liver', gastrointestinal: 'gi', urinary: 'urolithiasis', struvite: 'urolithiasis', obesity: 'overweight', weight: 'overweight', joint: 'joints', joints: 'joints', allergy: 'allergy', diabetes: 'diabetes', heart: 'heart' };
    const out = [];
    const list = value => Array.isArray(value) ? value : (value == null || value === '' ? [] : [value]);
    (list(food.tags)).forEach(tag => {
      const raw = String(tag).trim().toLowerCase();
      if (!raw.startsWith('medical:')) return;
      const code = aliases[raw.slice(8)] || raw.slice(8);
      if (code === 'allergy' && list(food.tags).map(item => String(item)).includes('healthy') && !food.therapeutic) return;
      if (code && !out.includes(code)) out.push(code);
    });
    (list(food.indication)).forEach(item => {
      const code = aliases[String(item).trim().toLowerCase()] || String(item).trim().toLowerCase();
      if (DIAG_PRIORITY.includes(code) && !out.includes(code)) out.push(code);
    });
    return out;
  };
  const asList = value => Array.isArray(value) ? value : (value == null || value === '' ? [] : [value]);
  const isGrowth = food => {
    const name = String(food.name || '').toLowerCase();
    const tags = asList(food.tags);
    return tags.includes('kitten') || tags.includes('puppy') || /kitten|puppy|котён|котен|щенок|щенк|котят|щенков|щенят/.test(name);
  };
  const asFed = (food, key) => {
    const value = num(food[key]);
    if (value == null) return null;
    if (food.form !== 'wet') return value;
    const moisture = num(food.moisturePer100g) || 80;
    return value / Math.max(15, 100 - moisture) * 91;
  };
  const closeness = (value, target, window) => {
    if (value == null || target == null) return 0;
    const diff = Math.abs(value - target);
    if (diff <= window) return 1 - diff / (window * 2);
    return Math.max(0, 1 - diff / (window * 4));
  };
  const containsAllergen = (food, code) => {
    const words = ALLERGENS[code] || [];
    const name = String(food.name || '').toLowerCase();
    if (words.some(word => name.includes(word))) return true;
    const composition = String(food.composition || '').toLowerCase()
      .replace(/без\s+[^.]*/g, ' ')
      .replace(/(кури[а-яё]*|говяж[а-яё]*|баран[а-яё]*|ягн[а-яё]*|инде[а-яё]*|утин[а-яё]*|утк[а-яё]*|рыб[а-яё]*)\s+жир/g, ' ')
      .replace(/жир\s+(кури[а-яё]*|говяж[а-яё]*|баран[а-яё]*|ягн[а-яё]*|инде[а-яё]*|ут[а-яё]*|рыб[а-яё]*)/g, ' ');
    return words.some(word => composition.includes(word));
  };
  const looksHypo = food => /гипоаллерген|hypoallergenic|sensitive|гидролизат|монобелок/.test(hay(food)) || asList(food.tags).includes('medical:allergy');
  const targets = (pet, breed, size) => {
    const months = ageMonths(pet);
    if (months < 12) {
      if (pet.species === 'cat') return [38, 410];
      if (size === 'mini' || size === 'small') return [30, 405];
      if (size === 'giant') return [27, 380];
      return [28, 390];
    }
    if (num(breed?.targetProtein100) && num(breed?.targetKcal100)) return [breed.targetProtein100, breed.targetKcal100];
    if (pet.species === 'cat') return [34, 380];
    if (size === 'mini' || size === 'small') return [28, 390];
    if (size === 'giant') return [24, 345];
    if (size === 'large') return [25, 350];
    return [26, 365];
  };
  const everydayOk = (primary, food, protein, species) => {
    if (!STRICT.has(primary)) return true;
    const form = food.form;
    const phos = num(food.phosphorusPer100g);
    const sodium = num(food.sodiumPer100g);
    const kcal = num(food.kcalPer100g);
    if (primary === 'ckd') {
      if (phos == null || phos > (form === 'wet' ? 0.22 : 0.55)) return false;
      if (protein != null && protein > (species === 'cat' ? 28 : 22)) return false;
      return true;
    }
    if (primary === 'liver') return !(protein != null && protein > (species === 'cat' ? 30 : 24));
    if (primary === 'heart') return sodium != null && sodium <= 0.35;
    if (primary === 'diabetes') return !food.highEnergy && !(form !== 'wet' && kcal && kcal >= 390);
    if (primary === 'gi') return false;
    return true;
  };
  const fitsWeight = food => {
    if (isGrowth(food) || food.highEnergy) return false;
    if (medCodes(food).includes('overweight')) return true;
    const kcal = num(food.kcalPer100g);
    if (kcal == null) return false;
    const tags = asList(food.tags);
    const fat = num(food.fatPer100g) || 99;
    const sterilised = tags.includes('sterilised') || /стерил|steril|neutered|castrat/i.test(food.name || '');
    if (food.form === 'wet') {
      if (food.species === 'dog') return kcal <= 110 && fat <= 8;
      return kcal <= 100 && (sterilised || fat <= 5);
    }
    if (food.species === 'dog') return kcal <= 360;
    return (sterilised && kcal <= 370) || kcal <= 340;
  };
  const namedDogSize = name => {
    const text = String(name || '').toLowerCase();
    if (/всех пород|all breeds/.test(text)) return 'any';
    if (/померан|чихуа|йорк|той-|той |шпиц|мопс/.test(text)) return 'mini';
    if (/мини|мелк[а-яё]*\s+пород|\bmini\b|\bsmall\b/.test(text)) return 'mini';
    if (/средн[а-яё]* и крупн/.test(text)) return 'large';
    if (/средн[а-яё]*\s+пород|\bmedium\b/.test(text)) return 'medium';
    if (/гигант|\bgiant\b/.test(text)) return 'giant';
    if (/крупн[а-яё]*\s+пород|\bmaxi\b|\blarge\b/.test(text)) return 'large';
    return 'any';
  };
  const dogSizeGap = (petSize, foodSize) => {
    const rank = { mini: 1, small: 1, medium: 2, large: 3, giant: 4 };
    if (!petSize || !foodSize || foodSize === 'any') return 0;
    return Math.abs((rank[petSize] || 2) - (rank[foodSize] || 2));
  };
  const companyOf = food => ({ 'Craftia Galena': 'Craftia' }[food.brand] || food.brand || food.id);
  const segmentOf = food => (food.tier === 'mid' || food.tier === 'budget' || !food.tier) ? 'budget' : 'premium';
  const pickDiverse = (items, n, used, floor, minScore, allowRepeat) => {
    used = used || new Set();
    const chosen = [];
    const seen = new Set();
    items.forEach(row => {
      if (chosen.length >= n || row.score < minScore || used.has(row.company) || seen.has(row.company)) return;
      chosen.push(row); seen.add(row.company);
    });
    if (chosen.length < floor) {
      items.forEach(row => {
        if (chosen.length >= floor || row.score < minScore || seen.has(row.company) || used.has(row.company)) return;
        chosen.push(row); seen.add(row.company);
      });
    }
    if (allowRepeat && chosen.length < floor) {
      const taken = new Set(chosen.map(row => row.food.id));
      items.forEach(row => {
        if (chosen.length >= floor || row.score < minScore || taken.has(row.food.id)) return;
        chosen.push(row);
      });
    }
    return chosen.sort((a, b) => b.score - a.score);
  };
  const addFormMix = (chosen, pool, avoid, minRatio) => {
    if (chosen.length < 2) return chosen;
    const forms = new Set(chosen.map(row => row.food.form || 'dry'));
    if (forms.size > 1) return chosen;
    const missing = forms.has('wet') ? 'dry' : 'wet';
    const seen = new Set(chosen.map(row => row.company));
    const taken = new Set(chosen.map(row => row.food.id));
    const floor = Math.min(...chosen.map(row => row.score)) * minRatio;
    const candidates = pool.filter(row => (row.food.form || 'dry') === missing && !taken.has(row.food.id) && !seen.has(row.company) && row.score >= floor);
    const skip = new Set(avoid || []);
    const found = candidates.find(row => !skip.has(row.company));
    return found ? chosen.concat(found).sort((a, b) => b.score - a.score) : chosen;
  };

  function match(pet, breed, foods) {
    const diags = normalizeDiagnoses(pet.diagnoses);
    const strict = diags.filter(code => STRICT.has(code));
    const errors = [];
    if (pet.species !== 'cat' && pet.species !== 'dog') errors.push('Не указан вид животного.');
    if (strict.length > 1) errors.push('Несколько строгих диагнозов. Нужен план от ветеринара, автоматический подбор их не смешивает.');
    if (strict.length && ageMonths(pet) < 3) errors.push('Для питомца младше 3 месяцев со строгим диагнозом подбор закрыт.');
    if (errors.length) return { best: [], good: [], budget: [], medical: [], weight: [], blocked: true, errors, all: [] };
    const allergens = diags.includes('allergy') ? (pet.allergens || []) : [];
    const months = ageMonths(pet);
    const young = months < 12;
    const activity = pet.activity || 'medium';
    const breedId = breed?.id || '';
    const dogSize = pet.species === 'dog' ? kibbleSize(pet, breedId) : null;
    const heavy = looksHeavy(pet, breed);
    const prone = !young && OBESITY.has(breedId) && !heavy;
    const primary = DIAG_PRIORITY.find(code => diags.includes(code)) || diags[0] || null;
    const growthFoodCount = (foods || []).filter(food => food.species === pet.species && isGrowth(food)).length;
    const sterilisedFoodCount = (foods || []).filter(food => food.species === pet.species && /стерил|steril|neutered|castrat/i.test(food.name || '')).length;
    const requireGrowth = young && growthFoodCount >= 6;
    const requireSterilised = !!pet.sterilized && !young && !pet.pregnant && sterilisedFoodCount >= 8;
    const [targetProtein, targetKcal] = targets(pet, breed, dogSize);
    let relax = false;
    let results = [];
    const scoreFoods = () => {
    results = [];
    (foods || []).forEach(food => {
      if (food.species !== pet.species) return;
      const tags = asList(food.tags);
      const codes = medCodes(food);
      const medicalFit = codes.some(code => diags.includes(code));
      const exclusive = codes.length > 0 && (food.therapeutic || !tags.includes('healthy'));
      const growth = isGrowth(food);
      if (STRICT.has(primary) && (!exclusive || !medicalFit)) return;
      if (exclusive && !medicalFit) return;
      if (food.therapeutic) {
        const label = String(food.name || '').toLowerCase();
        const nameYoung = /kitten|puppy|котён|котен|щенок|щенк|котят|щенков|щенят/.test(label);
        const nameAdult = /adult|senior|взросл|пожил|стерил|steril|старше/.test(label);
        if (young && !nameYoung && nameAdult) return;
        if (!young && nameYoung) return;
      }
      if (STRICT.has(primary) && (!food.compositionVerified || food.needs_manual_verification)) return;
      if (!relax && diags.includes('allergy') && !food.compositionVerified) return;
      if (!young && growth) return;
      const name = String(food.name || '');
      const namedSterilised = /стерил|steril|neutered|castrat/i.test(name);
      const namedSenior = /старше\s*[7-9]|senior|пожил|\b7\s*\+|\b11\s*\+/i.test(name);
      if (namedSenior && (young || months < 84)) return;
      if (!heavy && /satiety|для контроля веса|снижени[ея] веса/i.test(name)) return;
      if (requireGrowth && !growth && !exclusive) return;
      if (!relax && requireSterilised && !exclusive && !namedSterilised && !tags.includes('sterilised')) return;
      const foodDogSize = namedDogSize(name);
      const sizeGap = pet.species === 'dog' ? dogSizeGap(dogSize, foodDogSize) : 0;
      if (sizeGap >= (relax ? 3 : 2)) return;
      if (allergens.some(code => containsAllergen(food, code))) return;
      const protein = asFed(food, 'proteinPer100g');
      if (!exclusive && !everydayOk(primary, food, protein, pet.species)) return;
      let score = 8;
      if (relax && sizeGap === 2) score -= 18;
      const reasons = [];
      const wet = food.form === 'wet';
      if (breedId && asList(food.breedIds).includes(breedId)) score += 8;
      const foodSize = food.size || 'any';
      if (wet) { score += 4; reasons.push('влажный корм даёт воду и привычный вкус'); }
      else if (pet.species === 'dog' && dogSize && foodDogSize !== 'any') {
        const gap = dogSizeGap(dogSize, foodDogSize);
        if (gap === 0) { score += 16; reasons.push('размер корма совпадает с размером собаки'); }
        else if (gap === 1) score += 4;
      }
      else if (pet.species === 'dog' && dogSize) {
        if (foodSize === dogSize) { score += heavy ? 10 : 18; reasons.push(KIBBLE[foodSize] || 'размер гранул подходит'); }
        else if ((SIZE_COMPAT[dogSize] || ['any']).includes(foodSize)) { score += 8; if (foodSize !== 'any') reasons.push('размер гранул подойдёт при этом весе'); }
        else if (foodSize !== 'any') { score -= 16; reasons.push('гранулы не того размера для этого веса'); }
      }
      if (protein != null) {
        const fit = closeness(protein, targetProtein, wet ? 8 : 3);
        score += 16 * fit;
        if (fit >= 0.7) reasons.push('белка столько, сколько нужно этой породе');
        else if (fit > 0) reasons.push('белка близко к норме породы');
      } else score += 4;
      const kcalDry = asFed(food, 'kcalPer100g');
      const kcal = num(food.kcalPer100g);
      if (kcalDry != null) {
        let want = targetKcal;
        if (pet.pregnant && !young) want *= 1.15;
        else if (pet.sterilized || heavy) want *= 0.9;
        else if (prone) want *= 0.97;
        if ((activity === 'high' || activity === 'very_high') && !young) want *= 1.06;
        if (HIGH_METABOLISM.has(breedId) && !young) want *= 1.04;
        const fit = closeness(kcalDry, want, wet ? 40 : 25);
        score += 12 * fit;
        if (fit >= 0.65) reasons.push('калорийность подходит по энергии');
      }
      const fat = num(food.fatPer100g) || 20;
      if (young) {
        if (growth) { score += 22; reasons.push('корм для растущего котёнка или щенка'); }
        else score -= 18;
        if (tags.includes('sterilised') || namedSterilised) score -= 16;
        if (protein != null && protein < (pet.species === 'cat' ? 32 : 26)) score -= 8;
      } else if (pet.sterilized && !exclusive) {
        if (tags.includes('sterilised') || namedSterilised) { score += 18; reasons.push('формула для стерилизованных'); }
        else if ((wet && fat <= 4.2) || (!wet && fat <= 13)) { score += 6; reasons.push('не слишком жирный после стерилизации'); }
        else if ((!wet && fat >= 17) || (wet && fat >= 7.5)) score -= 10;
      } else if ((tags.includes('sterilised') || namedSterilised) && !heavy) score -= 12;
      if (medicalFit) {
        score += 18;
        reasons.push('лечебный корм для ' + codes.map(code => DIAG_PLAIN[code] || code).join(', '));
        const ranks = codes.filter(code => diags.includes(code) && DIAG_PRIORITY.includes(code)).map(code => DIAG_PRIORITY.indexOf(code));
        if (ranks.length) score += Math.max(0, 28 - Math.min(...ranks) * 10);
      }
      if (!young && months >= 84 && namedSenior) { score += 16; reasons.unshift('формула для возраста 7+'); }
      if (tags.includes('medical:allergy') && !diags.includes('allergy') && !(tags.includes('healthy') && !food.therapeutic)) score -= 24;
      if (allergens.length) {
        if (looksHypo(food) || (food.grainFree && allergens.includes('grain'))) { score += 16; reasons.push('без заявленного аллергена'); }
        else reasons.push('в составе нет заявленного аллергена');
      }
      if (activity === 'very_high' && food.highEnergy && !young) { score += 10; reasons.push('больше энергии для активного питомца'); }
      if (activity === 'low' && food.highEnergy && !young) score -= 8;
      if (HIGH_METABOLISM.has(breedId) && !young && (protein || 0) >= (pet.species === 'cat' ? 36 : 28)) { score += 6; reasons.push('больше белка для подвижной породы'); }
      if (pet.species === 'cat' && (food.indoor || (num(food.fiberPer100g) || 0) >= 5) && (HAIRBALL.has(breedId) || pet.sterilized)) { score += 6; reasons.push('клетчатка помогает выводить шерсть'); }
      const needsJoints = !young && (JOINTS.has(breedId) || (pet.species === 'dog' && weightKg(pet) >= 25));
      if (needsJoints && food.jointSupport) { score += 8; reasons.push('есть поддержка суставов'); }
      if (heavy && !exclusive) {
        const light = wet ? ((kcal || 200) <= 85 || tags.includes('sterilised')) : (kcalDry || 400) <= 345;
        if (light || tags.includes('sterilised')) { score += 16; reasons.push('меньше калорий при этом весе'); }
        else if (!wet && (kcalDry || 0) >= 390) score -= 8;
      } else if (heavy && exclusive && codes.includes('overweight') && primary === 'overweight') {
        score += 24; reasons.push('лечебная линейка для снижения веса');
      }
      if (QUALITY.has(food.brand)) score += 2;
      if (food.tier === 'premium') score += 3;
      else if (food.tier === 'mid') score += 1;
      if (food.compositionVerified && num(food.proteinPer100g) != null) score += 2;
      if (diags.includes('ckd') && num(food.phosphorusPer100g) != null && food.phosphorusPer100g <= (wet ? 0.2 : 0.5)) { score += 10; reasons.push('меньше фосфора, мягче для почек'); }
      if (diags.includes('heart')) {
        const sodium = num(food.sodiumPer100g);
        if (sodium != null && sodium <= 0.35) { score += 10; reasons.push('меньше натрия, мягче для сердца'); }
        else if (sodium != null && sodium >= 0.5) score -= 12;
      }
      if (diags.includes('urolithiasis') && wet) { score += 10; reasons.push('влажный корм даёт воду при камнях'); }
      if (score <= 0) return;
      const percent = Math.max(0, Math.min(100, Math.round(score)));
      const why = DIAG_WHY[primary] && exclusive ? `Рекомендован, потому что это ${DIAG_WHY[primary]}.` : `Рекомендован по профилю: ${reasons.slice(0, 3).join('; ') || 'подходит по виду, возрасту и составу'}.`;
      results.push({ food, score: percent, reasons: reasons.slice(0, 4), explanation: why, company: companyOf(food), segment: segmentOf(food), isMedical: medicalFit && exclusive });
    });
    };
    scoreFoods();
    if (!strict.length && results.length < 4) { relax = true; scoreFoods(); }
    results.sort((a, b) => b.score - a.score);
    const medical = results.filter(row => row.isMedical);
    const everyday = results.filter(row => !row.isMedical);
    const ids = items => new Set(items.map(row => row.food.id));
    const companies = items => new Set(items.map(row => row.company));
    const rest = (items, ...taken) => { const gone = new Set(); taken.forEach(group => ids(group).forEach(id => gone.add(id))); return items.filter(row => !gone.has(row.food.id)); };
    const top = everyday[0] ? everyday[0].score : 0;
    const minGood = Math.max(30, Math.round(top * 0.68));
    const minBudget = Math.max(28, Math.round(top * 0.62));
    const wantWeight = (primary === 'overweight' || heavy) && !STRICT.has(primary);
    let weight = [];
    if (wantWeight) {
      const pool = results.filter(row => fitsWeight(row.food));
      const mix = pet.species === 'dog' ? 0.35 : 0.8;
      weight = addFormMix(pickDiverse(pool, primary === 'overweight' ? 8 : 5, new Set(), primary === 'overweight' ? 6 : 4, 0, false), pool, [], mix);
    }
    const takenWeight = ids(weight);
    const usedWeight = companies(weight);
    let best = [];
    let medicalRest = [];
    if (STRICT.has(primary) && medical.length) {
      best = addFormMix(pickDiverse(medical, 4, new Set(), 3, 0, true), medical, [], 0.8);
      medicalRest = pickDiverse(rest(medical, best), 6, new Set(), 3, 0, true);
    } else {
      let premium = everyday.filter(row => !takenWeight.has(row.food.id) && row.segment === 'premium');
      if (!premium.length) premium = everyday.filter(row => !takenWeight.has(row.food.id));
      best = addFormMix(pickDiverse(premium, weight.length ? 3 : 4, usedWeight, 3, 0, false), premium, usedWeight, 0.8);
      medicalRest = diags.length ? pickDiverse(medical, 6, new Set(), 3, 0, true).filter(row => !takenWeight.has(row.food.id)) : [];
    }
    const everydayLeft = everyday.filter(row => !takenWeight.has(row.food.id));
    const budgetPool = rest(everydayLeft, best).filter(row => row.segment === 'budget');
    const avoidBest = new Set([...usedWeight, ...companies(best)]);
    let budget = addFormMix(pickDiverse(budgetPool, weight.length ? 3 : 4, avoidBest, 2, minBudget, false), budgetPool.filter(row => row.score >= minBudget), avoidBest, 0.8);
    if (!budget.length) {
      const priced = rest(everydayLeft, best).filter(row => row.score >= minBudget && Number(row.food.priceRub) > 0 && Number(row.food.packWeightGrams) > 0)
        .sort((a, b) => (a.food.priceRub / a.food.packWeightGrams) - (b.food.priceRub / b.food.packWeightGrams));
      budget = addFormMix(pickDiverse(priced, 4, avoidBest, 2, minBudget, false), priced, avoidBest, 0.8);
    }
    const goodPool = rest(everydayLeft, best, budget);
    let good = addFormMix(pickDiverse(goodPool, weight.length ? 4 : 6, new Set([...usedWeight, ...companies(best), ...companies(budget)]), 3, minGood, false), goodPool.filter(row => row.score >= minGood), new Set([...usedWeight, ...companies(best), ...companies(budget)]), 0.8);
    if (primary === 'overweight') { best = []; good = []; budget = []; medicalRest = []; }
    const usedCompanies = new Set([...companies(best), ...companies(good), ...companies(budget), ...companies(weight)]);
    medicalRest = medicalRest.filter(row => !usedCompanies.has(row.company));
    const shown = best.length + good.length + budget.length + weight.length + medicalRest.length;
    if (!shown && results.length && !STRICT.has(primary)) best = pickDiverse(everyday.length ? everyday : results, 4, new Set(), 2, 0, false);
    const blocked = STRICT.has(primary) && !medical.length;
    const range = adultRange(breed);
    const kg = weightKg(pet);
    const oddWeight = !strict.length && range && months >= 12 && kg > 0 && (kg < range[0] * 0.65 || kg > range[1] * 1.4);
    const note = oddWeight ? 'Вес сильно отличается от обычного для этой породы. Список всё равно собран по виду, возрасту и разрешённым продуктам.' : '';
    return { best, good, budget, medical: medicalRest, weight, blocked, note, errors: blocked ? [`В базе нет подтверждённой диеты для ${DIAG_PLAIN[primary] || primary}. Обычные корма скрыты.`] : [], all: results };
  }
  window.nutripateMatch = match;
  window.nutripateTypicalRange = typicalRange;
})();
