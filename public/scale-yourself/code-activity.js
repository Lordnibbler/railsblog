(() => {
  const data = window.CODE_ACTIVITY_DATA;
  const root = document.getElementById('code-activity');
  if (!data || !root) return;
  const number = n => n.toLocaleString('en-US');
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const languages = ['Ruby', 'JavaScript', 'Swift'];
  let repo = 'all';
  function render() {
    const rows = data.rows.filter(row => repo === 'all' || row.repo === repo);
    const cards = root.querySelector('.code-language-totals');
    const chart = root.querySelector('.code-months');
    cards.replaceChildren();
    chart.replaceChildren();
    languages.forEach((language, i) => {
      const selected = rows.filter(row => row.language === language);
      const added = selected.reduce((sum, row) => sum + row.added, 0);
      const removed = selected.reduce((sum, row) => sum + row.removed, 0);
      const card = make('div', `code-language code-language-${i}`);
      card.append(make('h4', '', language), make('strong', '', `+${number(added)}`), make('span', '', `lines added · ${number(removed)} removed`));
      cards.append(card);
    });
    const months = [...new Set(rows.map(row => row.month))].map(month => ({
      month, values: languages.map(language => rows.filter(row => row.month === month && row.language === language).reduce((sum, row) => sum + row.added, 0)),
      removed: rows.filter(row => row.month === month).reduce((sum, row) => sum + row.removed, 0)
    }));
    const max = Math.max(1, ...months.map(m => m.values.reduce((a, b) => a + b, 0)));
    months.forEach(m => {
      const label = new Date(`${m.month}-01T12:00:00Z`).toLocaleDateString('en-US', {month: 'short', year: '2-digit', timeZone: 'UTC'});
      const total = m.values.reduce((a, b) => a + b, 0);
      const row = make('div', 'code-month');
      row.append(make('span', 'code-month-label', label + (m.month === '2026-12' ? '*' : '')));
      const track = make('div', 'code-track');
      track.setAttribute('role', 'img');
      track.setAttribute('aria-label', `${label}: ${m.values.map((v, i) => `${number(v)} ${languages[i]} lines added`).join(', ')}; ${number(m.removed)} lines removed`);
      track.title = track.getAttribute('aria-label');
      m.values.forEach((value, i) => {
        const bar = make('span', `code-segment code-language-${i}`);
        bar.style.width = `${value / max * 100}%`;
        track.append(bar);
      });
      row.append(track, make('span', 'code-month-value', `+${number(total)}`), make('span', 'code-removed', `−${number(m.removed)}`));
      chart.append(row);
    });
  }
  root.querySelectorAll('[data-code-repo]').forEach(button => button.addEventListener('click', () => {
    repo = button.dataset.codeRepo;
    root.querySelectorAll('[data-code-repo]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    render();
  }));
  render();
})();
