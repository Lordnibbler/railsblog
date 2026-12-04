(() => {
  'use strict';
  const data=window.DELIVERY_DATA;
  if(!data)return;
  const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
  const link=(text,url)=>{const a=make('a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
  const names=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const monthLabel=m=>`${names[Number(m.slice(5))-1]} ${m.slice(0,4)}`;
  const monthly=document.getElementById('delivery-months');
  data.months.filter(m=>m.successful_deploys!==null).forEach(m=>{
    const tr=make('tr'),th=make('th',monthLabel(m.month));th.scope='row';tr.append(th);
    tr.append(make('td',m.successful_deploys===null?'Unavailable':m.successful_deploys),make('td',m.deploy_coverage),make('td',m.game_build_bumps),make('td',m.game_version_bumps));monthly.append(tr);
  });
  const jobs=document.getElementById('delivery-jobs');
  data.deploys.forEach(j=>{
    const tr=make('tr'),job=make('td');job.append(link(`#${j.job_number}`,j.url));
    tr.append(make('td',j.date),job,make('td',j.status),make('td',j.branch));
    const commit=make('td');commit.append(link(j.sha.slice(0,7),`https://github.com/Lordnibbler/railsblog/commit/${j.sha}`));tr.append(commit,make('td',j.duration_seconds===null?'—':`${Math.floor(j.duration_seconds/60)}m ${j.duration_seconds%60}s`));jobs.append(tr);
  });
  const releases=document.getElementById('delivery-releases');
  data.game_bumps.forEach(b=>{
    const tr=make('tr');tr.append(make('td',b.date),make('td',b.version_bump?`${b.version_before} → ${b.version}`:`${b.version} (unchanged)`),make('td',`${b.build_before} → ${b.build}`),make('td',b.version_bump?'App Store release (assumed)':'Build bump only'),make('td',`${b.title} · ${b.sha.slice(0,7)}`));releases.append(tr);
  });
})();
