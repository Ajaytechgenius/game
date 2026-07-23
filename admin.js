'use strict';

const adminPanel = document.getElementById('adminPanel');
let adminVisible = false;

window.addEventListener('keydown', (e)=>{
  if(e.key === '`' || e.key === '~'){
    adminVisible = !adminVisible;
    adminPanel.classList.toggle('hidden', !adminVisible);
  }
});

document.querySelectorAll('[data-admin]').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    switch(btn.dataset.admin){
      case 'addCurrency': window.Game.addCurrency(500); break;
      case 'unlockAll': window.Game.unlockAll(); break;
      case 'godmode': {
        const on = window.Game.toggleGodmode();
        btn.textContent = on ? 'Godmode: ON' : 'Toggle Godmode';
        break;
      }
      case 'nextWave': window.Game.forceNextWave(); break;
      case 'resetSave':
        if(confirm('Reset all save data?')) window.Game.resetSave();
        break;
    }
  });
});

setInterval(()=>{
  if(!adminVisible || !window.Game) return;
  const info = window.Game.getDebugInfo();
  document.getElementById('debugStats').innerHTML =
    Object.entries(info).map(([k,v])=>`${k}: ${v}`).join('<br>');
}, 300);
