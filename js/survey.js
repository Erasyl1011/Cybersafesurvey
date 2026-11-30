import { questions, correctScenarioAnswers } from '../data/questions.js';
import { t } from './i18n.js';
import { el, append, actionButton } from './dom.js';

function labelFor(value, question) {
  if (question.id === 'grade') return String(value);
  if (question.id === 'uses_2fa' || question.id === 'got_scam_message') return t(`ui.${value === 'not_sure' ? 'notSure' : value}`);
  return t(`options.${value}`);
}

function progressBar(index) {
  const total=questions.length, percent=Math.round((index/total)*100);
  const copy=el('div',{className:'progress-copy'});
  append(copy,el('span',{text:`${t('ui.step')} ${index+1} ${t('ui.of')} ${total}`}),el('span',{text:`${percent}%`}));
  const fill=el('div',{className:'progress-fill'}); fill.style.width=`${percent}%`;
  const track=el('div',{className:'progress-track',attrs:{role:'progressbar','aria-label':t('ui.step'),'aria-valuemin':'0','aria-valuemax':String(total),'aria-valuenow':String(index)}});
  track.append(fill);
  const wrap=el('div',{className:'progress-wrap'}); append(wrap,copy,track); return wrap;
}

function questionHeader(index,title) {
  const marker=el('span',{className:'question-mark',text:String(index+1).padStart(2,'0')});
  const kicker=el('div',{className:'question-kicker'}); append(kicker,marker,document.createTextNode(`${t('ui.step')} ${index+1}`));
  return [kicker,el('h2',{text:title})];
}

function navigation(index,scenarioAnswer,scenarioIndex) {
  const row=el('div',{className:'nav-row'});
  row.append(actionButton(`← ${t('ui.back')}`,'back','back-btn'));
  if (scenarioAnswer) row.append(actionButton(`${t('ui.next')} →`,'scenario-next','btn'));
  else if (scenarioIndex === null) row.append(actionButton(`${index===questions.length-1?t('ui.finish'):t('ui.next')} →`,'next','btn'));
  return row;
}

export function questionCard(index, answers, scenarioAnswers, scenarioIndex, error = '') {
  const q=questions[index], title=t(`questions.${q.title}`);
  const prompt=q.type==='cards'?t('questions.platformPrompt'):q.prompt?t(`questions.${q.prompt}`):'';
  const card=el('section',{className:'card survey-card'});
  append(card,...questionHeader(index,title));
  if (prompt) card.append(el('p',{className:'question-prompt',text:prompt}));
  let scenarioAnswer=null;

  if (q.type==='slider') {
    const value=Number.isFinite(answers[q.id])?answers[q.id]:4;
    const number=el('span',{text:value,attrs:{id:'slider-number'}});
    const unit=el('span',{text:t('ui.hours')});
    const readout=el('div',{className:'slider-value'}); append(readout,number,' ',unit);
    const input=el('input',{className:'range',attrs:{id:'hours-range',type:'range',min:q.min,max:q.max,step:q.step,value,'data-slider':q.id}});
    const label=el('label',{className:'sr-only',text:title,attrs:{for:'hours-range'}});
    const ends=el('div',{className:'range-labels'}); append(ends,el('span',{text:`0 ${t('ui.hours')}`}),el('span',{text:`12 ${t('ui.hours')}`}));
    const box=el('div',{className:'slider-box'}); append(box,readout,label,input,ends); card.append(box);
  } else if (q.type==='scenarios') {
    const scenario=t(`scenarios.${scenarioIndex}`); scenarioAnswer=scenarioAnswers[scenarioIndex];
    const tag=el('div',{className:'scenario-tag',text:`${scenario.tag} · ${scenarioIndex+1}/5`});
    const message=el('div',{className:'scenario-message',text:scenario.message});
    const scenarioCard=el('div',{className:'scenario-card'}); append(scenarioCard,tag,message); card.append(scenarioCard);
    const actions=el('div',{className:'scenario-actions'});
    for (const answer of ['safe','threat']) actions.append(actionButton(t(`ui.${answer}`),'scenario-answer',`threat-btn ${answer}`,{'data-value':answer,'aria-pressed':String(scenarioAnswer===answer)}));
    card.append(actions);
    if (scenarioAnswer) {
      const correct=correctScenarioAnswers[scenarioIndex], feedback=el('div',{className:`feedback ${scenarioAnswer===correct?'':'feedback-bad'}`,attrs:{role:'status'}});
      append(feedback,el('strong',{text:scenarioAnswer===correct?t('feedback.correct'):t('feedback.incorrect')}),' ',t('feedback.answer'),' ',el('b',{text:`${t(`ui.${correct}`)}.`}),' ',scenario.explanation);
      card.append(feedback);
    }
    const counter=el('div',{className:'scenario-counter'}); append(counter,el('span',{text:t('questions.threatPrompt')}),el('span',{text:`${scenarioIndex+1}/5`})); card.append(counter);
    const errorNode=el('div',{className:'error-msg',text:error,attrs:{role:'alert'}}); card.append(errorNode);
    card.append(navigation(index,scenarioAnswer,scenarioIndex));
    const stage=el('div'); append(stage,progressBar(index),card); return stage;
  } else {
    const groupClass=q.type==='cards'?'choices platform-grid':q.type==='scale'?'choices scale-grid':'choices';
    const group=el('div',{className:groupClass,attrs:{role:'group','aria-label':title}});
    q.options.forEach((value,i)=>{
      const chosen=answers[q.id]===value;
      const icon=q.type==='cards'?t(`platformIcons.${value}`):q.type==='scale'?['😟','🙁','😐','🙂','😎'][i]:q.type==='buttons'?(value==='yes'?'✓':value==='no'?'×':'?'):'';
      const text=labelFor(value,q);
      const buttonClass=`choice ${chosen?'selected':''} ${q.type==='cards'?'platform-choice':''} ${q.type==='scale'?'scale-choice':''} ${q.type==='buttons'?'full':''}`;
      const button=actionButton('', 'answer',buttonClass,{'data-question':q.id,'data-value':String(value),'aria-pressed':String(chosen)});
      if (icon) button.append(el('span',{className:'choice-icon',text:icon,attrs:{'aria-hidden':'true'}}));
      const label=el('span',{className:'choice-label'}); label.append(document.createTextNode(text));
      if(q.type==='scale') label.append(el('span',{className:'choice-hint',text:[t('result.low'),t('result.low'),t('result.medium'),t('result.high'),t('result.high')][i]}));
      button.append(label); group.append(button);
    });
    card.append(group);
  }
  card.append(el('div',{className:'error-msg',text:error,attrs:{role:'alert'}}));
  card.append(navigation(index,null,null));
  const stage=el('div'); append(stage,progressBar(index),card); return stage;
}

export function deriveThreatLevel(score) { return score<=1?'Low':score<=3?'Medium':'High'; }
export function tipsFor(answers,score) {
  const keys=[];
  if(['few','everywhere'].includes(answers.password_habit)) keys.push('password');
  if(answers.uses_2fa!=='yes') keys.push('twofa');
  if(answers.public_wifi!=='never') keys.push('wifi');
  if(answers.reaction_to_link==='click') keys.push('links');
  if(score<=3) keys.push('recognition');
  if(answers.self_rating>=4&&score<=2) keys.push('confidence');
  for(const key of ['password','twofa','wifi','links','recognition','confidence']) if(!keys.includes(key)&&keys.length<3) keys.push(key);
  return keys.slice(0,3);
}
