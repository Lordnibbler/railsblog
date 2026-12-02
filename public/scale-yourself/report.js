(() => {
  'use strict';
  const data = window.REPORT_DATA;
  if (!data) return;
  const months = data.months;
  const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const label = m => `${names[Number(m.slice(5)) - 1]} ${m.slice(0,4)}`;
  let repo = 'all', selected = 9;
  const chart = document.getElementById('chart');
  const bots = document.getElementById('show-bots');
  const values = m => ({site:repo !== 'game' ? m.site_ben : 0, game:repo !== 'site' ? m.game_ben : 0, bot:bots.checked ? (repo !== 'game' ? m.site_bot : 0) + (repo !== 'site' ? m.game_bot : 0) : 0});
  function detail() {
    const m = months[selected], v = values(m);
    const node = document.getElementById('month-detail');
    node.replaceChildren();
    const title = document.createElement('h4'); title.textContent = label(m.month);
    const summary = document.createElement('p'); summary.textContent = m.summary;
    const counts = document.createElement('p'); counts.className = 'month-count';
    counts.textContent = `Selected view: ${v.site + v.game} Ben-authored commits${bots.checked ? ` · ${v.bot} bot-authored updates` : ' · bot updates hidden'}. Summary covers both repositories.`;
    node.append(title,summary,counts);
    chart.querySelectorAll('button').forEach((b,i) => b.setAttribute('aria-pressed', String(i === selected)));
  }
  function render() {
    chart.replaceChildren();
    const vals = months.map(values);
    const max = Math.max(1,...vals.map(v => v.site + v.game + v.bot));
    vals.forEach((v,i) => {
      const total = v.site + v.game + v.bot;
      const button = document.createElement('button'); button.type = 'button'; button.className = 'month-bar';
      button.setAttribute('aria-label', `${label(months[i].month)}: ${v.site} site commits by Ben, ${v.game} game commits by Ben${bots.checked ? `, ${v.bot} bot updates` : ''}. Read summary.`);
      button.title = `${label(months[i].month)} · ${total} commits in selected view`;
      const count = document.createElement('span'); count.className = 'bar-total'; count.textContent = total;
      const stack = document.createElement('span'); stack.className = 'bar-stack'; stack.style.height = `${total / max * 73}%`;
      for (const kind of ['site','game','bot']) {
        const block = document.createElement('span'); block.className = `bar-${kind}`; block.style.height = `${total ? v[kind] / total * 100 : 0}%`; stack.append(block);
      }
      const name = document.createElement('span'); name.className = 'bar-label'; name.textContent = names[Number(months[i].month.slice(5))-1];
      button.append(count,stack,name); button.addEventListener('click',() => {selected=i;detail();}); chart.append(button);
    });
    detail();
  }
  document.querySelectorAll('[data-repo]').forEach(button => button.addEventListener('click',() => {
    repo=button.dataset.repo;
    document.querySelectorAll('[data-repo]').forEach(b => b.setAttribute('aria-pressed',String(b === button)));
    render();
  }));
  bots.addEventListener('change', render);
  const tbody = document.getElementById('monthly-rows');
  months.forEach(m => {
    const tr = document.createElement('tr');
    [label(m.month),m.site_ben,m.game_ben,m.site_bot+m.game_bot,m.summary].forEach((text,i) => {
      const cell = document.createElement(i === 0 ? 'th':'td'); if(i === 0) cell.scope='row'; cell.textContent=text; tr.append(cell);
    }); tbody.append(tr);
  });
  document.getElementById('ben-total').textContent = months.reduce((s,m)=>s+m.site_ben+m.game_ben,0);
  document.getElementById('bot-total').textContent = months.reduce((s,m)=>s+m.site_bot+m.game_bot,0);
  document.getElementById('site-sha').textContent=data.heads.site.slice(0,12);
  document.getElementById('game-sha').textContent=data.heads.game.slice(0,12);
  let openStates=[];
  window.addEventListener('beforeprint',()=>{openStates=[...document.querySelectorAll('details')].map(d=>[d,d.open]);openStates.forEach(([d])=>d.open=true);});
  window.addEventListener('afterprint',()=>openStates.forEach(([d,open])=>d.open=open));
  document.getElementById('print').addEventListener('click',()=>window.print());
  render();
})();
