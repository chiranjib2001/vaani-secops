import Sanscript from '@indic-transliteration/sanscript';

const scripts = [
  [/\p{Script=Malayalam}+/gu,'malayalam'],
  [/\p{Script=Devanagari}+/gu,'devanagari'],
  [/\p{Script=Tamil}+/gu,'tamil_extended'],
  [/\p{Script=Telugu}+/gu,'telugu'],
  [/\p{Script=Kannada}+/gu,'kannada'],
  [/\p{Script=Bengali}+/gu,'bengali'],
  [/\p{Script=Gujarati}+/gu,'gujarati'],
  [/\p{Script=Gurmukhi}+/gu,'gurmukhi'],
  [/\p{Script=Oriya}+/gu,'oriya']
];

const chillus = {'ൺ':'ണ്','ൻ':'ന്','ർ':'ര്','ൽ':'ല്','ൾ':'ള്','ൿ':'ക്','ൔ':'മ്','ൕ':'യ്','ൖ':'ഴ്'};
const malayalamLoans = {
  'അസറ്റ്സ്':'assets','അസ്സറ്റ്സ്':'assets','അസെറ്റ്സ്':'assets',
  'ഇൻവെന്ററി':'inventory','ഇൻവെന്ററിയിൽ':'inventoryil'
};
const latinLetters = {
  'ā':'aa','ī':'ee','ū':'oo','ṛ':'ri','ṝ':'ree','ḷ':'li',
  'ḻ':'zh','ś':'sh','ṣ':'sh','ñ':'ny','ṅ':'n','ṃ':'n','ṁ':'n','ḥ':'h'
};

function latinWord(word, scheme) {
  const source = word.normalize('NFC');
  const malayalam = scheme === 'malayalam';
  if (malayalam && Object.hasOwn(malayalamLoans,source)) return malayalamLoans[source];
  let result = Sanscript.t(malayalam ? source.replace(/[ൺൻർൽൾൿൔൕൖ]/gu,char=>chillus[char]) : source,scheme,'iast');
  if (malayalam) {
    result = result.replace(/ṟṟ/gu,'tt').replace(/ṇṭ/gu,'nd').replace(/nt/gu,'nth');
    if (/(?:ാ|ആ)ണ്$|ണ്ട്$/u.test(source)) result += 'u';
    result = result.replace(/[ṃṁ]/gu,'m');
  }
  // A final, unwritten schwa is normally dropped in everyday Hindi spelling.
  if (scheme === 'devanagari' && /[क-हक़-य़]़?$/u.test(source)) result = result.replace(/a$/u,'');
  if (scheme === 'devanagari') result = result.replace(/e[ṃṁ]/gu,'ein');
  return result.replace(/[āīūṛṝḷḻśṣñṅṃṁḥ]/gu,char=>latinLetters[char])
    .normalize('NFD').replace(/\p{Mark}/gu,'');
}

export function romanizeChat(text) {
  if (typeof text !== 'string') return text;
  // Keep Indic joiners out of the Latin display, including older chillu encodings.
  let display = text.replace(/(?<=[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0BCD\u0C4D\u0CCD\u0D4D])[\u200C\u200D]/gu,'');
  for (const [pattern,scheme] of scripts) {
    display = display.replace(pattern,word=>latinWord(word,scheme));
  }
  return display.replace(/।/gu,'.').replace(/॥/gu,'.');
}
