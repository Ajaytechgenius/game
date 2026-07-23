'use strict';

const CONFIG = {
  player: { baseHP: 100, baseSpeed: 60 },

  enemies: [
    { type:'slime',  hp:20, speed:22, damage:5,  color:'#7CFC9C', reward:5  },
    { type:'bat',    hp:12, speed:40, damage:3,  color:'#B48CFF', reward:4  },
    { type:'brute',  hp:60, speed:14, damage:15, color:'#FF6B6B', reward:15 }
  ],

  weapons: [
    { id:'dagger',     name:'Rusty Dagger', damage:10, fireRate:0.45, cost:0   },
    { id:'blaster',    name:'Pixel Blaster',damage:8,  fireRate:0.18, cost:150 },
    { id:'greatsword', name:'Vault Cleaver',damage:32, fireRate:0.9,  cost:300 }
  ],

  skins: [
    { id:'default', name:'Wanderer',     color:'#4FD1C5', cost:0   },
    { id:'ember',   name:'Ember Knight', color:'#FF7849', cost:100 },
    { id:'shadow',  name:'Shadow Walker',color:'#9B59B6', cost:200 },
    { id:'gold',    name:'Gilded One',   color:'#FFD700', cost:500 }
  ],

  save: { key: 'pixelVaultSave_v1' }
};
