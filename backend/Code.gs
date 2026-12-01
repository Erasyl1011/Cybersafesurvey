const DATA_SHEET = 'Data';
const ANALYSIS_SHEET = 'Analysis';
const HEADERS = ['Record_ID','timestamp','language','grade','hours_online','main_platform','password_habit','uses_2fa','public_wifi','got_scam_message','threat_score','threat_level','reaction_to_link','self_rating','game_score','completion_time_sec','is_test'];
const ALLOWED = {
  language:['en','ru','kk'], grade:['7','8','9','10','11'],
  main_platform:['instagram','tiktok','youtube','telegram','whatsapp','games','other'],
  password_habit:['unique','few','everywhere','manager'], uses_2fa:['yes','no','not_sure'],
  public_wifi:['often','sometimes','never'], got_scam_message:['yes','no','not_sure'],
  threat_level:['Low','Medium','High'], reaction_to_link:['ignore','delete','ask','report','click']
};

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '';
    if (!raw || raw.length > 12000) return json_({status:'error',message:'invalid_payload_size'});
    let payload;
    try { payload = JSON.parse(raw); } catch (error) { return json_({status:'error',message:'invalid_json'}); }
    const checked = validate_(payload);
    if (checked.error) return json_({status:'error',message:checked.error});

    lock.waitLock(20000);
    const props = PropertiesService.getScriptProperties();
    const hash = hashId_(payload.anonymous_id, getHashSalt_(props));
    if (props.getProperty('anon_' + hash)) return json_({status:'duplicate',message:'already_submitted'});
    const cache = CacheService.getScriptCache();
    const hourBucket = Math.floor(Date.now()/3600000);
    const rateKey = (checked.is_test ? 'owner_test_' : 'rate_' + hash + '_') + hourBucket;
    const recentCount = Number(cache.get(rateKey) || 0);
    if (recentCount >= (checked.is_test ? 20 : 5)) return json_({status:'error',message:'rate_limited'});
    const globalRateKey = 'global_posts_' + hourBucket;
    const globalCount = Number(cache.get(globalRateKey) || 0);
    if (globalCount >= 300) return json_({status:'error',message:'service_rate_limited'});

    const sheet = getDataSheet_();
    const id = nextRecordId_(sheet);
    const row = [id,new Date(),checked.language,checked.grade,checked.hours_online,checked.main_platform,
      checked.password_habit,checked.uses_2fa,checked.public_wifi,checked.got_scam_message,
      checked.threat_score,checked.threat_level,checked.reaction_to_link,checked.self_rating,
      checked.game_score,checked.completion_time_sec,checked.is_test];
    // Keep the newest response directly below the header so it is visible first.
    const hadResponses = sheet.getLastRow() >= 2;
    sheet.insertRowAfter(1);
    sheet.getRange(2,1,1,HEADERS.length).setValues([row.map(escapeSpreadsheetValue_)]);
    if (hadResponses) {
      sheet.getRange(3,1,1,HEADERS.length).copyTo(
        sheet.getRange(2,1,1,HEADERS.length), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    } else {
      sheet.getRange(2,1,1,HEADERS.length).setFontWeight('normal').setFontColor('#12303c').setBackground('#ffffff');
    }
    props.setProperty('anon_' + hash, id);
    props.setProperty('last_record_number',String(Number(id.slice(1))));
    cache.put(rateKey,String(recentCount + 1),3600);
    cache.put(globalRateKey,String(globalCount + 1),3600);
    return json_({status:'ok',record_id:id});
  } catch (error) {
    return json_({status:'error',message:'server_error'});
  } finally {
    try { lock.releaseLock(); } catch (ignored) { /* Lock was not acquired. */ }
  }
}

function doGet() {
  // Health status only; this endpoint never reads or returns survey rows.
  const configured=Boolean(PropertiesService.getScriptProperties().getProperty('spreadsheet_id'));
  return json_({service:'CyberSafe School',status:configured?'ready':'setup_required'});
}

function validate_(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return {error:'invalid_payload'};
  const required = ['anonymous_id','honeypot','scenario_answers','language','grade','hours_online','main_platform','password_habit','uses_2fa','public_wifi','got_scam_message','threat_score','threat_level','reaction_to_link','self_rating','game_score','completion_time_sec','is_test'];
  const allowed = required.concat('retake_key');
  if (required.some(key => !Object.prototype.hasOwnProperty.call(p,key))) return {error:'missing_field'};
  if (Object.keys(p).some(key => !allowed.includes(key))) return {error:'unexpected_field'};
  if (typeof p.anonymous_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(p.anonymous_id)) return {error:'invalid_anonymous_id'};
  if (typeof p.honeypot !== 'string' || p.honeypot.trim() !== '') return {error:'spam_detected'};
  const retakeKey = p.retake_key === undefined ? '' : p.retake_key;
  if (typeof p.is_test !== 'boolean' || typeof retakeKey !== 'string' || retakeKey.length > 256) return {error:'invalid_test_flag'};
  const ownerRetakeCode = PropertiesService.getScriptProperties().getProperty('owner_retake_code') || '';
  if (p.is_test ? (!ownerRetakeCode || retakeKey !== ownerRetakeCode) : Boolean(retakeKey)) return {error:'invalid_retake_authorization'};
  for (const key of Object.keys(ALLOWED)) if (typeof p[key] !== 'string' || !ALLOWED[key].includes(p[key])) return {error:'invalid_' + key};
  if (!Array.isArray(p.scenario_answers) || p.scenario_answers.length !== 5 || p.scenario_answers.some(value => typeof value !== 'string' || !['safe','threat'].includes(value))) return {error:'invalid_scenario_answers'};
  const expectedAnswers = ['threat','threat','threat','threat','safe'];
  const threat = p.scenario_answers.reduce((score,value,index) => score + (value === expectedAnswers[index] ? 1 : 0),0);
  if (typeof p.threat_score !== 'number' || !Number.isInteger(p.threat_score) || p.threat_score !== threat) return {error:'invalid_threat_score'};
  const expectedLevel = threat <= 1 ? 'Low' : threat <= 3 ? 'Medium' : 'High';
  if (p.threat_level !== expectedLevel) return {error:'invalid_threat_level'};
  const hours=p.hours_online, rating=p.self_rating, game=p.game_score, completion=p.completion_time_sec;
  if (typeof hours !== 'number' || !Number.isFinite(hours) || hours < 0 || hours > 12 || Math.round(hours * 2) !== hours * 2) return {error:'invalid_hours_online'};
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) return {error:'invalid_self_rating'};
  if (typeof game !== 'number' || !Number.isInteger(game) || game < 0 || game > 100000) return {error:'invalid_game_score'};
  if (typeof completion !== 'number' || !Number.isInteger(completion) || completion < 20 || completion > 86400) return {error:'invalid_completion_time'};
  return {language:p.language,grade:p.grade,hours_online:hours,main_platform:p.main_platform,password_habit:p.password_habit,uses_2fa:p.uses_2fa,public_wifi:p.public_wifi,got_scam_message:p.got_scam_message,threat_score:threat,threat_level:expectedLevel,reaction_to_link:p.reaction_to_link,self_rating:rating,game_score:game,completion_time_sec:completion,is_test:p.is_test};
}

function createOwnerRetakeCode() {
  const code = Utilities.getUuid().replace(/-/g,'') + Utilities.getUuid().replace(/-/g,'');
  PropertiesService.getScriptProperties().setProperty('owner_retake_code',code);
  console.log('Copy this private owner retake code into the survey: ' + code);
  return 'Owner retake code created. Copy it from the execution log.';
}

function disableOwnerRetakes() {
  PropertiesService.getScriptProperties().deleteProperty('owner_retake_code');
  return 'Owner retakes disabled.';
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

function getHashSalt_(props) {
  let salt=props.getProperty('anonymous_hash_salt');
  if(!salt){salt=Utilities.getUuid()+Utilities.getUuid();props.setProperty('anonymous_hash_salt',salt);}
  return salt;
}

function hashId_(id,salt) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,salt+':'+id,Utilities.Charset.UTF_8);
  return bytes.map(value => ('0' + (value & 255).toString(16)).slice(-2)).join('');
}

function escapeSpreadsheetValue_(value) {
  if(typeof value==='string' && /^[\s]*[=+\-@]/.test(value)) return "'"+value;
  return value;
}

function getDataSheet_() {
  const book = getSpreadsheet_();
  let sheet = book.getSheetByName(DATA_SHEET);
  if (!sheet) sheet = book.insertSheet(DATA_SHEET);
  if (sheet.getLastRow() === 0) {
    if (sheet.getMaxRows() < 10000) sheet.insertRowsAfter(sheet.getMaxRows(),10000-sheet.getMaxRows());
    sheet.getRange(1,1,1,HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1,1,1,HEADERS.length).setFontWeight('bold').setFontColor('#f2fbff').setBackground('#12303c');
    sheet.getRange(1,1,10000,HEADERS.length).createFilter();
    const widths = [105,175,85,70,115,140,165,105,110,160,115,110,150,100,105,170,90];
    widths.forEach((width,index) => sheet.setColumnWidth(index + 1,width));
    applyDataValidation_(sheet);
  } else if (sheet.getLastRow() >= 1 && sheet.getRange(1,1,1,HEADERS.length).getValues()[0].join('|') !== HEADERS.join('|')) {
    throw new Error('Data sheet exists but its header row does not match the expected schema.');
  }
  return sheet;
}

function setup() {
  const active=SpreadsheetApp.getActiveSpreadsheet();
  if(!active) throw new Error('Open Apps Script from the target Google Sheet, then run setup again.');
  PropertiesService.getScriptProperties().setProperty('spreadsheet_id',active.getId());
  const dataSheet = getDataSheet_();
  const lastRow = dataSheet.getLastRow();
  if (lastRow > 2) dataSheet.getRange(2,1,lastRow-1,HEADERS.length).sort({column:2,ascending:false});
  return 'Data sheet ready and linked to this spreadsheet.';
}

function getSpreadsheet_() {
  const props=PropertiesService.getScriptProperties();
  let id=props.getProperty('spreadsheet_id');
  if(!id){
    const active=SpreadsheetApp.getActiveSpreadsheet();
    if(!active) throw new Error('Spreadsheet ID is missing. Run setup from the target Google Sheet.');
    id=active.getId();
    props.setProperty('spreadsheet_id',id);
  }
  return SpreadsheetApp.openById(id);
}

function applyDataValidation_(sheet) {
  const start = 2, count = 9999;
  const list = (col,values) => sheet.getRange(start,col,count,1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(values,true).setAllowInvalid(false).build());
  list(3,ALLOWED.language); list(4,ALLOWED.grade); list(6,ALLOWED.main_platform); list(7,ALLOWED.password_habit);
  list(8,ALLOWED.uses_2fa); list(9,ALLOWED.public_wifi); list(10,ALLOWED.got_scam_message); list(12,ALLOWED.threat_level); list(13,ALLOWED.reaction_to_link);
  const between = (col,min,max) => sheet.getRange(start,col,count,1).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(min,max).setAllowInvalid(false).build());
  between(5,0,12); between(11,0,5); between(14,1,5); between(15,0,100000); between(16,20,86400);
  sheet.getRange(start,17,count,1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().setAllowInvalid(false).build());
}

function nextRecordId_(sheet) {
  const last = sheet.getLastRow();
  let maxNumber = Number(PropertiesService.getScriptProperties().getProperty('last_record_number') || 0);
  if (last >= 2) {
    const ids = sheet.getRange(2,1,last-1,1).getValues();
    ids.forEach(([value]) => {
      if (value === '' || value === null) return;
      const match = /^R(\d+)$/i.exec(String(value));
      if (!match) throw new Error('Could not determine the next Record_ID.');
      maxNumber = Math.max(maxNumber,Number(match[1]));
    });
  }
  return 'R' + String(maxNumber + 1).padStart(3,'0');
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Cybersafe')
    .addItem('Create analysis sheet','createAnalysisSheet')
    .addItem('Create charts','createCharts')
    .addToUi();
}

function createAnalysisSheet() {
  const book = getSpreadsheet_();
  getDataSheet_();
  let sheet = book.getSheetByName(ANALYSIS_SHEET);
  if (!sheet) sheet = book.insertSheet(ANALYSIS_SHEET); else { sheet.clear(); sheet.getCharts().forEach(chart => sheet.removeChart(chart)); }
  sheet.setFrozenRows(2);
  sheet.setColumnWidth(1,300); sheet.setColumnWidth(2,180); sheet.setColumnWidth(3,180); sheet.setColumnWidth(4,190);
  sheet.getRange('A1:D1').merge().setValue('CYBERSAFE SCHOOL · LIVE ANALYSIS').setFontSize(16).setFontWeight('bold').setFontColor('#ffffff').setBackground('#12303c');
  sheet.getRange('A2:D2').merge().setValue('Formula results exclude every row marked is_test = TRUE. Update automatically as valid responses arrive.').setFontColor('#46616b').setFontStyle('italic');
  const put = (cell,label,formula,comment) => { sheet.getRange(cell).setValue(label); const target = sheet.getRange(cell).offset(0,1); target.setFormula(formula).setComment(comment); };
  sheet.getRange('A4').setValue('Record quality').setFontWeight('bold').setBackground('#d9f5ee');
  put('A5','Valid survey records','=COUNTIFS(Data!A2:A,"R*",Data!Q2:Q,FALSE)','COUNTIFS counts rows with a Record_ID and excludes test rows.');
  sheet.getRange('A8').setValue('COUNTIF examples · response totals').setFontWeight('bold').setBackground('#d9f5ee');
  put('A9','Students using 2FA','=IFERROR(COUNTIF(FILTER(Data!H2:H,Data!Q2:Q=FALSE),"yes"),0)','COUNTIF counts a fixed category after FILTER removes test rows.');
  put('A10','Same password everywhere','=IFERROR(COUNTIF(FILTER(Data!G2:G,Data!Q2:Q=FALSE),"everywhere"),0)','COUNTIF counts responses that reuse one password everywhere; test rows are excluded first.');
  put('A11','Received a scam message','=IFERROR(COUNTIF(FILTER(Data!J2:J,Data!Q2:Q=FALSE),"yes"),0)','COUNTIF counts Yes responses in the non-test response list.');
  sheet.getRange('A13:B13').setValues([['Grade','Students']]).setFontWeight('bold').setBackground('#e5f5f7');
  ['7','8','9','10','11'].forEach((grade,i) => { const row=14+i; sheet.getRange(row,1).setValue(grade); sheet.getRange(row,2).setFormula(`=IFERROR(COUNTIF(FILTER(Data!D2:D,Data!Q2:Q=FALSE),A${row}),0)`).setComment('COUNTIF counts this grade after excluding test rows.'); });
  sheet.getRange('A21').setValue('COUNTIFS examples · combined conditions').setFontWeight('bold').setBackground('#d9f5ee');
  put('A22','High threat recognition AND uses 2FA','=COUNTIFS(Data!L2:L,"High",Data!H2:H,"yes",Data!Q2:Q,FALSE)','COUNTIFS counts responses matching both conditions while excluding test rows.');
  put('A23','Grade 9 AND threat score at least 4','=COUNTIFS(Data!D2:D,"9",Data!K2:K,">=4",Data!Q2:Q,FALSE)','COUNTIFS applies a grade condition and a numeric threshold together.');
  put('A24','More than 4 online hours AND Low threat level','=COUNTIFS(Data!E2:E,">4",Data!L2:L,"Low",Data!Q2:Q,FALSE)','COUNTIFS combines a numeric range and category condition.');
  put('A25','Got scam message AND reports suspicious links','=COUNTIFS(Data!J2:J,"yes",Data!M2:M,"report",Data!Q2:Q,FALSE)','COUNTIFS finds responses satisfying both category conditions.');

  sheet.getRange('A28:D28').merge().setValue('SUMIF and AVERAGEIF · hours online by platform').setFontWeight('bold').setBackground('#d9f5ee');
  sheet.getRange('A29:C29').setValues([['Platform code','Total hours','Average hours']]).setFontWeight('bold').setBackground('#e5f5f7');
  const platforms = ['instagram','tiktok','youtube','telegram','whatsapp','games','other'];
  platforms.forEach((value,i) => { const row=30+i; sheet.getRange(row,1).setValue(value); sheet.getRange(row,2).setFormula(`=IFERROR(SUMIF(FILTER(Data!F2:F,Data!Q2:Q=FALSE),A${row},FILTER(Data!E2:E,Data!Q2:Q=FALSE)),0)`).setComment('SUMIF adds hours_online for this platform after excluding test rows.'); sheet.getRange(row,3).setFormula(`=IFERROR(AVERAGEIF(FILTER(Data!F2:F,Data!Q2:Q=FALSE),A${row},FILTER(Data!E2:E,Data!Q2:Q=FALSE)),0)`).setComment('AVERAGEIF finds average daily hours for this platform; test rows are excluded first.'); });
  sheet.getRange('A39:C39').merge().setValue('SUMIF and AVERAGEIF · game score by grade').setFontWeight('bold').setBackground('#d9f5ee');
  sheet.getRange('A40:C40').setValues([['Grade','Total game score','Average game score']]).setFontWeight('bold').setBackground('#e5f5f7');
  ['7','8','9','10','11'].forEach((value,i) => { const row=41+i; sheet.getRange(row,1).setValue(value); sheet.getRange(row,2).setFormula(`=IFERROR(SUMIF(FILTER(Data!D2:D,Data!Q2:Q=FALSE),A${row},FILTER(Data!O2:O,Data!Q2:Q=FALSE)),0)`).setComment('SUMIF adds game_score for this grade after excluding test rows.'); sheet.getRange(row,3).setFormula(`=IFERROR(AVERAGEIF(FILTER(Data!D2:D,Data!Q2:Q=FALSE),A${row},FILTER(Data!O2:O,Data!Q2:Q=FALSE)),0)`).setComment('AVERAGEIF finds the average game score by grade, excluding test rows.'); });
  sheet.getRange('A48:C48').merge().setValue('SUMIF and AVERAGEIF · threat score by password habit').setFontWeight('bold').setBackground('#d9f5ee');
  sheet.getRange('A49:C49').setValues([['Password habit code','Total threat score','Average threat score']]).setFontWeight('bold').setBackground('#e5f5f7');
  ['unique','few','everywhere','manager'].forEach((value,i) => { const row=50+i; sheet.getRange(row,1).setValue(value); sheet.getRange(row,2).setFormula(`=IFERROR(SUMIF(FILTER(Data!G2:G,Data!Q2:Q=FALSE),A${row},FILTER(Data!K2:K,Data!Q2:Q=FALSE)),0)`).setComment('SUMIF adds threat_score for this password habit after excluding test rows.'); sheet.getRange(row,3).setFormula(`=IFERROR(AVERAGEIF(FILTER(Data!G2:G,Data!Q2:Q=FALSE),A${row},FILTER(Data!K2:K,Data!Q2:Q=FALSE)),0)`).setComment('AVERAGEIF finds the average threat score by password habit, excluding test rows.'); });

  sheet.getRange('A56:B56').setValues([['Threat level','Responses']]).setFontWeight('bold').setBackground('#e5f5f7');
  ['Low','Medium','High'].forEach((value,i) => { const row=57+i; sheet.getRange(row,1).setValue(value); sheet.getRange(row,2).setFormula(`=IFERROR(COUNTIF(FILTER(Data!L2:L,Data!Q2:Q=FALSE),A${row}),0)`).setComment('Chart summary: live response count by threat level, with test rows excluded.'); });
  sheet.getRange('D56:E56').setValues([['2FA response','Average threat score']]).setFontWeight('bold').setBackground('#e5f5f7');
  ['yes','no','not_sure'].forEach((value,i) => { const row=57+i; sheet.getRange(row,4).setValue(value); sheet.getRange(row,5).setFormula(`=IFERROR(AVERAGEIF(FILTER(Data!H2:H,Data!Q2:Q=FALSE),D${row},FILTER(Data!K2:K,Data!Q2:Q=FALSE)),0)`).setComment('Chart summary: average threat_score for this 2FA answer; test rows are excluded.'); });
  sheet.getRange('G56:H56').setValues([['Main platform','Responses']]).setFontWeight('bold').setBackground('#e5f5f7');
  platforms.forEach((value,i) => { const row=57+i; sheet.getRange(row,7).setValue(value); sheet.getRange(row,8).setFormula(`=IFERROR(COUNTIF(FILTER(Data!F2:F,Data!Q2:Q=FALSE),G${row}),0)`).setComment('Chart summary: live response count for the platform, excluding test rows.'); });
  sheet.getRange('A64:D64').merge().setValue('Findings (3) · students complete these after reviewing real responses').setFontWeight('bold').setBackground('#fff2cc');
  for (let i=0;i<3;i++) sheet.getRange(65+i,1,1,4).merge().setValue(`${i+1}. `).setBackground('#fffaf0');
  sheet.getRange('A69:D69').merge().setValue('Recommendations (2) · base these on your findings').setFontWeight('bold').setBackground('#fff2cc');
  for (let i=0;i<2;i++) sheet.getRange(70+i,1,1,4).merge().setValue(`${i+1}. `).setBackground('#fffaf0');
  sheet.getRange('A1:H72').setVerticalAlignment('middle');
  sheet.getRange('B30:C36').setNumberFormat('0.0'); sheet.getRange('B41:C45').setNumberFormat('0.0'); sheet.getRange('B50:C53').setNumberFormat('0.0'); sheet.getRange('E57:E59').setNumberFormat('0.00');
  createCharts();
  sheet.autoResizeRows(1,72);
  return sheet;
}

function createCharts() {
  const book = getSpreadsheet_();
  let sheet = book.getSheetByName(ANALYSIS_SHEET);
  if (!sheet) { createAnalysisSheet(); return; }
  sheet.getCharts().forEach(chart => sheet.removeChart(chart));
  const threat = sheet.newChart().setChartType(Charts.ChartType.BAR).addRange(sheet.getRange('A56:B59'))
    .setNumHeaders(1).setPosition(3,10,0,0).setOption('title','Threat level distribution')
    .setOption('hAxis',{title:'Number of responses'}).setOption('vAxis',{title:'Threat level'})
    .setOption('legend',{position:'none'}).setOption('colors',['#18b9c8']).setOption('backgroundColor','#ffffff').build();
  const average = sheet.newChart().setChartType(Charts.ChartType.COLUMN).addRange(sheet.getRange('D56:E59'))
    .setNumHeaders(1).setPosition(20,10,0,0).setOption('title','Average threat score by 2FA use')
    .setOption('hAxis',{title:'2FA answer'}).setOption('vAxis',{title:'Average threat score (0–5)'})
    .setOption('legend',{position:'none'}).setOption('colors',['#24bd83']).setOption('backgroundColor','#ffffff').build();
  const platform = sheet.newChart().setChartType(Charts.ChartType.PIE).addRange(sheet.getRange('G56:H63'))
    .setNumHeaders(1).setPosition(37,10,0,0).setOption('title','Main platform used most often')
    .setOption('pieHole',0.42).setOption('legend',{position:'right'}).setOption('colors',['#36c7d3','#41d69d','#60a5fa','#f5b942','#ed8a67','#a78bfa','#8eb7ba']).build();
  [threat,average,platform].forEach(chart => sheet.insertChart(chart));
  return sheet.getCharts().length;
}

function addTestRows(n) {
  const amount = Math.min(1000,Math.max(0,Math.floor(Number(n))));
  if (!amount) throw new Error('Choose a number from 1 to 1000.');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sheet=getDataSheet_(), rows=[];
    const platforms=ALLOWED.main_platform, habits=ALLOWED.password_habit, grades=ALLOWED.grade;
    for (let i=0;i<amount;i++) {
      const score=i%6, level=score<=1?'Low':score<=3?'Medium':'High';
      rows.push(['',new Date(),['en','ru','kk'][i%3],grades[i%5],(i%25)/2,platforms[i%7],habits[i%4],['yes','no','not_sure'][i%3],['often','sometimes','never'][i%3],['yes','no','not_sure'][i%3],score,level,['ignore','delete','ask','report','click'][i%5],(i%5)+1,(i*17)%300,90+(i*13),true]);
    }
    // Allocate a contiguous, unique sequence even when several fake rows are added.
    const first = nextRecordId_(sheet);
    rows.forEach((row,i) => { row[0]='R'+String(Number(first.slice(1))+i).padStart(3,'0'); });
    sheet.getRange(sheet.getLastRow()+1,1,rows.length,HEADERS.length).setValues(rows.map(row => row.map(escapeSpreadsheetValue_)));
    PropertiesService.getScriptProperties().setProperty('last_record_number',String(Number(rows[rows.length-1][0].slice(1))));
    return amount;
  } finally { lock.releaseLock(); }
}

function deleteTestRows() {
  const sheet=getDataSheet_();
  for (let row=sheet.getLastRow();row>=2;row--) if (sheet.getRange(row,17).getValue()===true) sheet.deleteRow(row);
}
