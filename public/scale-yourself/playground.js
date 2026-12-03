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
  let w=480,h=300,score=0,combo=0,lastHit=0,started=false,paused=reduce.matches,visible=true,dragging=false;
  let frame=0,lastFrame=0,particles=[],squares=[],pointer={x:240,y:150},celebrated=false;
  const colors=['#c9b5ff','#8ee7cf','#f9e71c','#b19ae9'];
  const random=(a,b)=>a+Math.random()*(b-a);
  function spawn(){return{x:random(28,w-28),y:random(28,h-28),size:random(22,34),vx:random(-24,24),vy:random(-24,24),color:colors[Math.floor(Math.random()*colors.length)],angle:random(-.12,.12)};}
  function resize(){
    const box=canvas.getBoundingClientRect(),oldW=w,oldH=h;
    w=box.width;h=box.height;
    const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    pointer={x:w/2,y:h/2};squares.forEach(s=>{s.x=s.x/oldW*w;s.y=s.y/oldH*h;});
    if(!squares.length)squares=Array.from({length:10},spawn);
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
      ctx.fillStyle=s.color;ctx.fillRect(-7,-5,4,5);ctx.fillRect(3,-5,4,5);ctx.fillRect(-5,6,10,2);ctx.restore();
    }
    for(const p of particles){ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,p.size,p.size);}ctx.globalAlpha=1;
    if(started){
      ctx.strokeStyle='#ffffff90';ctx.lineWidth=1;ctx.beginPath();ctx.arc(pointer.x,pointer.y,20,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.moveTo(pointer.x-6,pointer.y);ctx.lineTo(pointer.x+6,pointer.y);ctx.moveTo(pointer.x,pointer.y-6);ctx.lineTo(pointer.x,pointer.y+6);ctx.stroke();
    }
  }
  function tick(time){
    frame=0;const dt=Math.min((time-lastFrame)/1000,.04)||.016;lastFrame=time;
    if(!paused&&visible&&!document.hidden){
      squares.forEach(s=>{s.x+=s.vx*dt;s.y+=s.vy*dt;if(s.x<s.size||s.x>w-s.size)s.vx*=-1;if(s.y<s.size||s.y>h-s.size)s.vy*=-1;s.x=Math.max(s.size,Math.min(w-s.size,s.x));s.y=Math.max(s.size,Math.min(h-s.size,s.y));});
      particles=particles.filter(p=>p.life>0);particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt*1.5;});
      if(combo&&performance.now()-lastHit>1800){combo=0;comboNode.textContent='0×';}
      draw();frame=requestAnimationFrame(tick);
    }
  }
  function animate(){if(!frame&&!paused&&visible&&!document.hidden){lastFrame=performance.now();frame=requestAnimationFrame(tick);}else draw();}
  function syncPause(){pauseButton.textContent=paused?'Resume motion':'Pause motion';pauseButton.setAttribute('aria-pressed',String(paused));if(paused&&frame){cancelAnimationFrame(frame);frame=0;}animate();}
  function start(){started=true;overlay.hidden=true;status.textContent='Crush the glowing squares. Every idea starts somewhere.';canvas.focus({preventScroll:true});draw();}
  function crush(x,y){
    if(!started)return;
    const index=squares.findIndex(s=>Math.abs(s.x-x)<s.size/2+12&&Math.abs(s.y-y)<s.size/2+12);
    if(index<0)return;
    const s=squares[index],now=performance.now();combo=now-lastHit<1800?combo+1:1;lastHit=now;score++;
    scoreNode.textContent=String(score).padStart(2,'0');comboNode.textContent=`${combo}×`;
    if(!paused)for(let i=0;i<12;i++)particles.push({x:s.x,y:s.y,vx:random(-110,110),vy:random(-110,110),color:s.color,size:random(2,5),life:1});
    squares[index]=spawn();
    if(score>=6&&!celebrated){celebrated=true;panel.classList.add('celebrated');status.textContent='Nice. Now explore what I play, create, and scale.';if(!paused)for(let i=0;i<60;i++)particles.push({x:w/2,y:h/2,vx:random(-200,200),vy:random(-170,170),color:colors[i%4],size:random(2,6),life:1.5});}
    else if(!celebrated)status.textContent=`${6-score} more ${score===5?'square':'squares'} to the celebration.`;
    draw();animate();
  }
  function point(e){const r=canvas.getBoundingClientRect();pointer={x:Math.max(0,Math.min(w,e.clientX-r.left)),y:Math.max(0,Math.min(h,e.clientY-r.top))};}
  canvas.addEventListener('pointerdown',e=>{if(!started)return;dragging=true;canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});point(e);crush(pointer.x,pointer.y);});
  canvas.addEventListener('pointermove',e=>{point(e);if(dragging)crush(pointer.x,pointer.y);if(paused)draw();});
  canvas.addEventListener('pointerup',()=>dragging=false);canvas.addEventListener('pointercancel',()=>dragging=false);
  canvas.addEventListener('keydown',e=>{
    const delta={ArrowLeft:[-22,0],ArrowRight:[22,0],ArrowUp:[0,-22],ArrowDown:[0,22]};
    if(delta[e.key]){e.preventDefault();if(!started)start();pointer.x=Math.max(10,Math.min(w-10,pointer.x+delta[e.key][0]));pointer.y=Math.max(10,Math.min(h-10,pointer.y+delta[e.key][1]));draw();}
    if(e.code==='Space'||e.key==='Enter'){e.preventDefault();if(!started)start();else crush(pointer.x,pointer.y);}
  });
  document.getElementById('play-start').addEventListener('click',start);
  document.getElementById('play-reset').addEventListener('click',()=>{score=combo=0;lastHit=0;started=celebrated=false;particles=[];scoreNode.textContent='00';comboNode.textContent='0×';squares=Array.from({length:10},spawn);overlay.hidden=false;panel.classList.remove('celebrated');status.textContent='Collect 6 squares for a little celebration.';draw();});
  pauseButton.addEventListener('click',()=>{paused=!paused;syncPause();});
  reduce.addEventListener('change',()=>{paused=reduce.matches;syncPause();});
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(!visible&&frame){cancelAnimationFrame(frame);frame=0;}animate();}).observe(canvas);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&frame){cancelAnimationFrame(frame);frame=0;}animate();});
  resize();syncPause();
})();
