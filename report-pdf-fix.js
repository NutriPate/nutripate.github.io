(function () {
  window.downloadReport = function () {
    const p = activePet();
    const Pdf = window.jspdf && window.jspdf.jsPDF;
    if (!p || !Pdf) return toast('Не удалось подготовить PDF');
    const weights = state.weights.filter(x => x.petId === p.id).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const entries = state.feedEntries.filter(x => x.petId === p.id);
    const feeds = entries.filter(x => (x.kind || 'feed') === 'feed');
    const notes = entries.filter(x => x.kind === 'note');
    const selectedFood = typeof chosenFood === 'function' ? chosenFood() : null;
    const dailyRation = typeof dailyGrams === 'function' ? dailyGrams() : 0;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const W = 1200, H = 1700;
    canvas.width = W * 2; canvas.height = H * 2; ctx.scale(2, 2);
    const ru = value => String(value || '').replace(/\bbeef\b/gi, 'говядина').replace(/\bchicken\b/gi, 'курица').replace(/\bfish\b/gi, 'рыба').replace(/\boverweight\b/gi, 'лишний вес').replace(/\ballergy\b/gi, 'аллергия').replace(/\ballergies\b/gi, 'аллергии').replace(/\blow\b/gi, 'низкая').replace(/\bmedium\b/gi, 'умеренная').replace(/\bhigh\b/gi, 'высокая').replace(/\bvery_high\b/gi, 'очень высокая').replace(/\bfemale\b/gi, 'самка').replace(/\bmale\b/gi, 'самец');
    const text = (s, x, y, size = 24, color = '#07383a', bold = false) => {
      ctx.font = `${bold ? '700 ' : '400 '}${size}px Montserrat`;
      ctx.fillStyle = color;
      ctx.fillText(String(s || ''), x, y);
    };
    const block = (s, x, y, max, size = 24, color = '#07383a', bold = false) => {
      ctx.font = `${bold ? '700 ' : '400 '}${size}px Montserrat`;
      const words = String(s || '').split(/\s+/); let line = ''; let row = 0;
      words.forEach(word => { const next = line ? `${line} ${word}` : word; if (ctx.measureText(next).width > max && line) { text(line, x, y + row * (size + 8), size, color, bold); row++; line = word; } else line = next; });
      if (line) text(line, x, y + row * (size + 8), size, color, bold);
      return row + 1;
    };
    const box = (y, h, mint = false) => {
      ctx.fillStyle = mint ? '#d9f6f3' : '#fff';
      ctx.strokeStyle = '#d8e5e1'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(70, y, 1060, h, 22); ctx.fill(); ctx.stroke();
    };
    const page = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); text('NutriPate', 80, 70, 34, '#07383a', true); };
    let drawn = false;
    const draw = photo => {
      if (drawn) return;
      drawn = true;
      page();
      text('Отчёт для ветеринара', 80, 150, 54); text(`${p.name || 'Питомец'} - питание и изменения состояния`, 80, 220, 28, '#53716f');
      box(300, 470, true); text('01 ПАСПОРТ ПИТОМЦА', 95, 340, 20, '#53716f');
      if (photo) { const maxW = 270, maxH = 270, scale = Math.min(maxW / photo.naturalWidth, maxH / photo.naturalHeight), iw = photo.naturalWidth * scale, ih = photo.naturalHeight * scale; ctx.drawImage(photo, 95 + (maxW - iw) / 2, 385 + (maxH - ih) / 2, iw, ih); }
      text(p.name || 'Питомец', 420, 405, 34);
      block(`${p.species === 'dog' ? 'Собака' : 'Кошка'} · ${ru(p.breedLabel || p.breed || 'Порода не указана')}`, 420, 450, 650, 23);
      text(`Текущий вес: ${p.weight || p.kg || '—'} кг`, 420, 550, 25);
      text(`Целевой вес: ${p.targetWeight || '—'} кг`, 790, 550, 25);
      block(`Рацион: ${selectedFood ? `${selectedFood.brand} ${selectedFood.name}` : 'не выбран'} · ${dailyRation || 0} г / день`, 420, 610, 650, 21, '#53716f');
      block(`Аллергии: ${ru(p.allergens || 'не указаны')}`, 105, 680, 980, 21);
      block(`Особенности: ${ru(p.diagnoses || 'не указаны')}`, 105, 720, 980, 21);
      text('Данные внесены владельцем и не заменяют консультацию ветеринара.', 105, 760, 18, '#53716f');
      box(790, 560); text('02 ДИНАМИКА ВЕСА', 95, 830, 20, '#53716f'); text('Вес за всё время', 95, 875, 34);
      const first = Number(weights[0]?.kg || p.weight || p.kg || 0), last = Number(weights.at(-1)?.kg || first), vals = weights.map(x => Number(x.kg)).filter(Number.isFinite);
      text(`Начальный вес: ${first.toFixed(1).replace('.', ',')} кг`, 95, 920, 22); text(`Текущий вес: ${last.toFixed(1).replace('.', ',')} кг`, 390, 920, 22); text(`Изменение: ${(last - first).toFixed(1).replace('.', ',')} кг`, 700, 920, 22);
      const low = (vals.length ? Math.min(...vals) : first) - .2, high = (vals.length ? Math.max(...vals) : first) + .2, gx = 130, gy = 1045, gw = 920, gh = 170;
      ctx.strokeStyle = '#cfe1dd'; ctx.setLineDash([8, 8]); [0, .25, .5, .75, 1].forEach(v => { ctx.beginPath(); ctx.moveTo(gx, gy + gh * v); ctx.lineTo(gx + gw, gy + gh * v); ctx.stroke(); text((high - (high - low) * v).toFixed(1).replace('.', ','), 78, gy + gh * v - 10, 18, '#53716f'); }); ctx.setLineDash([]);
      ctx.strokeStyle = '#12b6b8'; ctx.lineWidth = 6; ctx.beginPath(); weights.forEach((r, i) => { const x = gx + (weights.length < 2 ? gw / 2 : i / (weights.length - 1) * gw), y = gy + (high - Number(r.kg)) / (high - low) * gh; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
      weights.forEach((r, i) => { const x = gx + (weights.length < 2 ? gw / 2 : i / (weights.length - 1) * gw), y = gy + (high - Number(r.kg)) / (high - low) * gh; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
      text(weights.length + ' измерений', 95, 1285, 19, '#53716f'); text(`Период: ${weights[0]?.date || '—'} - ${weights.at(-1)?.date || '—'}`, 95, 1320, 19, '#53716f'); text('Записи веса', 95, 1380, 26, '#07383a', true); weights.slice(-4).forEach((r, i) => text(`${r.date} — ${r.kg} кг`, 95, 1425 + i * 42, 21));
      const doc = new Pdf({ unit: 'pt', format: 'a4' }); doc.addImage(canvas.toDataURL('image/jpeg', .95), 'JPEG', 0, 0, 595, 842);
      const fresh = () => { canvas.width = W * 2; canvas.height = H * 2; ctx.setTransform(2, 0, 0, 2, 0, 0); page(); };
      const ship = () => { doc.addPage(); doc.addImage(canvas.toDataURL('image/jpeg', .95), 'JPEG', 0, 0, 595, 842); };
      const wrap = (value, max, size, bold) => {
        ctx.font = `${bold ? '700 ' : '400 '}${size}px Montserrat`;
        const pieces = [];
        String(value || '').split(/\s+/).filter(Boolean).forEach(word => {
          if (ctx.measureText(word).width <= max) { pieces.push(word); return; }
          let part = '';
          for (const ch of word) {
            if (ctx.measureText(part + ch).width > max && part) { pieces.push(part); part = ch; }
            else part += ch;
          }
          if (part) pieces.push(part);
        });
        const lines = [];
        let line = '';
        pieces.forEach(word => {
          const next = line ? `${line} ${word}` : word;
          if (ctx.measureText(next).width > max && line) { lines.push(line); line = word; }
          else line = next;
        });
        if (line) lines.push(line);
        return lines.length ? lines : [''];
      };
      const write = (lines, x, y, size, color, bold) => lines.forEach((line, i) => text(line, x, y + i * (size + 8), size, color, bold));
      const bottom = 1580;
      let y = 250;
      const continuePage = title => { ship(); fresh(); text(title, 80, 120, 24, '#53716f'); y = 180; };
      fresh();
      text('03 ИСТОРИЯ ПИТАНИЯ', 80, 120, 24, '#53716f');
      text('Рационы и кормления', 80, 175, 36);
      y = 240;
      const ordered = feeds.slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.meal || '').localeCompare(String(b.meal || '')));
      if (!ordered.length) text('Записей кормлений пока нет.', 105, y, 24, '#53716f');
      ordered.forEach(row => {
        const title = `${row.foodName || row.name || 'Корм'} · ${row.grams || 0} г`;
        const lines = wrap(title, 980, 24, true);
        const height = 36 + lines.length * 32 + 18;
        if (y + height > bottom) continuePage('03 ИСТОРИЯ ПИТАНИЯ');
        box(y, height);
        text(row.date || 'Дата не указана', 105, y + 30, 18, '#53716f');
        write(lines, 105, y + 66, 24, '#07383a', true);
        y += height + 16;
      });
      const allergySource = Array.isArray(p.allergens) ? (p.allergens.filter(Boolean).join(', ') || 'не указаны') : (p.allergens || 'не указаны');
      const allergyLines = wrap(`Аллергии: ${ru(allergySource)}`, 980, 22, false);
      const noteLines = wrap(notes.length ? notes.map(item => ru(item.text || item.name || 'Наблюдение')).join(' | ') : 'Наблюдений владельца пока нет.', 980, 20, false);
      const allergyHeight = 78 + allergyLines.length * 30 + noteLines.length * 28 + 16;
      if (y + allergyHeight > bottom) continuePage('04 АЛЛЕРГИИ И ИЗМЕНЕНИЯ СОСТОЯНИЯ');
      box(y, allergyHeight);
      text('04 АЛЛЕРГИИ И ИЗМЕНЕНИЯ СОСТОЯНИЯ', 95, y + 36, 20, '#53716f');
      write(allergyLines, 95, y + 78, 22, '#07383a', false);
      write(noteLines, 95, y + 78 + allergyLines.length * 30, 20, '#53716f', false);
      y += allergyHeight + 18;
      const summaryHeight = 200;
      if (y + summaryHeight > bottom) continuePage('05 ИТОГОВАЯ СВОДКА');
      box(y, summaryHeight, true);
      text('05 ИТОГОВАЯ СВОДКА', 95, y + 36, 20, '#53716f');
      text(`Текущий вес: ${last.toFixed(1).replace('.', ',')} кг`, 95, y + 88, 26);
      text(`Кормлений: ${feeds.length} · записей веса: ${weights.length}`, 95, y + 136, 24);
      text('Отчёт содержит только внесённые данные.', 95, y + 176, 19, '#53716f');
      ship();
      doc.save(`nutripate-vet-report-${p.name || 'pet'}.pdf`); toast('PDF-отчёт скачан');
    };
    const photo = new Image(); photo.onload = () => draw(photo); photo.onerror = () => draw(null); photo.src = typeof petPhoto === 'function' ? petPhoto(p) : '';
    if (photo.complete && photo.naturalWidth) draw(photo);
  };
}());
