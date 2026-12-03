(() => {
  'use strict';
  const data = window.AI_ACTIVITY;
  const host = document.getElementById('ai-trends');
  if (!data || !host) return;
  const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const series = [ ['codex_threads_started','Codex threads started','threads'], ['site_authored_commits','Site commits I authored','commits'] ];
  for (const [key,title,kind] of series) {
    const figure=document.createElement('figure');figure.className=`ai-series ${kind}`;
    const caption=document.createElement('figcaption');if (kind === 'commits') {
      const link=document.createElement('a');link.href='https://github.com/Lordnibbler/railsblog/commits/75a77db1e90aa5d31d0c6e364298acca04c46d09/';link.textContent=title;link.target='_blank';link.rel='noopener noreferrer';caption.append(link);
    } else caption.textContent=title;
    figure.append(caption);
    const bars=document.createElement('div');bars.className='ai-bars';
    for (const row of data.months) {
      const item=document.createElement('div');item.className='ai-month';
      const label=`${names[Number(row.month.slice(5))-1]} ${row.month.slice(0,4)}`;
      item.setAttribute('aria-label',`${label}: ${row[key]} ${title.toLowerCase()}`);
      const track=document.createElement('div');track.className='ai-track';
      const bar=document.createElement('span');bar.className='ai-bar';bar.style.height=`${row[key]/25*100}%`;
      const count=document.createElement('span');count.className='ai-count';count.textContent=row[key];
      track.append(count,bar);
      const month=document.createElement('small');month.textContent=label.slice(0,3);
      item.append(track,month);bars.append(item);
    }
    figure.append(bars);host.append(figure);
  }
})();
