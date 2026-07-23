'use strict';

/* ===== CORE CONSTANTS ===== */
const WORLD_W = 320, WORLD_H = 180, WALL = 8;

/* ===== CANVAS / RENDER SETUP ===== */
const pixelCanvas = document.getElementById('pixelCanvas');
const fxCanvas = document.getElementById('fxCanvas');
const pctx = pixelCanvas.getContext('2d');
const fctx = fxCanvas.getContext('2d');
let fxScale = 1;

function resize(){
  const w = window.innerWidth, h = window.innerHeight;
  const scale = Math.max(1, Math.floor(Math.min(w/WORLD_W, h/WORLD_H)));
  const dispW = WORLD_W*scale, dispH = WORLD_H*scale;
  const left = Math.floor((w-dispW)/2), top = Math.floor((h-dispH)/2);

  pixelCanvas.width = WORLD_W; pixelCanvas.height = WORLD_H;
  pixelCanvas.style.width = dispW+'px'; pixelCanvas.style.height = dispH+'px';
  pixelCanvas.style.left = left+'px'; pixelCanvas.style.top = top+'px';
  pctx.imageSmoothingEnabled = false;

  const dpr = Math.min(window.devicePixelRatio||1, 2);
  fxCanvas.width = dispW*dpr; fxCanvas.height = dispH*dpr;
  fxCanvas.style.width = dispW+'px'; fxCanvas.style.height = dispH+'px';
  fxCanvas.style.left = left+'px'; fxCanvas.style.top = top+'px';
  fxScale = fxCanvas.width / WORLD_W;
}
window.addEventListener('resize', resize);
resize();

/* ===== UTIL ===== */
const rand = (a,b)=>a+Math.random()*(b-a);
const dist = (x1,y1,x2,y2)=>Math.hypot(x2-x1,y2-y1);
const clamp = (v,mn,mx)=>Math.max(mn,Math.min(mx,v));
function hexToRgba(hex,a){
  const r=parseInt(hex.slice(1,3),16), g=parseInt(hex.slice(3,5),16), b=parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${a})`;
}
function drawGlow(x,y,radius,color,intensity){
  fctx.save();
  fctx.globalCompositeOperation = 'lighter';
  const grad = fctx.createRadialGradient(x,y,0,x,y,radius);
  grad.addColorStop(0, hexToRgba(color,intensity));
  grad.addColorStop(1, hexToRgba(color,0));
  fctx.fillStyle = grad;
  fctx.beginPath(); fctx.arc(x,y,radius,0,Math.PI*2); fctx.fill();
  fctx.restore();
}

/* ===== SAVE SYSTEM ===== */
const SaveManager = {
  key: CONFIG.save.key,
  load(){
    const defaults = {
      currency:0, bestWave:0,
      unlockedSkins:['default'], unlockedWeapons:['dagger'],
      equippedSkin:'default', equippedWeapon:'dagger'
    };
    try {
      const raw = localStorage.getItem(this.key);
      return raw ? Object.assign(defaults, JSON.parse(raw)) : defaults;
    } catch(e){ return defaults; }
  },
  save(s){ localStorage.setItem(this.key, JSON.stringify(s)); }
};
let save = SaveManager.load();

/* ===== RUNTIME STATE ===== */
const state = {
  mode:'menu', wave:1,
  waveEnemiesToSpawn:0, waveEnemiesRemaining:0, spawnTimer:0,
  entities:{ enemies:[], projectiles:[], particles:[] },
  shake:0, godmode:false, keys:{}, lastTime:0
};
let player = null;

window.addEventListener('keydown', e=>state.keys[e.key.toLowerCase()]=true);
window.addEventListener('keyup', e=>state.keys[e.key.toLowerCase()]=false);

/* ===== ENTITIES ===== */
class Player {
  constructor(){
    this.x=WORLD_W/2; this.y=WORLD_H/2; this.radius=5;
    this.maxhp=CONFIG.player.baseHP; this.hp=this.maxhp; this.fireTimer=0;
    this.applyLoadout();
  }
  applyLoadout(){
    this.color = (CONFIG.skins.find(s=>s.id===save.equippedSkin)||CONFIG.skins[0]).color;
    this.weapon = CONFIG.weapons.find(w=>w.id===save.equippedWeapon)||CONFIG.weapons[0];
  }
  update(dt){
    let dx=0,dy=0;
    if(state.keys['w']||state.keys['arrowup']) dy-=1;
    if(state.keys['s']||state.keys['arrowdown']) dy+=1;
    if(state.keys['a']||state.keys['arrowleft']) dx-=1;
    if(state.keys['d']||state.keys['arrowright']) dx+=1;
    const len = Math.hypot(dx,dy)||1;
    this.x += (dx/len)*CONFIG.player.baseSpeed*dt;
    this.y += (dy/len)*CONFIG.player.baseSpeed*dt;
    this.x = clamp(this.x, WALL+this.radius, WORLD_W-WALL-this.radius);
    this.y = clamp(this.y, WALL+this.radius, WORLD_H-WALL-this.radius);

    this.fireTimer -= dt;
    if(this.fireTimer<=0){ this.fire(); this.fireTimer=this.weapon.fireRate; }
  }
  fire(){
    let nearest=null, nd=Infinity;
    for(const e of state.entities.enemies){
      const d=dist(this.x,this.y,e.x,e.y);
      if(d<nd){ nd=d; nearest=e; }
    }
    if(!nearest) return;
    const ang = Math.atan2(nearest.y-this.y, nearest.x-this.x);
    state.entities.projectiles.push(new Projectile(
      this.x,this.y, Math.cos(ang)*220, Math.sin(ang)*220, this.weapon.damage, this.color
    ));
  }
  takeDamage(dmg){
    if(state.godmode) return;
    this.hp -= dmg;
    state.shake = Math.max(state.shake, 6);
    if(this.hp<=0){ this.hp=0; gameOver(); }
  }
  draw(){
    pctx.fillStyle='rgba(0,0,0,.35)';
    pctx.beginPath(); pctx.ellipse(this.x,this.y+this.radius,4,2,0,0,Math.PI*2); pctx.fill();
    pctx.fillStyle=this.color;
    pctx.fillRect(Math.round(this.x-4), Math.round(this.y-6), 8, 10);
    pctx.fillStyle='#fff';
    pctx.fillRect(Math.round(this.x-4), Math.round(this.y-8), 8, 4);
    drawGlow(this.x,this.y,14,this.color,0.35);
  }
}

class Enemy {
  constructor(type,x,y,waveMult){
    Object.assign(this,type);
    this.x=x; this.y=y; this.radius=4;
    this.maxhp = type.hp*waveMult; this.hp=this.maxhp;
  }
  update(dt){
    const ang = Math.atan2(player.y-this.y, player.x-this.x);
    this.x += Math.cos(ang)*this.speed*dt;
    this.y += Math.sin(ang)*this.speed*dt;
    if(dist(this.x,this.y,player.x,player.y) < this.radius+player.radius+2){
      player.takeDamage(this.damage*dt*4);
    }
  }
  draw(){
    pctx.fillStyle='rgba(0,0,0,.3)';
    pctx.beginPath(); pctx.ellipse(this.x,this.y+4,5,2,0,0,Math.PI*2); pctx.fill();
    pctx.fillStyle=this.color;
    pctx.fillRect(Math.round(this.x-4), Math.round(this.y-4), 8, 8);
    if(this.hp<this.maxhp){
      pctx.fillStyle='#000'; pctx.fillRect(this.x-5,this.y-9,10,2);
      pctx.fillStyle='#ff4d4d'; pctx.fillRect(this.x-5,this.y-9,10*(this.hp/this.maxhp),2);
    }
  }
}

class Projectile {
  constructor(x,y,vx,vy,damage,color){
    this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.damage=damage;this.color=color;this.radius=2;this.life=2;
  }
  update(dt){
    this.x+=this.vx*dt; this.y+=this.vy*dt; this.life-=dt;
    for(const e of state.entities.enemies){
      if(!e.dead && dist(this.x,this.y,e.x,e.y) < e.radius+this.radius){
        e.hp -= this.damage; this.dead = true;
        spawnHitParticles(this.x,this.y,e.color);
        if(e.hp<=0){ e.dead=true; onEnemyKilled(e); }
        break;
      }
    }
    if(this.life<=0 || this.x<0||this.x>WORLD_W||this.y<0||this.y>WORLD_H) this.dead=true;
  }
  draw(){
    pctx.fillStyle=this.color;
    pctx.fillRect(Math.round(this.x-1),Math.round(this.y-1),2,2);
    drawGlow(this.x,this.y,5,this.color,0.5);
  }
}

class Particle {
  constructor(x,y,vx,vy,color,life,size,text){
    this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.color=color;
    this.life=life;this.maxlife=life;this.size=size;this.text=text;
  }
  update(dt){
    this.x+=this.vx*dt; this.y+=this.vy*dt;
    this.vy += (this.text?-20:40)*dt;
    this.life-=dt; if(this.life<=0) this.dead=true;
  }
  draw(){
    const a = clamp(this.life/this.maxlife,0,1);
    if(this.text){
      fctx.save(); fctx.globalAlpha=a; fctx.fillStyle=this.color;
      fctx.font='bold 8px monospace'; fctx.fillText(this.text,this.x,this.y);
      fctx.restore();
    } else {
      pctx.globalAlpha=a; pctx.fillStyle=this.color;
      pctx.fillRect(Math.round(this.x),Math.round(this.y),this.size,this.size);
      pctx.globalAlpha=1;
      drawGlow(this.x,this.y,4,this.color,a*0.4);
    }
  }
}

/* ===== REWARDS / JUICE ===== */
function spawnHitParticles(x,y,color){
  for(let i=0;i<6;i++){
    const ang=rand(0,Math.PI*2), spd=rand(20,60);
    state.entities.particles.push(new Particle(x,y,Math.cos(ang)*spd,Math.sin(ang)*spd,color,0.4,2));
  }
}
function spawnDeathBurst(x,y,color){
  for(let i=0;i<14;i++){
    const ang=rand(0,Math.PI*2), spd=rand(30,90);
    state.entities.particles.push(new Particle(x,y,Math.cos(ang)*spd,Math.sin(ang)*spd,color,0.6,2));
  }
}
function spawnFloatingText(x,y,text,color){
  state.entities.particles.push(new Particle(x,y,rand(-5,5),-20,color,1.0,0,text));
}
function onEnemyKilled(e){
  save.currency += e.reward;
  spawnDeathBurst(e.x,e.y,e.color);
  spawnFloatingText(e.x,e.y-6,'+'+e.reward,'#FFD700');
  state.waveEnemiesRemaining--;
  updateHUD();
}

/* ===== WAVE MANAGER ===== */
function startWave(n){
  state.wave=n;
  const count = 5+n*2;
  state.waveEnemiesToSpawn=count; state.waveEnemiesRemaining=count; state.spawnTimer=0;
  updateHUD();
}
function updateWave(dt){
  if(state.waveEnemiesToSpawn>0){
    state.spawnTimer -= dt;
    if(state.spawnTimer<=0){
      spawnRandomEnemy(); state.waveEnemiesToSpawn--;
      state.spawnTimer = Math.max(0.2, 1.0-state.wave*0.03);
    }
  } else if(state.waveEnemiesRemaining<=0){
    save.currency += 20+state.wave*10;
    save.bestWave = Math.max(save.bestWave, state.wave);
    SaveManager.save(save);
    startWave(state.wave+1);
  }
}
function spawnRandomEnemy(){
  const type = CONFIG.enemies[Math.floor(rand(0,CONFIG.enemies.length))];
  const side = Math.floor(rand(0,4));
  let x,y;
  if(side===0){ x=rand(0,WORLD_W); y=WALL+2; }
  else if(side===1){ x=rand(0,WORLD_W); y=WORLD_H-WALL-2; }
  else if(side===2){ x=WALL+2; y=rand(0,WORLD_H); }
  else { x=WORLD_W-WALL-2; y=rand(0,WORLD_H); }
  const waveMult = 1+(state.wave-1)*0.15;
  state.entities.enemies.push(new Enemy(type,x,y,waveMult));
}

/* ===== BACKGROUND ===== */
function drawBackground(){
  pctx.fillStyle='#141821'; pctx.fillRect(0,0,WORLD_W,WORLD_H);
  const tile=10;
  for(let y=WALL;y<WORLD_H-WALL;y+=tile){
    for(let x=WALL;x<WORLD_W-WALL;x+=tile){
      pctx.fillStyle = ((x/tile+y/tile)%2===0) ? '#1b2028' : '#181c24';
      pctx.fillRect(x,y,tile,tile);
    }
  }
  pctx.fillStyle='#2b3040';
  pctx.fillRect(0,0,WORLD_W,WALL);
  pctx.fillRect(0,WORLD_H-WALL,WORLD_W,WALL);
  pctx.fillRect(0,0,WALL,WORLD_H);
  pctx.fillRect(WORLD_W-WALL,0,WALL,WORLD_H);
}
function drawVignette(){
  fctx.save(); fctx.globalCompositeOperation='multiply';
  const grad = fctx.createRadialGradient(WORLD_W/2,WORLD_H/2,WORLD_H/3, WORLD_W/2,WORLD_H/2,WORLD_W*0.75);
  grad.addColorStop(0,'rgba(255,255,255,1)');
  grad.addColorStop(1,'rgba(60,60,80,0.7)');
  fctx.fillStyle=grad; fctx.fillRect(0,0,WORLD_W,WORLD_H);
  fctx.restore();
}

/* ===== LOOP ===== */
function update(dt){
  if(state.mode!=='playing') return;
  player.update(dt);
  updateWave(dt);
  for(const e of state.entities.enemies) e.update(dt);
  for(const p of state.entities.projectiles) p.update(dt);
  for(const pt of state.entities.particles) pt.update(dt);
  state.entities.enemies = state.entities.enemies.filter(e=>!e.dead);
  state.entities.projectiles = state.entities.projectiles.filter(p=>!p.dead);
  state.entities.particles = state.entities.particles.filter(p=>!p.dead);
  if(state.shake>0) state.shake = Math.max(0, state.shake-dt*20);
}
function render(){
  pctx.save();
  if(state.shake>0) pctx.translate(rand(-state.shake,state.shake), rand(-state.shake,state.shake));
  drawBackground();
  if(player) player.draw();
  for(const e of state.entities.enemies) e.draw();
  for(const p of state.entities.projectiles) p.draw();
  pctx.restore();

  fctx.setTransform(1,0,0,1,0,0);
  fctx.clearRect(0,0,fxCanvas.width,fxCanvas.height);
  fctx.setTransform(fxScale,0,0,fxScale,0,0);
  for(const pt of state.entities.particles) pt.draw();
  drawVignette();
}
function loop(ts){
  if(!state.lastTime) state.lastTime=ts;
  let dt = Math.min((ts-state.lastTime)/1000, 0.05);
  state.lastTime = ts;
  update(dt); render();
  if(state.mode==='playing') updateHUD();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/* ===== HUD / UI ===== */
function updateHUD(){
  document.getElementById('hpFill').style.width = player ? (100*player.hp/player.maxhp)+'%' : '100%';
  document.getElementById('currencyValue').textContent = save.currency;
  document.getElementById('waveValue').textContent = state.wave;
}
function showOverlay(id){
  document.querySelectorAll('.overlay').forEach(o=>o.classList.add('hidden'));
  document.getElementById(id).classList.remove('hidden');
}
function hideOverlays(){ document.querySelectorAll('.overlay').forEach(o=>o.classList.add('hidden')); }

function startGame(){
  hideOverlays(); state.mode='playing';
  state.entities = { enemies:[], projectiles:[], particles:[] };
  player = new Player(); startWave(1);
}
function gameOver(){
  state.mode='gameover'; SaveManager.save(save);
  document.getElementById('finalStats').textContent =
    `Wave Reached: ${state.wave}  |  Shards Earned: ${save.currency}`;
  showOverlay('gameOverMenu');
}

document.getElementById('btnPlay').onclick = startGame;
document.getElementById('btnRetry').onclick = startGame;
document.getElementById('btnMenu').onclick = ()=>{ state.mode='menu'; showOverlay('mainMenu'); };
document.getElementById('btnCustomize').onclick = ()=>{ state.mode='customize'; renderCustomize(); showOverlay('customizeMenu'); };
document.getElementById('btnBack').onclick = ()=>{ state.mode='menu'; showOverlay('mainMenu'); };

document.querySelectorAll('.tabBtn').forEach(btn=>{
  btn.onclick = ()=>{
    document.querySelectorAll('.tabBtn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    const tab = btn.dataset.tab;
    document.getElementById('skinsGrid').classList.toggle('hidden', tab!=='skins');
    document.getElementById('weaponsGrid').classList.toggle('hidden', tab!=='weapons');
  };
});

function renderCustomize(){
  const skinsGrid = document.getElementById('skinsGrid');
  const weaponsGrid = document.getElementById('weaponsGrid');
  skinsGrid.innerHTML=''; weaponsGrid.innerHTML='';

  CONFIG.skins.forEach(skin=>{
    const unlocked = save.unlockedSkins.includes(skin.id);
    const equipped = save.equippedSkin===skin.id;
    const card = document.createElement('div');
    card.className = 'card'+(equipped?' equipped':'')+(!unlocked?' locked':'');
    card.innerHTML = `<div class="swatch" style="background:${skin.color}"></div>
      <div class="cardName">${skin.name}</div>
      <div class="cardSub">${unlocked?(equipped?'EQUIPPED':'OWNED'):'◆ '+skin.cost}</div>`;
    card.onclick = ()=>{
      if(!unlocked){
        if(save.currency>=skin.cost){
          save.currency-=skin.cost; save.unlockedSkins.push(skin.id);
          SaveManager.save(save); renderCustomize(); updateHUD();
        }
      } else {
        save.equippedSkin=skin.id; SaveManager.save(save);
        if(player) player.applyLoadout(); renderCustomize();
      }
    };
    skinsGrid.appendChild(card);
  });

  CONFIG.weapons.forEach(weapon=>{
    const unlocked = save.unlockedWeapons.includes(weapon.id);
    const equipped = save.equippedWeapon===weapon.id;
    const card = document.createElement('div');
    card.className = 'card'+(equipped?' equipped':'')+(!unlocked?' locked':'');
    card.innerHTML = `<div class="cardName">${weapon.name}</div>
      <div class="cardSub">DMG ${weapon.damage} · SPD ${(1/weapon.fireRate).toFixed(1)}/s</div>
      <div class="cardSub">${unlocked?(equipped?'EQUIPPED':'OWNED'):'◆ '+weapon.cost}</div>`;
    card.onclick = ()=>{
      if(!unlocked){
        if(save.currency>=weapon.cost){
          save.currency-=weapon.cost; save.unlockedWeapons.push(weapon.id);
          SaveManager.save(save); renderCustomize(); updateHUD();
        }
      } else {
        save.equippedWeapon=weapon.id; SaveManager.save(save);
        if(player) player.applyLoadout(); renderCustomize();
      }
    };
    weaponsGrid.appendChild(card);
  });
}

updateHUD();

/* ===== EXPOSED FOR ADMIN.JS ===== */
window.Game = {
  addCurrency(n){ save.currency+=n; SaveManager.save(save); updateHUD(); },
  unlockAll(){
    save.unlockedSkins = CONFIG.skins.map(s=>s.id);
    save.unlockedWeapons = CONFIG.weapons.map(w=>w.id);
    SaveManager.save(save);
    if(!document.getElementById('customizeMenu').classList.contains('hidden')) renderCustomize();
  },
  toggleGodmode(){ state.godmode=!state.godmode; return state.godmode; },
  forceNextWave(){
    if(state.mode==='playing'){
      state.entities.enemies.forEach(e=>e.dead=true);
      state.waveEnemiesRemaining=0; state.waveEnemiesToSpawn=0;
    }
  },
  resetSave(){ localStorage.removeItem(CONFIG.save.key); save=SaveManager.load(); updateHUD(); },
  getDebugInfo(){
    return {
      mode: state.mode, wave: state.wave,
      enemies: state.entities.enemies.length,
      projectiles: state.entities.projectiles.length,
      particles: state.entities.particles.length,
      godmode: state.godmode, currency: save.currency
    };
  }
};
