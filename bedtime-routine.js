const activities = [
  ['bath', 'Bath'],
  ['pajamas', 'Pajamas'],
  ['brush', 'Brush teeth'],
  ['toilet', 'Toilet'],
  ['book', 'Story time'],
  ['cuddle', 'Cuddle'],
  ['song', 'Song'],
  ['white', 'White noise'],
  ['goodnight', 'Say goodnight'],
  ['lights', 'Lights out'],
];

const illustrationPaths = Object.fromEntries(activities.map(([id]) => [id, `/assets/bedtime-stickers/${id}.svg`]));

const routineDraftKey = 'ncfm:bedtime-routine:v1';
const chosen = [];
let restoredDraft = false;
let draftStorageAvailable = true;
try {
  const stored = JSON.parse(localStorage.getItem(routineDraftKey) || '[]');
  if (Array.isArray(stored)) {
    const valid = new Set(activities.map(([id]) => id));
    chosen.push(...[...new Set(stored.filter(id => valid.has(id)))].slice(0, 5));
    restoredDraft = chosen.length > 0;
  }
} catch { draftStorageAvailable = false; }
function saveRoutineDraft() {
  try {
    if (chosen.length) localStorage.setItem(routineDraftKey, JSON.stringify(chosen));
    else localStorage.removeItem(routineDraftKey);
    draftStorageAvailable = true;
  } catch { draftStorageAvailable = false; }
}
const picker = document.querySelector('#picker');
const list = document.querySelector('#list');
const activityFor = (id) => activities.find(([activityId]) => activityId === id);
let draggedId = null;

function iconIllustration(id, label = '') {
  return `<img class="routine-illustration" src="${illustrationPaths[id]}" alt="${label}">`;
}
function iconData(id) { return illustrationPaths[id]; }
function moveItem(fromId, toId, focusAction = '') {
  const from = chosen.indexOf(fromId);
  const to = chosen.indexOf(toId);
  if (from < 0 || to < 0 || from === to) return;
  chosen.splice(from, 1);
  chosen.splice(to, 0, fromId);
  saveRoutineDraft();
  render(`${activityFor(fromId)[1]} moved to step ${to + 1}.`);
  if (focusAction) focusOrderControl(fromId, focusAction);
}
function focusOrderControl(id, action) {
  const row = list.querySelector(`[data-id="${id}"]`);
  const wanted = row?.querySelector(`[data-order-action="${action}"]:not(:disabled)`);
  (wanted || row?.querySelector('button:not(:disabled)'))?.focus({preventScroll:true});
}
function render(message = '') {
  const selected = new Set(chosen);
  picker.innerHTML = activities.map(([id, label]) => `
    <button type="button" class="sticker ${selected.has(id) ? 'selected' : ''}" data-id="${id}" aria-pressed="${selected.has(id)}">
      <span class="icon-tile">${iconIllustration(id)}</span><em>${label}</em><b aria-hidden="true">✓</b>
    </button>`).join('');
  document.querySelector('#count').textContent = `${chosen.length} of 5 selected`;
  const feedbackRow = document.querySelector('#routine-feedback-row');
  feedbackRow.hidden = !chosen.length && !message;
  const limit = chosen.length === 5 ? '5 of 5 selected. Remove a step to choose another.' : '';
  document.querySelector('#routine-feedback').textContent = message ? [message,limit].filter(Boolean).join(' ') : limit || (chosen.length ? 'Tap any chosen sticker to remove it.' : '');
  document.querySelector('#routine-order-link').hidden = !chosen.length;
  document.querySelector('#routine-order').classList.toggle('has-steps', chosen.length > 0);
  document.querySelector('#routine-draft-note').textContent = !draftStorageAvailable ? 'This browser could not save your steps.' : 'Steps are saved on this device. Clear all removes them.';
  document.querySelector('#clear').disabled = !chosen.length;
  const complete = chosen.length >= 1;
  document.querySelector('#make').disabled = !complete;
  document.querySelector('#next').disabled = !complete;
  list.innerHTML = chosen.length ? chosen.map((id, index) => {
    const [, label] = activityFor(id);
    return `<li class="row" draggable="true" data-id="${id}"><span>${index + 1}</span><i class="row-icon">${iconIllustration(id)}</i><strong>${label}</strong><div class="routine-order-actions"><button class="routine-order-action" type="button" data-order-action="up" aria-label="Move ${label} up" title="Move up" ${index === 0 ? 'disabled' : ''}>↑</button><button class="routine-order-action" type="button" data-order-action="down" aria-label="Move ${label} down" title="Move down" ${index === chosen.length - 1 ? 'disabled' : ''}>↓</button><button class="routine-order-action remove-step" type="button" data-order-action="remove" aria-label="Remove ${label}" title="Remove step">×</button></div></li>`;
  }).join('') : '<li class="empty">Pick one to five stickers to make a little routine your child can follow.</li>';
  document.querySelector('#next').textContent = chosen.length ? `Make our chart · ${chosen.length}/5` : 'Make our chart';
}

function showChart() {
  if (chosen.length < 1) return;
  document.querySelector('#steps').innerHTML = chosen.map((id, index) => {
    const [, label] = activityFor(id);
    return `<article class="step"><b>${index + 1}</b><i class="step-icon">${iconIllustration(id, label)}</i><span>${label}</span><input class="check" type="checkbox" aria-label="Mark ${label} complete"></article>`;
  }).join('');
  document.querySelector('#builder').hidden = true;
  document.querySelector('#chart').hidden = false;
  window.scrollTo(0, 0);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}
async function saveChartImage() {
  const button = document.querySelector('#png');
  button.disabled = true;
  button.textContent = 'Preparing image…';
  try {
    await document.fonts.ready;
    const images = await Promise.all(chosen.map((id) => loadImage(iconData(id))));
    const canvas = document.createElement('canvas');
    canvas.width = 1200; canvas.height = 1800;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#ffcc32'; ctx.lineWidth = 12; ctx.strokeRect(48, 48, 1104, 1704);
    ctx.fillStyle = '#071b3d'; ctx.textAlign = 'center';
    ctx.font = '800 30px Nunito, sans-serif'; ctx.fillText('OUR BEDTIME ROUTINE', 600, 132);
    ctx.font = '700 72px Fredoka, sans-serif'; ctx.fillText('Our little steps', 600, 230); ctx.fillText('before sleep.', 600, 315);
    ctx.fillStyle = '#45617b'; ctx.font = '700 25px Nunito, sans-serif'; ctx.fillText('Print it to check off the steps, or cut along the dotted lines.', 600, 370);
    chosen.forEach((id, index) => {
      const [, label] = activityFor(id);
      const y = 430 + index * 245;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#c7bbab'; ctx.lineWidth = 3; ctx.setLineDash([11, 9]);
      ctx.beginPath(); ctx.roundRect(82, y, 1036, 198, 27); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffcc32'; ctx.beginPath(); ctx.arc(193, y + 99, 38, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#071b3d'; ctx.font = '800 30px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(index + 1), 193, y + 110);
      ctx.fillStyle = '#dceefa'; ctx.beginPath(); ctx.roundRect(270, y + 25, 148, 148, 22); ctx.fill();
      ctx.drawImage(images[index], 282, y + 37, 124, 124);
      ctx.textAlign = 'left'; ctx.fillStyle = '#071b3d'; ctx.font = '700 43px Fredoka, sans-serif'; ctx.fillText(label, 470, y + 112);
      ctx.strokeStyle = '#071b3d'; ctx.lineWidth = 6; ctx.strokeRect(1016, y + 70, 56, 56);
    });
    const link = document.createElement('a');
    link.download = 'our-bedtime-routine.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  } catch { window.print(); } finally {
    button.disabled = false; button.textContent = 'Save as image';
  }
}

picker.addEventListener('click', (event) => {
  const button = event.target.closest('[data-id]');
  if (!button) return;
  const id = button.dataset.id;
  const index = chosen.indexOf(id);
  const [,label] = activityFor(id);
  if (index >= 0) chosen.splice(index, 1);
  else if (chosen.length < 5) chosen.push(id);
  else {
    document.querySelector('#routine-feedback').textContent = 'You already have 5 steps. Remove a step to add ' + label + '.';
    return;
  }
  saveRoutineDraft();
  render(index >= 0 ? label + ' removed.' : label + ' added.');
  picker.querySelector(`[data-id="${id}"]`)?.focus({preventScroll:true});
});
list.addEventListener('click', (event) => {
  const button = event.target.closest('[data-order-action]');
  const row = button?.closest('.row');
  if (!row) return;
  const id = row.dataset.id;
  const index = chosen.indexOf(id);
  const action = button.dataset.orderAction;
  if (action === 'up' && index > 0) moveItem(id, chosen[index - 1], action);
  else if (action === 'down' && index < chosen.length - 1) moveItem(id, chosen[index + 1], action);
  else if (action === 'remove') {
    chosen.splice(index, 1);
    saveRoutineDraft();
    render(activityFor(id)[1] + ' removed.');
    if (chosen.length) focusOrderControl(chosen[Math.min(index, chosen.length - 1)], 'remove');
    else picker.querySelector(`[data-id="${id}"]`)?.focus({preventScroll:true});
  }
});
list.addEventListener('dragstart', (event) => {
  const row = event.target.closest('.row');
  if (!row || event.target.closest('button')) { event.preventDefault(); return; }
  draggedId = row.dataset.id;
  event.dataTransfer.effectAllowed = 'move';
});
list.addEventListener('dragover', (event) => {
  const row = event.target.closest('.row');
  if (!row || !draggedId) return;
  event.preventDefault();
  list.querySelectorAll('.row').forEach((item) => item.classList.remove('drag-over'));
  row.classList.add('drag-over');
});
list.addEventListener('drop', (event) => {
  event.preventDefault();
  const row = event.target.closest('.row');
  if (row && draggedId) moveItem(draggedId, row.dataset.id);
  draggedId = null;
});
list.addEventListener('dragend', () => {
  draggedId = null;
  list.querySelectorAll('.row').forEach((item) => item.classList.remove('drag-over'));
});
document.querySelector('#clear').addEventListener('click', () => {
  chosen.length = 0;
  saveRoutineDraft();
  render('Routine cleared.');
  picker.querySelector('button')?.focus({preventScroll:true});
});
document.querySelector('#make').addEventListener('click', showChart);
document.querySelector('#next').addEventListener('click', showChart);
document.querySelector('#edit').addEventListener('click', (event) => {
  event.preventDefault();
  document.querySelector('#chart').hidden = true;
  document.querySelector('#builder').hidden = false;
  window.scrollTo(0, 0);
});
document.querySelector('#print').addEventListener('click', () => window.print());
document.querySelector('#png').addEventListener('click', saveChartImage);
render(restoredDraft ? 'Your saved routine is back.' : '');
