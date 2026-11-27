const ANALYTICS_URL = 'https://henriquemaulaz-analytics.ajontosenio.workers.dev';

const labels = {
  totals: document.querySelector('#totals'),
  pages: document.querySelector('#pages'),
  actions: document.querySelector('#actions'),
  referrers: document.querySelector('#referrers'),
  daily: document.querySelector('#daily'),
  status: document.querySelector('#status'),
};

function list(target, rows, key) {
  target.replaceChildren();
  if (!rows?.length) { target.textContent = 'Sem dados públicos'; return; }
  for (const row of rows) {
    const item = document.createElement('li');
    const name = document.createElement('span');
    const count = document.createElement('strong');
    name.textContent = row[key] || 'direct';
    count.textContent = String(row.count);
    item.append(name, count);
    target.append(item);
  }
}

function endpoint() {
  return typeof globalThis.HENRIQUEMAULAZ_ANALYTICS_URL === 'string' ? globalThis.HENRIQUEMAULAZ_ANALYTICS_URL.replace(/\/$/, '') : ANALYTICS_URL;
}

async function load() {
  const base = endpoint();
  if (!base) { labels.status.textContent = 'O painel será ativado quando o endpoint de analytics for configurado.'; return; }
  try {
    const response = await fetch(`${base}/summary`, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('summary request failed');
    const data = await response.json();
    const totals = data.totals || {};
    labels.totals.replaceChildren();
    [['Eventos', totals.events], ['Visualizações', totals.pageViews], ['Cliques', totals.clicks], ['Sessões', totals.uniqueSessions]].forEach(([label, value]) => {
      const card = document.createElement('div'); card.className = 'metric';
      const number = document.createElement('strong'); number.textContent = String(value ?? 0);
      const caption = document.createElement('span'); caption.textContent = label;
      card.append(number, caption); labels.totals.append(card);
    });
    list(labels.pages, data.topPages, 'page');
    list(labels.actions, data.topActions, 'action');
    list(labels.referrers, data.referrers, 'source');
    list(labels.daily, data.dailyCounts, 'day');
    labels.status.textContent = 'Dados agregados atualizados.';
  } catch { labels.status.textContent = 'Não foi possível carregar os dados agora.'; }
}

load();
