const locales = {
  en:'en-IN', ml:'ml-IN', hi:'hi-IN', ta:'ta-IN', te:'te-IN', kn:'kn-IN',
  bn:'bn-IN', gu:'gu-IN', mr:'mr-IN', pa:'pa-IN', ur:'ur-IN',
  ar:'ar-XA', es:'es-ES', fr:'fr-FR', de:'de-DE', it:'it-IT', pt:'pt-BR',
  ja:'ja-JP', ko:'ko-KR', zh:'cmn-CN', ru:'ru-RU', id:'id-ID', tr:'tr-TR',
  nl:'nl-NL', da:'da-DK', fi:'fi-FI', sv:'sv-SE', nb:'nb-NO', pl:'pl-PL',
  cs:'cs-CZ', el:'el-GR', he:'he-IL', hu:'hu-HU', ro:'ro-RO', sk:'sk-SK',
  th:'th-TH', uk:'uk-UA', vi:'vi-VN', fil:'fil-PH'
};

export function normalizeLanguage(value) {
  const language = typeof value === 'string' ? value.toLowerCase().split('-')[0] : '';
  return Object.hasOwn(locales,language) ? language : '';
}

export function needsEnglishText(text, language) {
  const code = normalizeLanguage(language);
  return Boolean(code && code !== 'en') || /(?=\p{Letter})(?!\p{Script=Latin})\p{Letter}/u.test(text);
}

export function voiceLocale(language) {
  return locales[normalizeLanguage(language)] || locales.en;
}

const languageNames = {
  malayalam:'ml', hindi:'hi', english:'en', tamil:'ta', telugu:'te', kannada:'kn',
  bengali:'bn', gujarati:'gu', marathi:'mr', punjabi:'pa', urdu:'ur',
  arabic:'ar', spanish:'es', french:'fr', german:'de', italian:'it', portuguese:'pt',
  japanese:'ja', korean:'ko', chinese:'zh', russian:'ru', indonesian:'id', turkish:'tr',
  dutch:'nl', danish:'da', finnish:'fi', swedish:'sv', norwegian:'nb', polish:'pl',
  czech:'cs', greek:'el', hebrew:'he', hungarian:'hu', romanian:'ro', slovak:'sk',
  thai:'th', ukrainian:'uk', vietnamese:'vi', filipino:'fil', tagalog:'fil'
};
const scripts = [
  [/\p{Script=Malayalam}/u,'ml'],[/\p{Script=Tamil}/u,'ta'],[/\p{Script=Telugu}/u,'te'],
  [/\p{Script=Kannada}/u,'kn'],[/\p{Script=Bengali}/u,'bn'],[/\p{Script=Gujarati}/u,'gu'],
  [/\p{Script=Gurmukhi}/u,'pa'],[/\p{Script=Devanagari}/u,'hi'],
  [/\p{Script=Hiragana}|\p{Script=Katakana}/u,'ja'],[/\p{Script=Hangul}/u,'ko']
];

export function inputLanguage(text = '') {
  const requested = text.match(/\b(?:in|reply in|answer in)\s+([a-z]+)[?.! ]*$/i)?.[1]?.toLowerCase();
  if (requested && Object.hasOwn(languageNames,requested)) return languageNames[requested];
  return scripts.find(([script])=>script.test(text))?.[1]
    || (/\b(?:enthokke|ethokke|aayittulla|aayittu|enikku|cheyyan|cheythu|pattumo|aanu)\b/i.test(text) ? 'ml' : '');
}

export function stripLanguageRequest(text) {
  return text.replace(/\s+in\s+([a-z]+)[?.! ]*$/i,(match,name)=>Object.hasOwn(languageNames,name.toLowerCase()) ? '' : match);
}
