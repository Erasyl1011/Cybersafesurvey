export const questions = [
  { id: 'grade', type: 'single', title: 'grade', prompt: 'gradePrompt', column: 'grade', options: ['7','8','9','10','11'] },
  { id: 'hours_online', type: 'slider', title: 'hours', column: 'hours_online', min: 0, max: 12, step: 0.5 },
  { id: 'main_platform', type: 'cards', title: 'platform', prompt: 'platformPrompt', column: 'main_platform', options: ['instagram','tiktok','youtube','telegram','whatsapp','games','other'] },
  { id: 'password_habit', type: 'single', title: 'password', prompt: 'passwordPrompt', column: 'password_habit', options: ['unique','few','everywhere','manager'] },
  { id: 'uses_2fa', type: 'buttons', title: 'twofa', column: 'uses_2fa', options: ['yes','no','not_sure'] },
  { id: 'public_wifi', type: 'single', title: 'wifi', prompt: 'wifiPrompt', column: 'public_wifi', options: ['often','sometimes','never'] },
  { id: 'got_scam_message', type: 'single', title: 'scam', prompt: 'scamPrompt', column: 'got_scam_message', options: ['yes','no','not_sure'] },
  { id: 'threat_score', type: 'scenarios', title: 'threat', prompt: 'threatPrompt', column: 'threat_score' },
  { id: 'reaction_to_link', type: 'single', title: 'reaction', prompt: 'reactionPrompt', column: 'reaction_to_link', options: ['ignore','delete','ask','report','click'] },
  { id: 'self_rating', type: 'scale', title: 'rating', prompt: 'ratingPrompt', column: 'self_rating', options: [1,2,3,4,5] }
];

export const answerCodes = {
  yes: 'yes', no: 'no', not_sure: 'not_sure',
  password_habit: ['unique','few','everywhere','manager'],
  main_platform: ['instagram','tiktok','youtube','telegram','whatsapp','games','other'],
  public_wifi: ['often','sometimes','never'],
  reaction_to_link: ['ignore','delete','ask','report','click']
};

export const correctScenarioAnswers = ['threat','threat','threat','threat','safe'];
