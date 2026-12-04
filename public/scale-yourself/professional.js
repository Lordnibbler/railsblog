(() => {
  'use strict';
  const data = window.AI_ACTIVITY;
  if (!data) return;
  const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  document.getElementById('ai-thread-total').textContent=data.total_threads;
  function usageChart(id,rows,{showCounts=true}={}){
    const host=document.getElementById(id),max=Math.max(1,...rows.map(r=>r.value));
    host.style.setProperty('--usage-columns',rows.length);
    rows.forEach(row=>{
      const item=document.createElement('div');item.className='usage-column';item.title=`${row.label}: ${row.value} thread starts`;
      item.setAttribute('aria-label',item.title);
      const track=document.createElement('div');track.className='usage-track';
      const count=document.createElement('span');count.className='usage-count';count.textContent=row.value;
      // Reserve label space only for charts that display counts.
      const ratio=row.value/max;
      const bar=document.createElement('span');bar.className='usage-bar';
      bar.style.height=row.value===0?'0%':showCounts?`calc(${ratio*100}% - ${ratio*2}rem)`:`${ratio*100}%`;
      const label=document.createElement('span');label.className='usage-label';label.textContent=row.label;
      if(showCounts) track.append(count);
      track.append(bar);item.append(track,label);host.append(item);
    });
  }
  usageChart('ai-monthly',data.months.map(r=>({label:`${names[Number(r.month.slice(5))-1]} ${r.month.slice(2,4)}${r.month==='2026-12'?'*':''}`,value:r.codex_threads_started})));
  usageChart('ai-hours',data.hourly_starts.map((value,hour)=>({label:`${hour%12||12}${hour<12?'a':'p'}`,value})),{showCounts:false});
})();
