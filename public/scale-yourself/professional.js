(() => {
  'use strict';
  const data = window.AI_ACTIVITY;
  const host = document.getElementById('ai-trends');
  if (!data || !host) return;
  const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  for(const id of ['ai-thread-total','ai-workspace-total'])document.getElementById(id).textContent=data.total_threads;
  document.getElementById('ai-active-days').textContent=data.active_days;
  function usageChart(id,rows){
    const host=document.getElementById(id),max=Math.max(1,...rows.map(r=>r.value));
    host.style.setProperty('--usage-columns',rows.length);
    rows.forEach(row=>{
      const item=document.createElement('div');item.className='usage-column';item.title=`${row.label}: ${row.value} thread starts`;
      item.setAttribute('aria-label',item.title);
      const track=document.createElement('div');track.className='usage-track';
      const count=document.createElement('span');count.className='usage-count';count.textContent=row.value;
      const bar=document.createElement('span');bar.className='usage-bar';bar.style.height=`${row.value/max*100}%`;
      const label=document.createElement('span');label.className='usage-label';label.textContent=row.label;
      track.append(count,bar);item.append(track,label);host.append(item);
    });
  }
  usageChart('ai-monthly',data.months.map(r=>({label:`${names[Number(r.month.slice(5))-1]} ${r.month.slice(2,4)}${r.month==='2026-12'?'*':''}`,value:r.codex_threads_started})));
  usageChart('ai-hours',data.hourly_starts.map((value,hour)=>({label:`${hour%12||12}${hour<12?'a':'p'}`,value})));
  const series = [ ['codex_threads_started','Codex threads started','threads'], ['site_authored_commits','Site commits I authored','commits'] ];
  for (const [key,title,kind] of series) {
    const figure=document.createElement('figure');figure.className=`ai-series ${kind}`;
    const caption=document.createElement('figcaption');if (kind === 'commits') {
      const link=document.createElement('a');link.href='https://github.com/Lordnibbler/railsblog/commits/391ab7b25293ebae5d7cd3eb6b4c50aa08d8c3a3/';link.textContent=title;link.target='_blank';link.rel='noopener noreferrer';caption.append(link);
    } else caption.textContent=title;
    figure.append(caption);
    const bars=document.createElement('div');bars.className='ai-bars';bars.style.gridTemplateColumns=`repeat(${data.months.length},minmax(0,1fr))`;
    for (const row of data.months) {
      const item=document.createElement('div');item.className='ai-month';
      const label=`${names[Number(row.month.slice(5))-1]} ${row.month.slice(0,4)}`;
      item.setAttribute('aria-label',`${label}: ${row[key]} ${title.toLowerCase()}`);
      const track=document.createElement('div');track.className='ai-track';
      const bar=document.createElement('span');bar.className='ai-bar';bar.style.height=`${row[key]/25*100}%`;
      const count=document.createElement('span');count.className='ai-count';count.textContent=row[key];
      track.append(count,bar);
      const month=document.createElement('small');month.textContent=label.slice(0,3)+(row.month==='2026-12'?'*':'');
      item.append(track,month);bars.append(item);
    }
    figure.append(bars);host.append(figure);
  }
})();
