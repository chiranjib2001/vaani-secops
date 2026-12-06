import {stripLanguageRequest} from '../src/language.mjs';

const assetWord = /അസ്സ?റ്റ്|അസറ്റ്|അസെറ്റ്|ആസെറ്റ്|ആസ്തി|സ്വത്ത്|एसेट|ऐसेट|असेट|संपत्ति|\basse+t[s]?\b/iu;
const addWord = /ആഡ്|അഡ്|ചേർക്ക|രജിസ്റ്റർ|രേഖപ്പെടുത്ത|ऐड|एड|जोड़|रजिस्टर|दर्ज|\b(?:add|register|create)\b/iu;
const inventoryWord = /എന്തൊക്കെ|എത്ര|എന്താണ്|ഏതൊക്കെ|കാണിക്ക|कितने|कितनी|कौन\s*से|कौन\s*कौन|दिखा/iu;
const narrowWord = /critical|medium|healthy|status|software|version|vuln|ഗുരുതര|സോഫ്റ്റ്‌?വെയർ|क्रिटिकल|सॉफ्टवेयर/iu;

export function knownIntent(text) {
  if (!assetWord.test(text)) return '';
  if (addWord.test(text)) return 'add_asset';
  if (inventoryWord.test(text) && !narrowWord.test(text)) return 'inventory_count';
  const query = stripLanguageRequest(text).replace(/\basse{2,}ts?\b/i,'assets');
  return /^(?:hi vaani[,.! ]*)?(?:(?:what|which) are (?:the |our |your )?assets|what (?:assets|are the assets) (?:are there|do (?:we|you|i) have|i have)|how many assets(?: (?:are there|do (?:we|you|i) have))?|(?:show|list) (?:me )?(?:the |my )?(?:assets|inventory))[?.! ]*$/i.test(query)
    ? 'inventory_count' : '';
}

export const isYes = text => /^(?:yes|sure|please do|haan|हाँ|हां|जी हाँ|അതെ|വേണം|ശരി)[?.!। ]*$/iu.test(text.trim());

export function inventoryReply(inventory, language) {
  const count = inventory.length;
  const answers = {
    en:`I have ${count} assets. Would you like me to tell you their security status?`,
    ml:`ഇൻവെന്ററിയിൽ ${count} അസറ്റുകളുണ്ട്. അവയുടെ സുരക്ഷാ നില പറയട്ടേ?`,
    hi:`इन्वेंट्री में ${count} एसेट हैं। क्या आप उनकी सुरक्षा स्थिति जानना चाहेंगे?`
  };
  return {answer:answers[language] || answers.en,displayText:answers.en,followUp:'security',language:Object.hasOwn(answers,language)?language:'en',source:'inventory'};
}

export function securityReply(inventory, language) {
  const [critical,medium,healthy,unassessed] = ['Critical','Medium','Healthy','Unassessed'].map(status=>inventory.filter(asset=>asset.severity===status).length);
  const answers = {
    en:`${critical} critical, ${medium} medium, and ${healthy} healthy.${unassessed ? ` ${unassessed} awaiting assessment.` : ''} Would you like to review the critical finding?`,
    ml:`ഗുരുതര നിലയിൽ ${critical}, ഇടത്തരം നിലയിൽ ${medium}, സുരക്ഷിത നിലയിൽ ${healthy}.${unassessed ? ` വിലയിരുത്താൻ ${unassessed} എണ്ണം ബാക്കിയുണ്ട്.` : ''} ഗുരുതര പ്രശ്നം പരിശോധിക്കണോ?`,
    hi:`${critical} गंभीर, ${medium} मध्यम और ${healthy} स्वस्थ हैं।${unassessed ? ` ${unassessed} का आकलन बाकी है।` : ''} क्या आप गंभीर समस्या देखना चाहेंगे?`
  };
  return {answer:answers[language] || answers.en,displayText:answers.en,followUp:'critical',language:Object.hasOwn(answers,language)?language:'en',source:'inventory'};
}

export function installedDetails(text, inventory, selected, language) {
  if (/vulnerab|critical|patch|സുരക്ഷ|അപാകത|ഗുരുതര|कमज़ोर|गंभीर/i.test(text)) return null;
  const os = /\b(?:operating system|os)\b|ഓപ്പറേറ്റിങ് സിസ്റ്റം|ഓപ്പറേറ്റിംഗ് സിസ്റ്റം|ऑपरेटिंग सिस्टम|ओएस/i.test(text);
  const software = /\bsoftware\b|സോഫ്റ്റ്[‌‍]?വെയ[ർറ]|सॉफ़्टवेयर|सॉफ्टवेयर/i.test(text)
    || (!os && /\binstalled\b|ഇൻസ്റ്റാൾ|इंस्टॉल/i.test(text));
  if (!software && !os) return null;
  const query = text.toLowerCase().replace(/\b([a-z]+)[ ]+(\d{2})\b/g,'$1-$2');
  const asset = inventory.find(item=>query.includes(item.id) || query.includes(item.ip)) || selected;
  const named = asset.software.filter(product=>query.includes(product.toLowerCase().split(/\s+v?\d+/)[0]));
  const products = (named.length ? named : asset.software).join(', ');
  const system = asset.os;
  const replies = {
    en:[
      os && (system ? `${asset.id} runs ${system}.` : `No operating system is recorded for ${asset.id}.`),
      software && (products ? `${asset.id} has ${products} installed.` : `No software is recorded for ${asset.id}.`)
    ],
    ml:[
      os && (system ? `${asset.id} ഉപയോഗിക്കുന്നത് ${system} ആണ്.` : `${asset.id}-ന്റെ ഓപ്പറേറ്റിങ് സിസ്റ്റം രേഖപ്പെടുത്തിയിട്ടില്ല.`),
      software && (products ? `${asset.id}-ൽ ${products} ഇൻസ്റ്റാൾ ചെയ്തിട്ടുണ്ട്.` : `${asset.id}-ൽ സോഫ്റ്റ്‌വെയർ ഒന്നും രേഖപ്പെടുത്തിയിട്ടില്ല.`)
    ],
    hi:[
      os && (system ? `${asset.id} का ऑपरेटिंग सिस्टम ${system} है।` : `${asset.id} का ऑपरेटिंग सिस्टम दर्ज नहीं है।`),
      software && (products ? `${asset.id} पर ${products} इंस्टॉल हैं।` : `${asset.id} का कोई सॉफ़्टवेयर दर्ज नहीं है।`)
    ]
  };
  return {answer:(replies[language] || replies.en).filter(Boolean).join(' '),displayText:replies.en.filter(Boolean).join(' '),
    language:Object.hasOwn(replies,language)?language:'en',assetId:asset.id,source:'inventory'};
}
