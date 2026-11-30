import { gameItems } from '../data/game-items.js';
import { language, t } from './i18n.js';
import { el, append, actionButton } from './dom.js';

let state;
let tickHandle;
let advanceHandle;
let audioContext;
let muted = false;

function translated(value) { return value[language()] || value.en; }
function notify() { state?.onUpdate?.(snapshot()); }
function snapshot() { return {time:state.time,lives:state.lives,score:state.score,combo:state.combo,item:state.items[state.index],locked:state.locked,feedback:state.feedback,done:state.done,rank:state.rank,reason:state.reason,muted,answered:state.answered}; }
function shuffle(list) { return [...list].sort(() => Math.random() - 0.5); }
function tone(correct) {
  if (muted) return;
  try {
    audioContext ||= new AudioContext();
    const osc = audioContext.createOscillator(); const gain = audioContext.createGain();
    osc.connect(gain); gain.connect(audioContext.destination); osc.type = 'sine';
    osc.frequency.value = correct ? 720 : 190; gain.gain.setValueAtTime(0.08, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.12);
    osc.start(); osc.stop(audioContext.currentTime + 0.13);
  } catch { /* Audio may be unavailable or blocked by browser settings. */ }
}

export function startGame(onUpdate, onEnd) {
  clearInterval(tickHandle); clearTimeout(advanceHandle);
  state = {time:70,lives:3,score:0,combo:0,index:0,items:shuffle(gameItems),locked:false,feedback:null,done:false,rank:'',answered:0,onUpdate,onEnd};
  tickHandle = setInterval(() => {
    if (!state || state.done) return;
    state.time -= 1;
    if (state.time <= 0) endGame('time'); else notify();
  }, 1000);
  notify();
}

export function answerGame(answer) {
  if (!state || state.done || state.locked) return;
  const item = state.items[state.index % state.items.length];
  const expected = item.safeOverride ? 'safe' : item.kind;
  const correct = answer === expected;
  state.answered += 1; state.locked = true;
  if (correct) { state.combo += 1; state.score += 10 * (1 + Math.floor(state.combo / 3)); }
  else { state.lives -= 1; state.combo = 0; state.feedback = translated(item.why); }
  tone(correct); notify();
  if (state.lives <= 0) { advanceHandle = setTimeout(() => endGame('lives'), 550); return; }
  const delay = Math.max(220, 560 - state.answered * 11);
  advanceHandle = setTimeout(() => {
    if (!state || state.done) return;
    state.index += 1; state.locked = false; state.feedback = null; notify();
  }, delay);
}

export function endGame(reason = 'time') {
  if (!state || state.done) return;
  clearInterval(tickHandle); clearTimeout(advanceHandle);
  state.done = true; state.reason = reason;
  state.rank = state.score >= 260 ? 'legend' : state.score >= 120 ? 'master' : 'rookie';
  notify(); state.onEnd?.(snapshot());
}

export function toggleMute() { muted = !muted; notify(); }
export function gameMarkup(data) {
  const hearts = '♥'.repeat(data.lives) + '♡'.repeat(3 - data.lives);
  const item = data.item;
  const top=el('div',{className:'game-top'});
  const stat=(label,value,aria='')=>{const span=el('span');append(span,document.createTextNode(`${label} `),el('b',{text:value,attrs:aria?{'aria-label':aria}:{}}));return span;};
  append(top,stat(t('game.time'),`${data.time} ${t('ui.seconds')}`),stat(t('game.lives'),hearts,`${t('game.lives')}: ${data.lives}`),stat(t('game.score'),data.score),stat(t('game.combo'),`×${1+Math.floor(data.combo/3)}`));
  const itemCard=el('div',{className:'game-item'});
  append(itemCard,el('div',{className:'game-channel',text:item?translated(item.channel):''}),el('div',{className:'game-message',text:item?translated(item.text):''}));
  const view=el('div'); append(view,top,itemCard);
  if(data.feedback){const feedback=el('div',{className:'feedback feedback-bad',attrs:{role:'status'}});append(feedback,el('b',{text:t('game.mistake')}),' ',data.feedback);view.append(feedback);}
  const controls=el('div',{className:'game-buttons'});
  controls.append(actionButton(`${t('game.safe')} ←`,'game-answer','game-button safe',{'data-value':'safe',disabled:data.locked}));
  controls.append(actionButton(`${t('game.threat')} →`,'game-answer','game-button threat',{'data-value':'threat',disabled:data.locked}));
  view.append(controls);
  const tools=el('div',{className:'game-tools'});
  tools.append(el('span',{className:'note',text:t('game.intro')}));
  tools.append(actionButton(`${data.muted?'◌':'♫'} ${data.muted?t('game.muted'):t('game.mute')}`,'mute','link-button',{'aria-label':data.muted?t('ui.unmute'):t('ui.mute')}));
  view.append(tools);
  return view;
}
