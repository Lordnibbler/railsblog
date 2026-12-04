(() => {
  'use strict';
  const data = window.REPORT_DATA;
  if (!data) return;
  const months = data.months;
  const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const label = m => `${names[Number(m.slice(5)) - 1]} ${m.slice(0,4)}`;
  const el = (tag, className, text) => {const n=document.createElement(tag);if(className)n.className=className;if(text!==undefined)n.textContent=text;return n;};
  const link = (text,url) => {const a=el('a','',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
  const siteHistory = month => {
    const year=Number(month.slice(0,4)), m=Number(month.slice(5));
    const next=m===12 ? `${year+1}-01` : `${year}-${String(m+1).padStart(2,'0')}`;
    // Pacific offsets at month boundaries for this December 2025–November 2026 window.
    const boundary = value => `${value}-01T00:00:00${Number(value.slice(5)) >= 4 && Number(value.slice(5)) <= 11 ? '-07:00' : '-08:00'}`;
    const start=encodeURIComponent(boundary(month)), end=encodeURIComponent(boundary(next));
    return `https://github.com/Lordnibbler/railsblog/commits/${data.heads.site}/?since=${start}&until=${end}`;
  };
  let repo = 'all', selected = months.length - 1, measure = 'monthly';
  const chart = document.getElementById('chart');
  const bots = document.getElementById('show-bots');
  const values = m => ({site:repo !== 'game' ? m.site_ben : 0, game:repo !== 'site' ? m.game_ben : 0, bot:bots.checked ? (repo !== 'game' ? m.site_bot : 0) + (repo !== 'site' ? m.game_bot : 0) : 0});
  const events = () => data.events.filter(e => repo==='all'||e.repo===repo);
  function eventList(items) {
    const list=el('ul','event-list');
    for(const event of items) {
      const li=el('li');
      const title=event.url ? link(event.title,event.url) : el('strong','',event.title);
      li.append(title,el('p','',event.description),el('span','event-source',event.source || (event.repo==='site' ? `My site · PR #${event.pr}` : 'SquareCrusher · local private repository review')));
      list.append(li);
    }
    return list;
  }
  function detail() {
    const m=months[selected],v=values(m),node=document.getElementById('month-detail');
    node.replaceChildren(el('h4','',label(m.month)),el('p','',m.summary));
    const count=el('p','month-count','Selected view: ');
    if(repo!=='game')count.append(link(`${v.site} changes I authored in my site`,siteHistory(m.month)));
    if(repo==='all')count.append(' · ');
    if(repo!=='site')count.append(`${v.game} changes I authored in my game`);
    count.append(bots.checked ? ` · ${v.bot} bot updates.` : ' · bot updates hidden.');
    node.append(count);
    const selectedEvents=events().filter(e=>e.month===m.month);
    if(selectedEvents.length)node.append(eventList(selectedEvents));
    if(repo!=='game'&&m.site_commits.length) {
      const details=el('details','commit-evidence');details.append(el('summary','',`Browse ${m.site_commits.length} linked site commits`));
      const list=el('ul');
      m.site_commits.forEach(c=>{const li=el('li');li.append(link(c.subject,c.url),el('span','',` · ${c.kind==='ben'?'my work':'bot update'}`));list.append(li);});
      details.append(list);node.append(details);
    }
    chart.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
    document.querySelectorAll('[data-milestone-month]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.milestoneMonth===m.month)));
  }
  function matrixDetail(area,month) {
    const items=events().filter(e=>e.month===month&&e.areas.includes(area));
    const node=document.getElementById('matrix-detail');
    node.replaceChildren(el('h4','',`${data.areas[area]} · ${label(month)}`),eventList(items));
    document.querySelectorAll('[data-matrix-cell]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.matrixCell===`${area}:${month}`)));
  }
  function renderMatrix() {
    const table=document.getElementById('work-matrix');
    const caption=table.querySelector('caption');table.replaceChildren(caption);
    const head=el('thead'),row=el('tr');const corner=el('th','','Work area');corner.scope='col';row.append(corner);
    months.forEach(m=>{const th=el('th','',m.month.endsWith('-12') ? `Dec ${m.month.slice(2,4)}${m.month===data.partial_month?'*':''}` : names[Number(m.month.slice(5))-1]);th.scope='col';th.title=label(m.month)+(m.month===data.partial_month?' (through December 3)':'');row.append(th);});head.append(row);table.append(head);
    const body=el('tbody');
    for(const [area,name] of Object.entries(data.areas)) {
      const tr=el('tr'),th=el('th','',name);th.scope='row';tr.append(th);
      for(const m of months) {
        const items=events().filter(e=>e.month===m.month&&e.areas.includes(area));
        const td=el('td');
        if(items.length) {
          const b=el('button',`matrix-cell density-${Math.min(items.length,3)}`,items.length);
          b.type='button';b.dataset.matrixCell=`${area}:${m.month}`;b.setAttribute('aria-pressed','false');
          b.setAttribute('aria-label',`${name}, ${label(m.month)}: ${items.length} selected changes. Show evidence.`);
          b.addEventListener('click',()=>matrixDetail(area,m.month));td.append(b);
        } else {const empty=el('span','matrix-empty','·');empty.setAttribute('aria-label',`No selected evidence for ${name} in ${label(m.month)}`);td.append(empty);}
        tr.append(td);
      }
      body.append(tr);
    }
    table.append(body);
    document.getElementById('matrix-detail').textContent='Select a filled cell to explore its supporting changes. Counts represent selected work items, not hours or productivity.';
  }
  function renderMilestones() {
    const rail=document.getElementById('milestone-rail');rail.replaceChildren();
    events().filter(e=>e.milestone).forEach(e=>{
      const b=el('button','milestone');b.type='button';b.dataset.milestoneMonth=e.month;
      b.append(el('span','milestone-date',label(e.month)),el('strong','',e.title),el('small','',e.repo==='site'?'My site':'SquareCrusher'));
      b.addEventListener('click',()=>{selected=months.findIndex(m=>m.month===e.month);detail();document.getElementById('month-detail').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'nearest'});});rail.append(b);
    });
  }
  function render() {
    chart.replaceChildren();chart.style.gridTemplateColumns=`repeat(${months.length},minmax(0,1fr))`;
    const running={site:0,game:0,bot:0};
    const vals=months.map(m=>{const v=values(m);if(measure==='monthly')return v;for(const k of Object.keys(running))running[k]+=v[k];return {...running};}),max=Math.max(1,...vals.map(v=>v.site+v.game+v.bot));
    vals.forEach((v,i)=>{
      const total=v.site+v.game+v.bot;
      const b=el('button','month-bar');b.type='button';
      if(months[i].month===data.partial_month)b.classList.add('partial-month');
      b.setAttribute('aria-label',`${label(months[i].month)}${months[i].month===data.partial_month?' (partial, through December 3)':''}${measure==='cumulative'?' cumulative through this month':''}: ${v.site} site commits I authored, ${v.game} game commits I authored${bots.checked?`, ${v.bot} bot updates`:''}. Read summary and linked evidence.`);
      b.title=`${label(months[i].month)} · ${total} ${measure} commits${months[i].month===data.partial_month?' (partial month)':''}`;
      const count=el('span','bar-total',total),stack=el('span','bar-stack');stack.style.height=`${total/max*73}%`;
      for(const kind of ['site','game','bot']){const block=el('span',`bar-${kind}`);block.style.height=`${total?v[kind]/total*100:0}%`;stack.append(block);}
      b.append(count,stack,el('span','bar-label',`${names[Number(months[i].month.slice(5))-1]}${months[i].month===data.partial_month?'*':''}`));
      if(events().some(e=>e.month===months[i].month&&e.milestone))b.classList.add('has-milestone');
      b.addEventListener('click',()=>{selected=i;detail();});chart.append(b);
    });
    renderMilestones();detail();renderMatrix();
  }
  document.querySelectorAll('[data-repo]').forEach(b=>b.addEventListener('click',()=>{repo=b.dataset.repo;document.querySelectorAll('[data-repo]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));render();}));
  document.querySelectorAll('[data-measure]').forEach(b=>b.addEventListener('click',()=>{
    measure=b.dataset.measure;
    document.querySelectorAll('[data-measure]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));
    document.getElementById('chart-measure-note').textContent=measure==='cumulative'
      ? 'Running total since December 2025, not a measure of acceleration or productivity. Month details show that month’s contributions. December is partial, through December 3.'
      : 'Commits recorded each month. December is partial, through December 3.';
    render();
  }));
  bots.addEventListener('change',render);
  const tbody=document.getElementById('monthly-rows');
  months.forEach(m=>{
    const tr=el('tr'),th=el('th','',label(m.month));th.scope='row';tr.append(th);
    const site=el('td');site.append(link(String(m.site_ben),siteHistory(m.month)));tr.append(site,el('td','',m.game_ben));
    const bot=el('td');bot.append(link(String(m.site_bot+m.game_bot),siteHistory(m.month)));tr.append(bot,el('td','',m.summary));tbody.append(tr);
  });
  document.getElementById('ben-total').textContent=months.reduce((s,m)=>s+m.site_ben+m.game_ben,0);
  document.getElementById('bot-total').textContent=months.reduce((s,m)=>s+m.site_bot+m.game_bot,0);
  document.getElementById('site-sha').textContent=data.heads.site.slice(0,12);
  document.getElementById('site-snapshot').href=`https://github.com/Lordnibbler/railsblog/commit/${data.heads.site}`;
  document.getElementById('game-sha').textContent=data.heads.game.slice(0,12);
  let openStates=[];
  window.addEventListener('beforeprint',()=>{openStates=[...document.querySelectorAll('details')].map(d=>[d,d.open]);openStates.filter(([d])=>!d.classList.contains('commit-evidence')).forEach(([d])=>d.open=true);});
  window.addEventListener('afterprint',()=>openStates.forEach(([d,open])=>d.open=open));
  document.getElementById('print').addEventListener('click',()=>window.print());
  // Autoplay only while visible; explicit user pauses are respected until reload.
  const video=document.getElementById('game-video'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let visible=false,userPaused=false,automaticPause=false;
  video.muted=true;
  const pauseAutomatically=()=>{if(!video.paused){automaticPause=true;video.pause();}};
  const syncVideo=()=>{if(visible&&!document.hidden&&!reduced.matches&&!userPaused){video.play().catch(()=>{});}else if(!visible||document.hidden||reduced.matches)pauseAutomatically();};
  video.addEventListener('pause',()=>{if(automaticPause)automaticPause=false;else userPaused=true;});
  video.addEventListener('play',()=>{userPaused=false;});
  if(reduced.matches){video.autoplay=false;pauseAutomatically();}
  const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;syncVideo();},{threshold:0.2});observer.observe(video);
  document.addEventListener('visibilitychange',syncVideo);reduced.addEventListener('change',syncVideo);
  render();
})();
