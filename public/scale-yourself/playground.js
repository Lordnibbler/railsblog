(() => {
  'use strict';
  const canvas=document.getElementById('play-canvas');
  if(!canvas)return;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const scoreNode=document.getElementById('play-score'),comboNode=document.getElementById('play-combo');
  const status=document.getElementById('play-status'),overlay=document.getElementById('play-overlay');
  const pauseButton=document.getElementById('play-motion'),panel=document.querySelector('.playground');
  let w=480,h=300,score=0,combo=0,bestCombo=0,comboRemaining=0,started=false,paused=reduce.matches,visible=true,dragging=false,pointerActive=false;
  let frame=0,lastFrame=0,particles=[],squares=[],pointer={x:240,y:150},celebrated=false;
  const colors=['#c9b5ff','#8ee7cf','#f9e71c','#b19ae9'];
  const random=(a,b)=>a+Math.random()*(b-a);
  const comboWindow=.7;
  function spawn(foe=false){
    const size=random(22,34),margin=size+18,edge=Math.floor(random(0,4)),speed=random(48,80);
    const s={foe,x:random(margin,w-margin),y:random(margin,h-margin),size,vx:0,vy:0,color:foe?'#ff637b':colors[Math.floor(Math.random()*colors.length)],angle:0};
    if(edge===0){s.x=-margin;s.vx=speed;}
    else if(edge===1){s.x=w+margin;s.vx=-speed;}
    else if(edge===2){s.y=-margin;s.vy=speed;}
    else{s.y=h+margin;s.vy=-speed;}
    // Static mode keeps targets reachable without requiring animation.
    if(paused){s.x=random(margin,w-margin);s.y=random(margin,h-margin);}
    return s;
  }
  const newField=()=>[...Array.from({length:4},()=>spawn()),...Array.from({length:3},()=>spawn(true))];
  function exited(s){
    const margin=s.size+20;
    return (s.vx>0&&s.x>w+margin)||(s.vx<0&&s.x<-margin)||(s.vy>0&&s.y>h+margin)||(s.vy<0&&s.y<-margin);
  }
  function intersects(s,x,y,from){
    const radius=s.size/2+12;
    let low=0,high=1;
    for(const [origin,delta,center] of [[from.x,x-from.x,s.x],[from.y,y-from.y,s.y]]){
      if(delta===0){if(Math.abs(origin-center)>radius)return false;continue;}
      const a=(center-radius-origin)/delta,b=(center+radius-origin)/delta;
      low=Math.max(low,Math.min(a,b));high=Math.min(high,Math.max(a,b));
      if(low>high)return false;
    }
    return s.x+s.size/2>=0&&s.x-s.size/2<=w&&s.y+s.size/2>=0&&s.y-s.size/2<=h;
  }
  function resize(){
    const box=canvas.getBoundingClientRect(),oldW=w,oldH=h;
    w=box.width;h=box.height;
    const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    pointer={x:w/2,y:h/2};squares.forEach(s=>{s.x=s.x/oldW*w;s.y=s.y/oldH*h;});
    if(!squares.length)squares=newField();
    draw();
  }
  function draw(){
    ctx.clearRect(0,0,w,h);
    ctx.strokeStyle='rgba(205,187,246,.08)';ctx.lineWidth=1;
    for(let x=16;x<w;x+=32){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
    for(let y=16;y<h;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
    for(const s of squares){
      ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.angle);
      ctx.shadowBlur=paused?0:16;ctx.shadowColor=s.color;ctx.strokeStyle=s.color;ctx.lineWidth=2;ctx.fillStyle=s.color+'20';
      ctx.fillRect(-s.size/2,-s.size/2,s.size,s.size);ctx.strokeRect(-s.size/2,-s.size/2,s.size,s.size);ctx.shadowBlur=0;
      ctx.fillStyle=s.color;
      if(s.foe){
        ctx.beginPath();ctx.moveTo(-8,-8);ctx.lineTo(-2,-2);ctx.moveTo(-2,-8);ctx.lineTo(-8,-2);ctx.moveTo(2,-8);ctx.lineTo(8,-2);ctx.moveTo(8,-8);ctx.lineTo(2,-2);ctx.stroke();
        ctx.beginPath();ctx.moveTo(-7,8);ctx.lineTo(0,3);ctx.lineTo(7,8);ctx.stroke();
      }else{ctx.fillRect(-7,-5,4,5);ctx.fillRect(3,-5,4,5);ctx.fillRect(-5,6,10,2);}
      ctx.restore();
    }
    for(const p of particles){ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,p.size,p.size);}ctx.globalAlpha=1;
    if(started&&combo){ctx.fillStyle='#f9e71c';ctx.fillRect(0,h-4,w*comboRemaining/comboWindow,4);}
    if(started){
      ctx.strokeStyle='#ffffff90';ctx.lineWidth=1;ctx.beginPath();ctx.arc(pointer.x,pointer.y,20,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.moveTo(pointer.x-6,pointer.y);ctx.lineTo(pointer.x+6,pointer.y);ctx.moveTo(pointer.x,pointer.y-6);ctx.lineTo(pointer.x,pointer.y+6);ctx.stroke();
    }
  }
  function tick(time){
    frame=0;const dt=Math.min((time-lastFrame)/1000,.04)||.016;lastFrame=time;
    if(started&&!paused&&visible&&!document.hidden){
      squares=squares.map(s=>{s.x+=s.vx*dt;s.y+=s.vy*dt;return exited(s)?spawn(s.foe):s;});
      particles=particles.filter(p=>p.life>0);particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt*1.5;});
      if(combo){comboRemaining=Math.max(0,comboRemaining-dt);if(!comboRemaining){combo=0;comboNode.textContent='0×';}}
      if(pointerActive)crush(pointer.x,pointer.y);
      draw();if(started)frame=requestAnimationFrame(tick);
    }
  }
  function animate(){if(started&&!frame&&!paused&&visible&&!document.hidden){lastFrame=performance.now();frame=requestAnimationFrame(tick);}else draw();}
  function syncPause(){dragging=false;if(paused)squares.forEach(s=>{s.x=Math.max(s.size,Math.min(w-s.size,s.x));s.y=Math.max(s.size,Math.min(h-s.size,s.y));});pauseButton.textContent=paused?'Resume motion':'Pause motion';pauseButton.setAttribute('aria-pressed',String(paused));if(paused&&frame){cancelAnimationFrame(frame);frame=0;}animate();}
  function start(){
    score=combo=bestCombo=0;comboRemaining=0;dragging=pointerActive=false;celebrated=false;particles=[];
    scoreNode.textContent='00';comboNode.textContent='0×';squares=newField();
    started=true;overlay.hidden=true;panel.classList.remove('celebrated');
    status.textContent='Move through goodies. Avoid red X-eyed baddies—they end your run. Combos expire in 0.7 seconds.';
    draw();animate();
  }
  function die(){
    started=false;dragging=pointerActive=false;combo=comboRemaining=0;comboNode.textContent='0×';
    if(frame){cancelAnimationFrame(frame);frame=0;}
    overlay.querySelector('strong').textContent=`Game over. ${score} crushed. Best combo: ${bestCombo}×.`;
    overlay.querySelector('p').textContent='Avoid the red X-eyed baddies on your next run.';
    document.getElementById('play-start').textContent='Play again';overlay.hidden=false;
    status.textContent=`A baddie got you. You crushed ${score} squares. Best combo: ${bestCombo}×. Play again or explore the report below.`;
    draw();
  }
  function crush(x,y,from={x,y}){
    if(!started)return;
    // Sweep the entire drag segment: fast swipes can cross multiple targets between events.
    const hits=squares.filter(s=>intersects(s,x,y,from));
    if(!hits.length)return;
    if(hits.some(s=>s.foe)){die();return;}
    for(const s of hits){
      combo=comboRemaining>0?combo+1:1;comboRemaining=comboWindow;bestCombo=Math.max(bestCombo,combo);score++;
      if(!paused)for(let i=0;i<12;i++)particles.push({x:s.x,y:s.y,vx:random(-110,110),vy:random(-110,110),color:s.color,size:random(2,5),life:1});
      squares[squares.indexOf(s)]=spawn();
    }
    scoreNode.textContent=String(score).padStart(2,'0');comboNode.textContent=`${combo}×`;
    if(score>=6&&!celebrated){celebrated=true;panel.classList.add('celebrated');status.textContent='Nice. Now explore what I play, create, and scale.';if(!paused)for(let i=0;i<60;i++)particles.push({x:w/2,y:h/2,vx:random(-200,200),vy:random(-170,170),color:colors[i%4],size:random(2,6),life:1.5});}
    else if(!celebrated)status.textContent=`${6-score} more ${score===5?'square':'squares'} to the celebration.`;
    draw();
  }
  function point(e){const r=canvas.getBoundingClientRect();pointer={x:Math.max(0,Math.min(w,e.clientX-r.left)),y:Math.max(0,Math.min(h,e.clientY-r.top))};}
  canvas.addEventListener('pointerdown',e=>{if(!started)return;dragging=pointerActive=true;canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});point(e);crush(pointer.x,pointer.y);});
  canvas.addEventListener('pointerenter',e=>{point(e);pointerActive=started&&e.pointerType==='mouse';});
  canvas.addEventListener('pointerleave',()=>{if(!dragging)pointerActive=false;});
  canvas.addEventListener('pointermove',e=>{const from={...pointer},wasActive=pointerActive;point(e);pointerActive=started&&(e.pointerType==='mouse'||dragging);if(pointerActive)crush(pointer.x,pointer.y,wasActive?from:pointer);if(paused)draw();});
  canvas.addEventListener('pointerup',e=>{if(dragging){const from={...pointer};point(e);crush(pointer.x,pointer.y,from);}dragging=false;pointerActive=started&&e.pointerType==='mouse'&&e.clientX>=canvas.getBoundingClientRect().left&&e.clientX<=canvas.getBoundingClientRect().right&&e.clientY>=canvas.getBoundingClientRect().top&&e.clientY<=canvas.getBoundingClientRect().bottom;});canvas.addEventListener('lostpointercapture',()=>{dragging=pointerActive=false;});canvas.addEventListener('pointercancel',()=>{dragging=pointerActive=false;});
  canvas.addEventListener('keydown',e=>{
    const delta={ArrowLeft:[-22,0],ArrowRight:[22,0],ArrowUp:[0,-22],ArrowDown:[0,22]};
    if(delta[e.key]){e.preventDefault();if(!started)return;pointerActive=true;const from={...pointer};pointer.x=Math.max(10,Math.min(w-10,pointer.x+delta[e.key][0]));pointer.y=Math.max(10,Math.min(h-10,pointer.y+delta[e.key][1]));crush(pointer.x,pointer.y,from);draw();}
    if(e.code==='Space'||e.key==='Enter'){e.preventDefault();if(!started)start();else crush(pointer.x,pointer.y);}
  });
  document.getElementById('play-start').addEventListener('click',start);
  document.getElementById('play-reset').addEventListener('click',start);
  pauseButton.addEventListener('click',()=>{paused=!paused;syncPause();});
  reduce.addEventListener('change',()=>{paused=reduce.matches;syncPause();});
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(!visible)dragging=pointerActive=false;if(!visible&&frame){cancelAnimationFrame(frame);frame=0;}animate();}).observe(canvas);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)dragging=pointerActive=false;if(document.hidden&&frame){cancelAnimationFrame(frame);frame=0;}animate();});
  resize();syncPause();
})();
