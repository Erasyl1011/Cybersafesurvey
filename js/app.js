import { questions, correctScenarioAnswers } from '../data/questions.js';
import { detectLanguage, setLanguage, language, t } from './i18n.js';
import { questionCard, deriveThreatLevel, tipsFor } from './survey.js';
import { startGame, answerGame, toggleMute, gameMarkup } from './game.js';
import { anonymousId, loadProgress, saveProgress, hasSubmitted, pendingSubmission, migrateLegacyUnconfirmedSubmission, ownerRetakeCode, setOwnerRetakeCode } from './storage.js';
import { isDemo, submit, retryQueued } from './api.js';
import { el, append, actionButton } from './dom.js';

const root=document.querySelector('#app');
const languageSelect=document.querySelector('#language-select');
const state=loadProgress()||freshState();
let screen='welcome', questionError='', ownerError='', gameView=null, deliveryStatus='', deliveryBusy=false, gameEndReason='time';

function freshState(isTest=false){return {index:0,answers:{hours_online:4},scenarioAnswers:Array(5).fill(null),scenarioIndex:0,startedAt:null,gameScore:0,gameRank:null,payload:null,isTest};}
function save(){const saved={...state};if(saved.payload?.is_test)saved.payload={...saved.payload,retake_key:''};saveProgress(saved);}
function iconSvg(){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 100 110');svg.setAttribute('aria-hidden','true');
  const shield=document.createElementNS(ns,'path');shield.setAttribute('d','M50 5 91 20v28c0 27-17 45-41 57C26 93 9 75 9 48V20z');
  const check=document.createElementNS(ns,'path');check.setAttribute('d','m31 53 13 13 27-31');
  const ring=document.createElementNS(ns,'circle');ring.setAttribute('cx','50');ring.setAttribute('cy','50');ring.setAttribute('r','38');ring.setAttribute('opacity','.25');
  svg.append(shield,check,ring);return svg;
}
function startSurvey(resume=false,isTest=false){
  if(!resume)Object.assign(state,freshState(isTest),{startedAt:Date.now()});
  if(!state.startedAt)state.startedAt=Date.now();
  screen='survey';questionError='';save();render();
}
function metaPill(symbol,text){const pill=el('span',{className:'pill'});append(pill,el('strong',{text:symbol,attrs:{'aria-hidden':'true'}}),text);return pill;}
function welcomeMarkup(){
  const section=el('section',{className:'card welcome'}),visual=el('div',{className:'welcome-visual',attrs:{'aria-hidden':'true'}});visual.append(iconSvg());
  const eyebrow=el('div',{className:'eyebrow'});append(eyebrow,el('span',{className:'pulse',attrs:{'aria-hidden':'true'}}),t('welcome.eyebrow'));
  append(section,visual,eyebrow,el('h1',{text:t('welcome.title')}),el('p',{className:'lead',text:t('welcome.lead')}));
  const meta=el('div',{className:'meta-row'});append(meta,metaPill('◈',t('welcome.anonymous')),metaPill('⌁',t('welcome.noNames')),metaPill('◷',t('welcome.duration')));section.append(meta);
  if(hasSubmitted())section.append(el('p',{className:'feedback',text:t('result.submitted'),attrs:{role:'status'}}));
  else {const hasProgress=Boolean(state.startedAt&&state.index>=0);section.append(actionButton(`${hasProgress?t('ui.resume'):t('welcome.start')} →`,hasProgress?'resume':'start'));}
  section.append(el('p',{className:'note welcome-note',text:t('welcome.privacy')}));
  const ownerTools=el('details',{className:'owner-retake-tools',attrs:{open:Boolean(ownerError||ownerRetakeCode())}}),ownerForm=el('div',{className:'owner-retake-form'}),ownerInput=el('input',{className:'owner-retake-input',attrs:{id:'owner-retake-code',type:'password',autocomplete:'off',value:ownerRetakeCode(), 'aria-label':t('ownerRetake.code')}});
  append(ownerTools,el('summary',{text:t('ownerRetake.tools')}),el('p',{className:'note',text:t('ownerRetake.hint')}));
  append(ownerForm,el('label',{text:t('ownerRetake.code'),attrs:{for:'owner-retake-code'}}),ownerInput,actionButton(t('ownerRetake.start'),'owner-retake','btn secondary small'));
  if(ownerError)ownerForm.append(el('p',{className:'feedback feedback-bad',text:ownerError,attrs:{role:'alert'}}));
  ownerTools.append(ownerForm);section.append(ownerTools);return section;
}
function gameIntroMarkup(){
  const section=el('section',{className:'card game-card'}),eyebrow=el('div',{className:'eyebrow'});
  append(eyebrow,el('span',{className:'pulse',attrs:{'aria-hidden':'true'}}),t('game.eyebrow'));
  append(section,eyebrow,el('h2',{text:t('game.title')}),el('p',{className:'lead centered-lead',text:t('game.intro')}));
  const meta=el('div',{className:'meta-row centered-row'});append(meta,metaPill('◷',`70 ${t('ui.seconds')}`),metaPill('♥',`3 ${t('game.lives').toLowerCase()}`));
  section.append(meta,actionButton(`${t('game.start')} →`,'game-start'));
  const skip=el('div',{className:'skip-row'});skip.append(actionButton(t('game.skip'),'skip-game','link-button'));section.append(skip);return section;
}
function gameScreenMarkup(){
  const section=el('section',{className:'card game-card'}),eyebrow=el('div',{className:'eyebrow'});
  append(eyebrow,el('span',{className:'pulse',attrs:{'aria-hidden':'true'}}),t('game.eyebrow'));
  const arena=el('div',{className:'game-arena'});if(gameView)arena.append(gameMarkup(gameView));
  const live=el('p',{className:'sr-only',text:`${gameView?.time??''} ${t('ui.seconds')}`,attrs:{'aria-live':'polite'}});
  append(section,eyebrow,el('h2',{text:t('game.title')}),arena,live);return section;
}
function gameOverMarkup(){
  const section=el('section',{className:'card game-card'}),eyebrow=el('div',{className:'eyebrow'}),score=state.gameScore||0,rank=state.gameRank||'rookie';
  append(eyebrow,el('span',{className:'pulse',attrs:{'aria-hidden':'true'}}),t('game.eyebrow'));
  append(section,eyebrow,el('h2',{text:t(gameEndReason==='lives'?'game.lifeOut':'game.done')}),el('div',{className:'result-score',text:score}),el('p',{className:'rank',text:t(`rank.${rank}`)}));
  const lessons=el('div',{className:'tips-list'});for(const key of ['lesson1','lesson2','lesson3'])lessons.append(el('div',{className:'tip',text:t(`game.${key}`)}));section.append(lessons);
  const nav=el('div',{className:'nav-row'});append(nav,actionButton(t('game.playAgain'),'game-again','btn secondary small'),actionButton(`${t('game.continue')} →`,'results'));section.append(nav);return section;
}
function makePayload(){
  const score=correctScenarioAnswers.reduce((sum,expected,index)=>sum+(state.scenarioAnswers[index]===expected?1:0),0);
  const isTest=Boolean(state.isTest),retakeCode=isTest?ownerRetakeCode():'';
  const payload={anonymous_id:isTest?crypto.randomUUID():anonymousId(),honeypot:document.querySelector('#website-check').value,scenario_answers:[...state.scenarioAnswers],language:language(),grade:String(state.answers.grade),hours_online:Number(state.answers.hours_online),main_platform:state.answers.main_platform,password_habit:state.answers.password_habit,uses_2fa:state.answers.uses_2fa,public_wifi:state.answers.public_wifi,got_scam_message:state.answers.got_scam_message,threat_score:score,threat_level:deriveThreatLevel(score),reaction_to_link:state.answers.reaction_to_link,self_rating:Number(state.answers.self_rating),game_score:Number(state.gameScore||0),completion_time_sec:Math.max(0,Math.floor((Date.now()-Number(state.startedAt||Date.now()))/1000)),is_test:isTest};
  if(isTest)payload.retake_key=retakeCode;
  return payload;
}
function currentPayload(){if(state.payload?.is_test)return {...state.payload,retake_key:ownerRetakeCode()};return state.payload||pendingSubmission()||makePayload();}
function deliveryMessage(){
  const key={error:'result.pending',slow:'errors.slow',demo:'result.demo',sentUnconfirmed:'result.sentUnconfirmed',saved:'result.saved',sending:'result.sending',ownerCodeMissing:'ownerRetake.codeMissing'}[deliveryStatus];
  return key?t(key):'';
}
function resultsMarkup(){
  const payload=currentPayload(),score=Number(payload.threat_score||0),level=payload.threat_level||deriveThreatLevel(score),section=el('section',{className:'card'});
  const eyebrow=el('div',{className:'eyebrow'});append(eyebrow,el('span',{className:'pulse',attrs:{'aria-hidden':'true'}}),t('result.eyebrow'));
  append(section,eyebrow,el('h2',{text:t('result.title')}));
  const center=el('div',{className:'center'}),scoreNumber=el('div',{className:'result-score'});append(scoreNumber,String(score),el('span',{className:'score-denom',text:'/5'}));
  append(center,scoreNumber,el('p',{className:'note',text:t('result.scoreLabel')}),el('span',{className:'result-level',text:t(`result.${level.toLowerCase()}`)}));section.append(center);
  const meta=el('div',{className:'meta-row'});
  if(state.gameRank)meta.append(metaPill(t('result.rank'),t(`rank.${state.gameRank}`)));
  if(Number(payload.game_score||0))meta.append(metaPill(t('result.gameScore'),String(payload.game_score)));
  meta.append(metaPill(t('result.time'),`${Math.floor(Number(payload.completion_time_sec||0)/60)} ${t('ui.min')}`));section.append(meta);
  section.append(el('h3',{text:t('result.tipTitle')}));
  const tips=el('div',{className:'tips-list'});for(const key of tipsFor(payload,score))tips.append(el('div',{className:'tip',text:t(`tips.${key}`)}));section.append(tips,el('p',{className:'lead result-thanks',text:t('result.thanks')}));
  if(deliveryStatus)section.append(el('div',{className:deliveryStatus==='error'||deliveryStatus==='slow'?'retry-box':'feedback',text:deliveryMessage(),attrs:{role:'status'}}));
  const row=el('div',{className:'nav-row'});
  if(!['demo','saved'].includes(deliveryStatus))row.append(actionButton(deliveryBusy?t('result.retrying'):deliveryStatus==='error'||deliveryStatus==='sentUnconfirmed'?t('result.retry'):t('result.send'),'send','btn small'));
  if(payload.is_test)row.append(actionButton(t('ownerRetake.repeat'),'owner-retake-again','btn secondary small'));
  if(row.childElementCount)section.append(row);
  return section;
}
function render(){
  let view;
  if(screen==='welcome')view=welcomeMarkup();else if(screen==='survey')view=questionCard(state.index,state.answers,state.scenarioAnswers,state.scenarioIndex,questionError);else if(screen==='gameIntro')view=gameIntroMarkup();else if(screen==='game')view=gameScreenMarkup();else if(screen==='gameover')view=gameOverMarkup();else view=resultsMarkup();
  root.replaceChildren(view);
}
function nextQuestion(){
  const question=questions[state.index];
  if(question.type==='scenarios'){
    if(!state.scenarioAnswers[state.scenarioIndex]){questionError=t('ui.required');render();return;}
    if(state.scenarioIndex<4)state.scenarioIndex+=1;
    else{state.answers.threat_score=state.scenarioAnswers.reduce((sum,value,index)=>sum+(value===correctScenarioAnswers[index]?1:0),0);state.index+=1;state.scenarioIndex=0;}
  }else{
    if(state.answers[question.id]===undefined||state.answers[question.id]===null||state.answers[question.id]===''){questionError=t('ui.required');render();return;}
    if(state.index<questions.length-1)state.index+=1;else{screen='gameIntro';questionError='';save();render();return;}
  }
  questionError='';save();render();
}
function previousQuestion(){
  if(state.index===7&&state.scenarioIndex>0)state.scenarioIndex-=1;
  else if(state.index>0){state.index-=1;if(state.index===7)state.scenarioIndex=4;}
  questionError='';save();render();
}
function finishGame(result){state.gameScore=result.score;state.gameRank=result.rank;gameEndReason=result.reason||'time';screen='gameover';save();render();}
function showResults(){screen='results';state.payload=makePayload();save();deliveryStatus='';render();void sendResponse();}
async function sendResponse(){
  if(deliveryBusy||screen!=='results')return;
  const payload=currentPayload();
  if(payload.is_test&&!payload.retake_key){deliveryStatus='ownerCodeMissing';render();return;}
  if(payload.completion_time_sec<20&&state.payload){state.payload.completion_time_sec=Math.floor((Date.now()-Number(state.startedAt||Date.now()))/1000);save();}
  if(payload.completion_time_sec<20){deliveryStatus='slow';render();return;}
  deliveryBusy=true;deliveryStatus='sending';render();
  try{const result=await submit(payload);deliveryStatus=result.demo?'demo':result.confirmed===false?'sentUnconfirmed':'saved';}
  catch{deliveryStatus='error';}
  finally{deliveryBusy=false;render();}
}
function runGame(){screen='game';gameView=null;startGame(data=>{gameView=data;if(screen==='game')render();},result=>finishGame(result));render();}

root.addEventListener('click',async event=>{
  const button=event.target.closest('[data-action]');if(!button)return;
  const action=button.dataset.action;
  if(action==='start')startSurvey(false);else if(action==='resume')startSurvey(true);
  else if(action==='owner-retake'){
    const code=root.querySelector('#owner-retake-code')?.value.trim()||'';
    if(!code){ownerError=t('ownerRetake.required');render();return;}
    setOwnerRetakeCode(code);ownerError='';startSurvey(false,true);
  }else if(action==='owner-retake-again')startSurvey(false,true);
  else if(action==='answer'){
    const question=questions[state.index],value=question.type==='scale'?Number(button.dataset.value):button.dataset.value;
    state.answers[button.dataset.question]=value;questionError='';save();render();
  }else if(action==='next')nextQuestion();else if(action==='back')previousQuestion();
  else if(action==='scenario-answer'){state.scenarioAnswers[state.scenarioIndex]=button.dataset.value;questionError='';save();render();}
  else if(action==='scenario-next')nextQuestion();else if(action==='game-start'||action==='game-again')runGame();
  else if(action==='game-answer')answerGame(button.dataset.value);else if(action==='mute')toggleMute();
  else if(action==='skip-game'){state.gameScore=0;state.gameRank=null;showResults();}
  else if(action==='results')showResults();else if(action==='send')await sendResponse();
});
root.addEventListener('input',event=>{
  if(event.target.matches('[data-slider="hours_online"]')){state.answers.hours_online=Number(event.target.value);const output=root.querySelector('#slider-number');if(output)output.textContent=event.target.value;save();}
});
languageSelect.addEventListener('change',async()=>{await setLanguage(languageSelect.value);render();});
document.querySelector('#theme-toggle').addEventListener('click',()=>{document.body.classList.toggle('light');localStorage.setItem('cybersafe_theme',document.body.classList.contains('light')?'light':'dark');});
window.addEventListener('keydown',event=>{
  if(screen==='survey'&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)){
    if(event.key==='ArrowRight'){event.preventDefault();root.querySelector('[data-action="next"], [data-action="scenario-next"]')?.click();}
    if(event.key==='ArrowLeft'){event.preventDefault();root.querySelector('[data-action="back"]')?.click();}
  }else if(screen==='game'&&!gameView?.locked){if(event.key==='ArrowLeft'){event.preventDefault();answerGame('safe');}if(event.key==='ArrowRight'){event.preventDefault();answerGame('threat');}}
});
window.addEventListener('online',async()=>{
  if(screen==='results'&&(pendingSubmission()||(state.payload?.is_test&&ownerRetakeCode()))&&!isDemo()){
    deliveryStatus='sending';render();try{const result=state.payload?.is_test?await submit(currentPayload()):await retryQueued();deliveryStatus=result.confirmed===false?'sentUnconfirmed':'saved';}catch{deliveryStatus='error';}render();
  }
});
async function initialize(){
  migrateLegacyUnconfirmedSubmission();
  if(localStorage.getItem('cybersafe_theme')==='light')document.body.classList.add('light');
  languageSelect.value=detectLanguage();await setLanguage(languageSelect.value);
  const queued=pendingSubmission();
  if(queued&&!hasSubmitted()){state.payload=queued;if(!state.startedAt)state.startedAt=Date.now()-Number(queued.completion_time_sec||0)*1000;screen='results';deliveryStatus='error';}
  render();
  if(screen==='results'&&navigator.onLine&&!isDemo()){
    try{const result=await retryQueued();deliveryStatus=result.confirmed===false?'sentUnconfirmed':'saved';}catch{deliveryStatus='error';}render();
  }
}
void initialize();
