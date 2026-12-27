(() => {
  const canvas = document.querySelector('#game');
  const ctx = canvas.getContext('2d');
  const W = 960, H = 540, FLOOR = 478;
  const hud = document.querySelector('#hud');
  const titleScreen = document.querySelector('#titleScreen');
  const messageScreen = document.querySelector('#messageScreen');
  const toast = document.querySelector('#toast');
  const held = new Set();
  const colors = { ember: '#ff9d72', bubble: '#72e4ee', gale: '#a8ed9c' };
  const powers = {
    ember: { name: 'CHISPA', icon: '✹', color: '#ff9d72', label: 'Chispa ardiente' },
    bubble: { name: 'BURBUJA', icon: '◉', color: '#72e4ee', label: 'Burbuja estelar' },
    gale: { name: 'RÁFAGA', icon: '✦', color: '#a8ed9c', label: 'Ráfaga veloz' }
  };
  const levelData = [
    { name: 'PRADERA DE LUCES', width: 2520, sky: ['#344a7a','#b58caa'], ground: '#405b6b', accent: '#8df1ca',
      gaps: [[535,640],[1110,1225],[1800,1915]],
      platforms: [[230,397,116],[416,342,110],[700,398,120],[870,338,104],[1020,405,70],[1320,388,128],[1490,320,112],[1660,390,105],[1980,400,120],[2160,345,120]],
      stars: [[276,357],[455,302],[746,357],[902,299],[1060,365],[1370,347],[1535,280],[1700,348],[2025,359],[2205,305]],
      pickups: [[760,355,'ember'],[1532,278,'bubble']], enemies: [[350,442,470],[790,442,985],[1350,442,1450],[2040,442,2140]] },
    { name: 'GRUTAS DE CRISTAL', width: 2740, sky: ['#243d67','#765c8c'], ground: '#364c67', accent: '#a6d9ff',
      gaps: [[450,555],[930,1055],[1520,1645],[2170,2290]],
      platforms: [[170,390,112],[340,320,108],[610,395,130],[780,330,115],[1090,390,115],[1260,320,110],[1370,260,100],[1700,385,130],[1880,320,108],[1985,260,100],[2350,390,120],[2510,320,110]],
      stars: [[208,350],[382,281],[653,355],[820,291],[1130,351],[1300,282],[1410,222],[1740,345],[1915,280],[2020,220],[2388,351],[2545,280]],
      pickups: [[825,288,'bubble'],[1415,218,'gale'],[1918,278,'ember']], enemies: [[250,442,310],[670,442,870],[1140,442,1480],[1760,442,2110],[2380,442,2650]] },
    { name: 'CIELO DE AURORA', width: 2950, sky: ['#252752','#76557f'], ground: '#3c526c', accent: '#ffd58b',
      gaps: [[370,490],[820,950],[1280,1415],[1810,1940],[2380,2510]],
      platforms: [[115,390,105],[270,320,100],[520,392,112],[670,322,105],[990,390,116],[1140,320,100],[1470,390,120],[1635,320,105],[2010,390,120],[2170,318,105],[2580,390,125],[2750,320,110]],
      stars: [[147,350],[301,280],[552,352],[700,282],[1025,350],[1170,280],[1508,350],[1665,280],[2050,350],[2200,278],[2620,350],[2780,280]],
      pickups: [[695,280,'gale'],[1508,348,'ember'],[2200,276,'bubble']], enemies: [[190,442,330],[550,442,775],[1020,442,1220],[1500,442,1750],[2050,442,2320],[2600,442,2840]] }
  ];
  let level = 0, mode = 'title', camera = 0, lastTime = 0, stars = 0, soundOn = false, audio;
  let projectiles = [], particles = [], defeats = [], toastTimer = 0, jumpQueued = false, attackQueued = false;
  const player = { x: 55, y: 420, vx: 0, vy: 0, w: 31, h: 38, facing: 1, grounded: false, hp: 3, invuln: 0, power: null, attackWait: 0, anim: 0 };
  let world;
  function buildWorld(index) {
    const data = levelData[index];
    const solids = [];
    let cursor = 0;
    for (const [a,b] of data.gaps) { if (a > cursor) solids.push({ x: cursor, y: FLOOR, w: a-cursor, h: H-FLOOR, floor: true }); cursor = b; }
    if (cursor < data.width) solids.push({ x: cursor, y: FLOOR, w: data.width-cursor, h: H-FLOOR, floor: true });
    const platforms = data.platforms.map(([x,y,w]) => ({ x,y,w,h:15 }));
    const critters = data.enemies.map(([x,y,min,max],i) => ({ x,y,w:29,h:26,min,max,vx: i%2 ? -42 : 42,alive:true,phase:i*.8,defeat:null }));
    return { data, solids, platforms, critters, stars: data.stars.map(([x,y]) => ({x,y,got:false,phase:x*.02})), pickups:data.pickups.map(([x,y,type])=>({x,y,type,got:false,phase:x*.01})), exit:data.width-78 };
  }
  function resetLevel(index, keepHealth=false) {
    level=index; world=buildWorld(index); player.x=55;player.y=420;player.vx=player.vy=0;player.grounded=false;player.invuln=1.5;projectiles=[];particles=[];defeats=[];camera=0;
    if (!keepHealth) player.hp=3;
    updateHud();
  }
  function updateHud() {
    document.querySelector('#levelIndex').textContent=`MUNDO 0${level+1}`;
    document.querySelector('#levelName').textContent=world.data.name;
    document.querySelector('#starCount').textContent=String(stars).padStart(2,'0');
    document.querySelector('#health').innerHTML=Array.from({length:3},(_,i)=>`<span class="heart ${i>=player.hp?'empty':''}">${i<player.hp?'♥':'♡'}</span>`).join('');
    const p=player.power && powers[player.power];
    document.querySelector('#powerName').textContent=p?p.name:'NINGUNO';
    document.querySelector('#powerIcon').textContent=p?p.icon:'✧';
    document.querySelector('#powerIcon').style.color=p?p.color:'#a998ff';
  }
  function setMode(next) {
    mode=next;
    hud.hidden=next!=='play';
    titleScreen.hidden=next!=='title';
    messageScreen.hidden=next!=='message';
    document.querySelector('.stage-wrap').classList.toggle('playing',next==='play');
  }
  function showToast(text) { toast.textContent=text;toast.classList.add('show');toastTimer=2.1; }
  function beep(freq=620,duration=.09,type='sine') {
    if (!soundOn) return;
    try { audio ||= new (window.AudioContext||window.webkitAudioContext)(); const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(.055,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+duration); } catch(_){}
  }
  function burst(x,y,color,count=12) {
    for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,s=35+Math.random()*135;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-30,life:.45+Math.random()*.45,max:.9,color,r:2+Math.random()*3});}
  }
  function rectHit(a,b) { return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y; }
  function groundedCollision(oldY) {
    player.grounded=false;
    for(const p of [...world.solids,...world.platforms]) {
      if(player.vy>=0 && player.x+player.w>p.x && player.x<p.x+p.w && oldY+player.h<=p.y+5 && player.y+player.h>=p.y) { player.y=p.y-player.h;player.vy=0;player.grounded=true; }
      else if(player.vy<0 && player.x+player.w>p.x && player.x<p.x+p.w && oldY>=p.y+p.h-2 && player.y<p.y+p.h) { player.y=p.y+p.h;player.vy=55; }
    }
  }
  function fire() {
    if (!player.power || player.attackWait>0) { if (!player.power) showToast('¡Encuentra un poder estelar!'); return; }
    const type=player.power, speed=type==='gale'?570:440;
    projectiles.push({x:player.x+(player.facing>0?player.w: -18),y:player.y+13,w:type==='bubble'?23:18,h:type==='bubble'?23:14,vx:player.facing*speed,life:1.6,type,phase:0});
    player.attackWait=type==='gale'?.23:.38;beep(type==='ember'?490:700,.08,'triangle');
  }
  function hurt() {
    if(player.invuln>0)return;
    player.hp--;player.invuln=1.65;player.vy=-300;player.vx=player.facing*-190;beep(145,.18,'sawtooth');burst(player.x+15,player.y+18,'#ff8398',8);updateHud();
    if(player.hp<=0){ player.hp=3;player.power=null;player.x=55;player.y=420;player.vx=player.vy=0;showToast('Vuelve a intentarlo: has recuperado tu energía.');updateHud(); }
  }
  function nextLevel() {
    if(level<2){
      document.querySelector('#messageEyebrow').textContent=`MUNDO 0${level+1} COMPLETADO`;
      document.querySelector('#messageTitle').textContent=['¡Pradera resplandeciente!','¡Cristales liberados!'][level];
      document.querySelector('#messageText').textContent=`Has reunido ${stars} estrellas y el camino vuelve a brillar. ¿Lista para seguir?`;
      document.querySelector('#messageBtn').innerHTML='SIGUIENTE MUNDO <span>→</span>';document.querySelector('#messageBtn').dataset.action='next';
    } else {
      document.querySelector('#messageEyebrow').textContent='AVENTURA COMPLETADA';
      document.querySelector('#messageTitle').textContent='¡El cielo brilla!';
      document.querySelector('#messageText').textContent=`Lúmina volvió a encender las estrellas. Reuniste ${stars} en tu viaje. ¡Qué aventura tan brillante!`;
      document.querySelector('#messageBtn').innerHTML='JUGAR DE NUEVO <span>↻</span>';document.querySelector('#messageBtn').dataset.action='restart';
    }
    setMode('message');beep(820,.24);
  }
  function advance() {
    if(document.querySelector('#messageBtn').dataset.action==='restart'){stars=0;player.power=null;resetLevel(0);setMode('title');return;}
    resetLevel(level+1,true);setMode('play');showToast('Mundo '+String(level+1).padStart(2,'0')+' · '+world.data.name);
  }
  function update(dt) {
    if(mode!=='play')return;
    const d=world.data; player.anim+=dt;player.attackWait=Math.max(0,player.attackWait-dt);player.invuln=Math.max(0,player.invuln-dt);
    if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)toast.classList.remove('show');}
    const left=held.has('left')||held.has('ArrowLeft')||held.has('a')||held.has('A');
    const right=held.has('right')||held.has('ArrowRight')||held.has('d')||held.has('D');
    const run=(right?1:0)-(left?1:0);
    if(run){player.vx+=run*1450*dt;player.facing=run;}else player.vx*=Math.pow(.0008,dt);
    const max=player.power==='gale'?285:225;player.vx=Math.max(-max,Math.min(max,player.vx));
    if(jumpQueued&&player.grounded){player.vy=-495;player.grounded=false;beep(370,.07);}
    jumpQueued=false;
    if(attackQueued){fire();attackQueued=false;}
    const oldY=player.y;player.x+=player.vx*dt;player.x=Math.max(0,Math.min(d.width-player.w,player.x));
    player.vy=Math.min(750,player.vy+1280*dt);player.y+=player.vy*dt;groundedCollision(oldY);
    if(player.y>H+45){player.hp--;if(player.hp<=0)player.hp=3;player.x=55;player.y=410;player.vx=player.vy=0;player.invuln=1.5;updateHud();showToast('¡Cuidado con el vacío!');}
    for(const e of world.critters){if(!e.alive)continue;e.phase+=dt;e.x+=e.vx*dt;if(e.x<e.min||e.x+e.w>e.max)e.vx*=-1;
      if(rectHit(player,e)){if(player.vy>100&&player.y+player.h-e.y<20){e.alive=false;player.vy=-310;burst(e.x+14,e.y+12,'#ffca89',10);beep(740,.1);}else hurt();}}
    for(const s of world.stars){if(!s.got&&Math.hypot(player.x+player.w/2-s.x,player.y+player.h/2-s.y)<27){s.got=true;stars++;updateHud();burst(s.x,s.y,'#ffdb82',9);beep(850,.09);}}
    for(const item of world.pickups){if(!item.got&&rectHit(player,{x:item.x-15,y:item.y-17,w:30,h:34})){item.got=true;player.power=item.type;updateHud();burst(item.x,item.y,colors[item.type],18);showToast('¡Poder nuevo: '+powers[item.type].label+'!');beep(920,.2);}}
    for(const shot of projectiles){shot.x+=shot.vx*dt;shot.phase+=dt;shot.life-=dt;
      for(const e of world.critters){if(e.alive&&rectHit(shot,e)){e.alive=false;shot.life=0;defeats.push({x:e.x+14,y:e.y+13,type:shot.type,time:0,duration:shot.type==='bubble'?.9:.7});burst(e.x+14,e.y+12,powers[shot.type].color,shot.type==='gale'?15:11);beep(560,.07);}}
      if(shot.x<camera-50||shot.x>camera+W+60)shot.life=0;
    }
    projectiles=projectiles.filter(p=>p.life>0);
    particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=300*dt;p.life-=dt;});particles=particles.filter(p=>p.life>0);
    defeats.forEach(effect=>effect.time+=dt);defeats=defeats.filter(effect=>effect.time<effect.duration);
    camera=Math.max(0,Math.min(d.width-W,player.x-W*.38));
    if(player.x>world.exit)nextLevel();
  }
  function roundedRect(c,x,y,w,h,r) {c.beginPath();c.roundRect(x,y,w,h,r);}
  function drawBackground() {
    const d=world?world.data:levelData[0];
    const theme=level;
    const sky=ctx.createLinearGradient(0,0,0,H);
    if(theme===0){sky.addColorStop(0,'#8ec9d8');sky.addColorStop(.55,'#c8bdd4');sky.addColorStop(1,'#f1bd9b');}
    else if(theme===1){sky.addColorStop(0,'#56679a');sky.addColorStop(.48,'#aa7891');sky.addColorStop(1,'#edaa86');}
    else{sky.addColorStop(0,'#151943');sky.addColorStop(.58,'#2d3165');sky.addColorStop(1,'#75608b');}
    ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);

    // Sol o luna con halo volumétrico.
    ctx.save();const celestialX=theme===2?760:810,celestialY=theme===0?105:theme===1?135:92;
    const halo=ctx.createRadialGradient(celestialX,celestialY,4,celestialX,celestialY,theme===2?52:82);
    halo.addColorStop(0,theme===2?'#f1eaffcc':'#fff4bdff');halo.addColorStop(.15,theme===2?'#cdd8ff55':'#ffdca855');halo.addColorStop(1,'#ffffff00');ctx.fillStyle=halo;ctx.beginPath();ctx.arc(celestialX,celestialY,84,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=theme===2?'#dde7ff':'#fff1ad';ctx.beginPath();ctx.arc(celestialX,celestialY,theme===2?22:27,0,Math.PI*2);ctx.fill();if(theme===2){ctx.fillStyle='#29305d';ctx.beginPath();ctx.arc(celestialX+10,celestialY-7,21,0,Math.PI*2);ctx.fill();}ctx.restore();

    // Nubes iluminadas, con sombra inferior y parallax suave.
    for(let i=0;i<8;i++){const x=((i*181-camera*.16)%(W+260)+W+260)%(W+260)-130,y=130+(i*53)%215;
      ctx.save();ctx.globalAlpha=theme===2?.18:.52;ctx.fillStyle=theme===1?'#ffe1ca':'#f3f2e8';ctx.beginPath();ctx.ellipse(x,y+10,48,10,-.04,0,Math.PI*2);ctx.fill();ctx.fillStyle=theme===2?'#aeb7de':'#fffaf1';ctx.beginPath();ctx.ellipse(x-18,y,19,13,0,0,Math.PI*2);ctx.ellipse(x+5,y-8,26,18,0,0,Math.PI*2);ctx.ellipse(x+34,y+1,20,12,0,0,Math.PI*2);ctx.fill();ctx.restore();}

    // Auroras o polvo atmosférico, según el mundo.
    ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=theme===2?.42:.16;
    for(let j=0;j<3;j++){ctx.beginPath();ctx.moveTo(-30,70+j*46);for(let x=-30;x<=W+30;x+=30)ctx.lineTo(x,78+j*52+Math.sin(x*.007+j*1.7)*24+Math.sin(x*.019+j)*8);ctx.lineTo(W+30,theme===2?210+j*25:10);ctx.lineTo(-30,10);ctx.closePath();ctx.fillStyle=['#91dfbd','#b4a0ff','#ffd79a'][j];ctx.fill();}ctx.restore();

    // Estrellas visibles en atardecer y noche.
    if(theme>=1)for(let i=0;i<theme===2?72:24;i++){const x=((i*137+31-camera*.09)%(W+30)+W+30)%(W+30)-15,y=(i*83+19)%280;ctx.globalAlpha=theme===2?.75:.38;ctx.fillStyle=i%8===0?'#ffe9b0':'#edf1ff';ctx.beginPath();ctx.arc(x,y,i%9===0?1.8:.9,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;

    // Montañas a dos profundidades.
    for(let layer=0;layer<3;layer++){const parallax=[.08,.15,.24][layer],base=390+layer*30,amp=38+layer*18;ctx.beginPath();ctx.moveTo(-100,H);
      for(let sx=-150;sx<W+180;sx+=118){const px=sx-((camera*parallax)%118);const peak=base-amp-(Math.sin((sx+layer*91)*.014)+1)*18;ctx.lineTo(px,base);ctx.lineTo(px+58,peak);ctx.lineTo(px+118,base);}
      ctx.lineTo(W+100,H);ctx.closePath();ctx.fillStyle=theme===0?(layer===0?'#718f8d':layer===1?'#5f7d82':'#4f6a75'):theme===1?(layer===0?'#5a657e':layer===1?'#494f70':'#393f62'):(layer===0?'#363d6d':layer===1?'#2d345f':'#232b53');ctx.fill();
      ctx.fillStyle='#ffffff16';ctx.beginPath();for(let sx=-150;sx<W+180;sx+=118){const px=sx-((camera*parallax)%118);ctx.moveTo(px+58,base-amp-(Math.sin((sx+layer*91)*.014)+1)*18);ctx.lineTo(px+58+23,base-8);ctx.lineTo(px+58,base-19);ctx.lineTo(px+58-16,base-8);ctx.closePath();}ctx.fill();}

    // Hojas, cristales o fragmentos de aurora como objetos cercanos.
    for(let i=0;i<12;i++){const x=((i*151-camera*.38)%(W+180)+W+180)%(W+180)-90,y=315+(i*47)%145;ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(player.anim*.35+i)*.12);ctx.globalAlpha=theme===2?.44:.22;ctx.fillStyle=d.accent;ctx.beginPath();if(theme===1){ctx.moveTo(0,-10);ctx.lineTo(7,1);ctx.lineTo(0,12);ctx.lineTo(-7,1);}else{ctx.ellipse(0,0,10,4,i*.8,0,Math.PI*2);}ctx.fill();ctx.restore();}
  }
  function drawPlatform(p,accent) {
    const x=p.x-camera;if(x+p.w< -10||x>W+10)return;
    ctx.save();ctx.shadowColor='#0a1233';ctx.shadowBlur=12;ctx.shadowOffsetY=7;
    ctx.fillStyle='#10183255';roundedRect(ctx,x+4,p.y+5,p.w,p.h,7);ctx.fill();ctx.restore();
    const g=ctx.createLinearGradient(0,p.y,0,p.y+p.h);g.addColorStop(0,level===1?'#91b8ce':level===2?'#7180a8':'#91a9a0');g.addColorStop(.24,level===1?'#567891':level===2?'#4f5e87':'#617f82');g.addColorStop(1,'#263552');ctx.fillStyle=g;roundedRect(ctx,x,p.y,p.w,p.h,7);ctx.fill();
    ctx.fillStyle=accent;ctx.globalAlpha=.88;roundedRect(ctx,x,p.y,p.w,5,4);ctx.fill();ctx.globalAlpha=1;
    ctx.fillStyle='#edfaff55';roundedRect(ctx,x+7,p.y+2,p.w-14,2,2);ctx.fill();
    ctx.strokeStyle='#c8d7ea25';ctx.lineWidth=1;for(let i=12;i<p.w-5;i+=24){ctx.beginPath();ctx.moveTo(x+i,p.y+8);ctx.lineTo(x+i+9,p.y+11);ctx.lineTo(x+i+5,p.y+14);ctx.stroke();}
  }
  function drawWorld() {
    const d=world.data;drawBackground();
    // Background firefly motes
    for(let i=0;i<18;i++){let x=((i*119-camera*.46)%(W+50)+W+50)%(W+50);let y=260+(i*67)%200+Math.sin(player.anim*1.4+i)*7;ctx.globalAlpha=.26+.25*Math.sin(player.anim*2+i);ctx.fillStyle=d.accent;ctx.beginPath();ctx.arc(x,y,1.4,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
    // ground segments: borde iluminado, pared estratificada y sombra al fondo.
    for(const p of world.solids){const x=p.x-camera;if(x+p.w<0||x>W)continue;
      ctx.save();ctx.shadowColor='#08102f99';ctx.shadowBlur=10;ctx.shadowOffsetY=-3;
      const g=ctx.createLinearGradient(0,FLOOR,0,H);g.addColorStop(0,level===0?'#789a8d':level===1?'#67849a':'#62719a');g.addColorStop(.13,d.ground);g.addColorStop(1,'#1b2947');ctx.fillStyle=g;ctx.fillRect(x,FLOOR,p.w,H-FLOOR);ctx.restore();
      ctx.fillStyle=d.accent;ctx.globalAlpha=.9;ctx.fillRect(x,FLOOR,p.w,5);ctx.fillStyle='#eefcff55';ctx.fillRect(x+5,FLOOR+2,p.w-10,2);ctx.globalAlpha=1;
      for(let tx=x+12;tx<x+p.w;tx+=34){const band=(Math.floor(tx/34)%3)*12;ctx.fillStyle='#ffffff12';ctx.fillRect(tx,FLOOR+19+band,14,3);ctx.fillStyle='#0d183755';ctx.beginPath();ctx.moveTo(tx+8,FLOOR+30+band);ctx.lineTo(tx+19,FLOOR+38+band);ctx.lineTo(tx+15,FLOOR+49+band);ctx.closePath();ctx.fill();}
      const rim=ctx.createLinearGradient(x,FLOOR,x+p.w,FLOOR);rim.addColorStop(0,'#ffffff00');rim.addColorStop(.5,'#ffffff22');rim.addColorStop(1,'#ffffff00');ctx.fillStyle=rim;ctx.fillRect(x,FLOOR,p.w,12);}
    world.platforms.forEach(p=>drawPlatform(p,d.accent));
    // Exit arch
    const gx=world.exit-camera;ctx.save();ctx.shadowColor=d.accent;ctx.shadowBlur=17;ctx.strokeStyle=d.accent;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(gx,FLOOR);ctx.lineTo(gx,410);ctx.quadraticCurveTo(gx+24,373,gx+48,410);ctx.lineTo(gx+48,FLOOR);ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle='#f9f2d2';ctx.font='18px sans-serif';ctx.fillText('✦',gx+15,420);ctx.restore();
    // pickups
    for(const it of world.pickups){if(it.got)continue;let x=it.x-camera,y=it.y+Math.sin(player.anim*2+it.phase)*5;drawPowerOrb(x,y,it.type);}
    for(const s of world.stars){if(s.got)continue;const x=s.x-camera,y=s.y+Math.sin(player.anim*3+s.phase)*4;drawStar(x,y,9,'#ffdb82');ctx.save();ctx.shadowColor='#ffd985';ctx.shadowBlur=13;drawStar(x,y,6,'#fff1bb');ctx.restore();}
    // foes
    for(const e of world.critters){if(!e.alive)continue;const x=e.x-camera,y=e.y+Math.sin(e.phase*5)*2;ctx.save();ctx.fillStyle='#14213c66';ctx.beginPath();ctx.ellipse(x+15,FLOOR-3,16,4,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#dd8aa9';ctx.beginPath();ctx.ellipse(x+14,y+15,14,12,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#f7b6bf';ctx.beginPath();ctx.ellipse(x+9,y+10,5,4,-.5,0,Math.PI*2);ctx.ellipse(x+19,y+10,5,4,.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#302944';ctx.beginPath();ctx.arc(x+10,y+15,1.8,0,Math.PI*2);ctx.arc(x+19,y+15,1.8,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#8f536e';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+10,y+23);ctx.lineTo(x+7,y+27);ctx.moveTo(x+20,y+23);ctx.lineTo(x+23,y+27);ctx.stroke();ctx.restore();}
    // Animaciones de impacto de cada poder.
    for(const effect of defeats)drawDefeatEffect(effect);
    // shots
    for(const b of projectiles){const x=b.x-camera,y=b.y+Math.sin(b.phase*12)*3;ctx.save();ctx.shadowColor=powers[b.type].color;ctx.shadowBlur=15;ctx.fillStyle=powers[b.type].color;if(b.type==='bubble'){ctx.beginPath();ctx.arc(x+b.w/2,y+b.h/2,b.w/2,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffffffa8';ctx.beginPath();ctx.arc(x+7,y+7,3,0,Math.PI*2);ctx.fill();}else if(b.type==='gale'){ctx.beginPath();ctx.moveTo(x,y+7);ctx.quadraticCurveTo(x+7,y-4,x+17,y+7);ctx.quadraticCurveTo(x+7,y+17,x,y+7);ctx.fill();}else{ctx.beginPath();ctx.moveTo(x,y+7);ctx.lineTo(x+8,y);ctx.lineTo(x+12,y+6);ctx.lineTo(x+18,y+4);ctx.lineTo(x+14,y+12);ctx.lineTo(x+6,y+13);ctx.closePath();ctx.fill();}ctx.restore();}
    // player
    drawPlayer();
    for(const p of particles){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x-camera,p.y,p.r,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
  }
  function drawDefeatEffect(effect){
    const progress=Math.min(1,effect.time/effect.duration),fade=1-progress,x=effect.x-camera,y=effect.y;
    ctx.save();ctx.globalAlpha=fade;ctx.translate(x,y);
    if(effect.type==='ember'){
      // El enemigo se consume en una columna de llamas y brasas.
      ctx.shadowColor='#ff845e';ctx.shadowBlur=14;
      for(let i=0;i<5;i++){const a=(i-2)*.38,sway=Math.sin(effect.time*24+i*2)*4,rise=progress*24;
        ctx.fillStyle=i%2?'#ff8b57':'#ffd477';ctx.beginPath();ctx.moveTo(a*9+sway,10-rise);ctx.quadraticCurveTo(a*13+7+sway,-2-rise,a*12+sway,-18-rise);ctx.quadraticCurveTo(a*5-7+sway,-9-rise,a*9+sway,10-rise);ctx.fill();}
      ctx.fillStyle='#fff0b0';ctx.beginPath();ctx.arc(0,6-progress*22,3*(1-progress*.5),0,Math.PI*2);ctx.fill();
    } else if(effect.type==='bubble'){
      // Una burbuja atrapa al enemigo, lo eleva y termina con un destello.
      const radius=7+Math.sin(progress*Math.PI)*12;
      ctx.shadowColor='#72e4ee';ctx.shadowBlur=15;ctx.fillStyle='#72e4ee55';ctx.strokeStyle='#c8faff';ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(0,-progress*27,radius,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-radius*.35,-progress*27-radius*.35,2.4,0,Math.PI*2);ctx.fill();
      for(let i=0;i<3;i++){const a=effect.time*5+i*Math.PI*2/3,bx=Math.cos(a)*(radius+5),by=-progress*27+Math.sin(a)*(radius+5);ctx.globalAlpha=fade*(1-progress*.5);ctx.beginPath();ctx.arc(bx,by,2,0,Math.PI*2);ctx.fill();}
      if(progress>.72){ctx.globalAlpha=fade*(progress-.72)*3.5;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,-progress*27,4+progress*5,0,Math.PI*2);ctx.fill();}
    } else {
      // Una ráfaga hace girar y eleva al enemigo dentro de un remolino de hojas.
      const spin=effect.time*17,scale=1-progress*.75;
      ctx.translate(0,-progress*25);ctx.rotate(spin);ctx.scale(scale,scale);
      ctx.fillStyle='#dd8aa9';ctx.beginPath();ctx.ellipse(0,0,12,10,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#302944';ctx.beginPath();ctx.arc(-4,-1,1.5,0,Math.PI*2);ctx.arc(4,-1,1.5,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#a8ed9c';ctx.lineWidth=3;ctx.shadowColor='#a8ed9c';ctx.shadowBlur=10;
      for(let i=0;i<3;i++){const a=spin+i*Math.PI*2/3,r=17+Math.sin(effect.time*22+i)*3;ctx.beginPath();ctx.ellipse(Math.cos(a)*r,Math.sin(a)*r*.58,8,3,a,0,Math.PI*2);ctx.stroke();}
    }
    ctx.restore();
  }
  function drawStar(x,y,r,color){ctx.save();ctx.fillStyle=color;ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rr=i%2?r*.45:r;ctx.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);}ctx.closePath();ctx.fill();ctx.restore();}
  function drawPowerOrb(x,y,type){const c=powers[type].color;ctx.save();ctx.shadowColor=c;ctx.shadowBlur=18;const g=ctx.createRadialGradient(x-5,y-7,1,x,y,18);g.addColorStop(0,'#ffffff');g.addColorStop(.24,c);g.addColorStop(1,c+'22');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,16,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#fff';ctx.font='bold 15px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(powers[type].icon,x,y+1);ctx.restore();}
  function drawPlayer(){
    const x=player.x-camera,y=player.y, blink=player.invuln>0&&Math.floor(player.invuln*13)%2===0;if(blink)return;
    const bob=player.grounded?Math.sin(player.anim*13)*1.5:0;ctx.save();ctx.translate(x+player.w/2,y+player.h/2+bob);ctx.scale(player.facing,1);
    const power=player.power, pc=power?powers[power].color:'#ffd989';
    if(power){ctx.globalAlpha=.35;ctx.fillStyle=pc;ctx.beginPath();ctx.arc(0,0,24+Math.sin(player.anim*5)*2,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}

    // Capa/capa de energía que cambia con cada poder.
    if(Math.abs(player.vx)>50){ctx.fillStyle=pc;ctx.globalAlpha=.7;ctx.beginPath();ctx.moveTo(-9,2);ctx.quadraticCurveTo(-25,6+Math.sin(player.anim*18)*4,-28,15);ctx.quadraticCurveTo(-16,11,-8,12);ctx.fill();ctx.globalAlpha=1;}

    // Disfraz: CHISPA = llama; BURBUJA = casco de burbujas; RÁFAGA = casco de hojas.
    if(power==='ember'){
      ctx.fillStyle='#ffb36f';ctx.beginPath();ctx.moveTo(-11,-12);ctx.quadraticCurveTo(-18,-23,-7,-22);ctx.quadraticCurveTo(-4,-34,2,-25);ctx.quadraticCurveTo(10,-34,10,-18);ctx.quadraticCurveTo(15,-14,10,-9);ctx.closePath();ctx.fill();
      ctx.fillStyle='#fff0a8';ctx.beginPath();ctx.moveTo(-5,-14);ctx.quadraticCurveTo(-8,-21,-2,-25);ctx.quadraticCurveTo(1,-19,5,-14);ctx.closePath();ctx.fill();
    } else if(power==='bubble'){
      ctx.strokeStyle='#c8faff';ctx.lineWidth=2;ctx.fillStyle='#72e4ee55';ctx.beginPath();ctx.arc(0,-10,17,Math.PI*.98,Math.PI*2.02);ctx.quadraticCurveTo(17,-1,13,8);ctx.quadraticCurveTo(0,1,-13,8);ctx.quadraticCurveTo(-17,-1,-17,-10);ctx.fill();ctx.stroke();
      ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-7,-20,2.5,0,Math.PI*2);ctx.arc(8,-17,1.8,0,Math.PI*2);ctx.fill();
    } else if(power==='gale'){
      ctx.fillStyle='#a8ed9c';ctx.beginPath();ctx.moveTo(-14,-10);ctx.quadraticCurveTo(-20,-28,-7,-25);ctx.quadraticCurveTo(-2,-32,5,-24);ctx.quadraticCurveTo(16,-27,15,-10);ctx.quadraticCurveTo(7,-16,0,-12);ctx.quadraticCurveTo(-8,-16,-14,-10);ctx.fill();
      ctx.strokeStyle='#5dba82';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-8,-20);ctx.quadraticCurveTo(-2,-16,3,-21);ctx.moveTo(4,-21);ctx.quadraticCurveTo(8,-17,12,-18);ctx.stroke();
    }

    // cuerpo con forma de fruta según el poder.
    const body=ctx.createLinearGradient(-12,-15,12,16);
    if(power==='ember'){body.addColorStop(0,'#ffb06f');body.addColorStop(.55,'#ff795f');body.addColorStop(1,'#bc3f61');}
    else if(power==='bubble'){body.addColorStop(0,'#bafaff');body.addColorStop(.55,'#72e4ee');body.addColorStop(1,'#477fa8');}
    else if(power==='gale'){body.addColorStop(0,'#d8ffc1');body.addColorStop(.55,'#a8ed9c');body.addColorStop(1,'#55ad78');}
    else {body.addColorStop(0,'#fff7fa');body.addColorStop(.6,'#f1d5ed');body.addColorStop(1,'#d59be3');}

    ctx.fillStyle=body;
    ctx.beginPath();
    if(power==='ember'){
      // Pera/chile ardiente: estrecho arriba y ancho abajo.
      ctx.moveTo(-7,-14);ctx.quadraticCurveTo(7,-17,9,-7);ctx.quadraticCurveTo(19,8,8,17);ctx.quadraticCurveTo(-10,20,-14,8);ctx.quadraticCurveTo(-13,-5,-7,-14);ctx.fill();
    } else if(power==='bubble'){
      // Uva burbujeante: cuerpo redondo con granulado.
      ctx.ellipse(0,3,15,15,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#d9fbff';ctx.beginPath();ctx.arc(-7,-4,3,0,Math.PI*2);ctx.arc(7,1,2.3,0,Math.PI*2);ctx.fill();
    } else if(power==='gale'){
      // Hoja alargada y aerodinámica.
      ctx.moveTo(-13,10);ctx.quadraticCurveTo(-17,-8,0,-17);ctx.quadraticCurveTo(17,-8,14,8);ctx.quadraticCurveTo(7,20,-13,10);ctx.fill();
      ctx.strokeStyle='#efffcf';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-9,8);ctx.quadraticCurveTo(2,2,10,-10);ctx.stroke();
    } else {
      ctx.ellipse(0,1,14,17,0,0,Math.PI*2);ctx.fill();
    }

    // Hoja/tallo característico encima de la fruta.
    ctx.fillStyle=pc;ctx.beginPath();ctx.moveTo(-7,-13);ctx.lineTo(-11,-23);ctx.lineTo(-1,-18);ctx.lineTo(5,-25);ctx.lineTo(5,-15);ctx.lineTo(12,-12);ctx.closePath();ctx.fill();

    // cara
    ctx.fillStyle='#332c57';ctx.beginPath();ctx.ellipse(4,-1,2.1,4,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(4.7,-2.3,.7,0,Math.PI*2);ctx.fill();ctx.fillStyle='#e987a8';ctx.beginPath();ctx.ellipse(9,5,3,1.8,0,0,Math.PI*2);ctx.fill();
    // pies
    ctx.fillStyle=power==='ember'?'#863d63':power==='bubble'?'#477fa8':power==='gale'?'#3d815c':'#a767c0';ctx.beginPath();ctx.ellipse(-6,16,7,4,0,0,Math.PI*2);ctx.ellipse(8,16,7,4,0,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  function frame(t){const dt=Math.min(.033,(t-lastTime)/1000||0);lastTime=t;update(dt);if(world)drawWorld();else{world=buildWorld(0);drawWorld();world=null;}requestAnimationFrame(frame);}
  document.querySelector('#startBtn').addEventListener('click',()=>{stars=0;player.power=null;resetLevel(0);setMode('play');showToast('¡Vamos! Reúne estrellas y poderes.');});
  document.querySelector('#messageBtn').addEventListener('click',advance);
  document.querySelector('#soundBtn').addEventListener('click',e=>{soundOn=!soundOn;e.currentTarget.textContent=soundOn?'♫':'♪';e.currentTarget.style.color=soundOn?'#9cf0d3':'';if(soundOn)beep(620,.08);});
  window.addEventListener('keydown',e=>{const keys=['ArrowLeft','ArrowRight','ArrowUp',' ','Space','x','X','a','A','d','D','w','W'];if(keys.includes(e.key))e.preventDefault();
    if((e.key===' '||e.key==='ArrowUp'||e.key==='w'||e.key==='W')&&!held.has(e.key))jumpQueued=true;
    if((e.key==='x'||e.key==='X')&&!held.has(e.key))attackQueued=true;
    held.add(e.key);
  });
  window.addEventListener('keyup',e=>held.delete(e.key));
  window.addEventListener('blur',()=>held.clear());
  document.querySelectorAll('[data-control]').forEach(btn=>{
    const control=btn.dataset.control;
    const down=e=>{e.preventDefault();btn.setPointerCapture?.(e.pointerId);if(control==='jump')jumpQueued=true;else if(control==='attack')attackQueued=true;else held.add(control);};
    const up=e=>{e.preventDefault();held.delete(control);};
    btn.addEventListener('pointerdown',down);btn.addEventListener('pointerup',up);btn.addEventListener('pointercancel',up);btn.addEventListener('lostpointercapture',up);
  });
  requestAnimationFrame(frame);
})();
