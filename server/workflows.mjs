const hostname = /^[a-z0-9](?:[a-z0-9.-]{0,62})$/i;
const address = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.(\d{1,3})$/;
const confirmation = /^(?:(?:yes|yeah|sure|confirm|go ahead|please do|haan|हाँ)[\s,.!]+)*(?:yes|yeah|sure|confirm|go ahead|please do|haan|हाँ|हां|सेव(?: करो| करें)?|सहेजें|അതെ|വേണം|ശരി|സേവ്(?: ചെയ്യൂ| ചെയ്യുക)?|സൂക്ഷിക്കുക|save(?: the asset| it)?)[?.!। ]*$/iu;
const cancel = /^(?:no|cancel|never mind|stop|नहीं|कैंसल(?: करो| करें)?|रद्द(?: करो| करें)?|വേണ്ട|നിർത്തൂ|ക്യാൻസൽ(?: ചെയ്യൂ)?|റദ്ദാക്കൂ|റദ്ദാക്കുക)[?.!। ]*$/iu;
const requestCall = /^(?:(?:yes|yeah|okay|ok|please)[\s,.!]+)*(?:call|phone) (?:the )?(?:asset )?owner[?.! ]*$/i;
const requestNotice = /^(?:(?:yes|yeah|okay|ok|please)[\s,.!]+)*(?:notify|message) (?:the )?(?:asset )?owner[?.! ]*$/i;
const steps = ['id','ip','type','owner','os','software'];
const prompts = {
  id:'What hostname should I use for the new asset?',
  ip:'What is its inventory IP address? For example, 192.0.2.50.',
  type:'What kind of asset is it? For example, a database server.',
  owner:'Which team owns it?',
  os:'What operating system and version does it run? For example, Ubuntu 24.04. Say unknown if you don’t have the information.',
  software:'What software is installed? Include the versions you know, separate entries with commas, or say none.'
};
const localizedPrompts = {
  ml:{
    id:'പുതിയ അസറ്റിന് ഏത് ഹോസ്റ്റ്‌നെയിം നൽകണം?',
    ip:'അസറ്റിന്റെ ഐ.പി. വിലാസം എന്താണ്? ഉദാഹരണത്തിന് 192.0.2.50.',
    type:'ഇത് ഏത് തരം അസറ്റാണ്? ഉദാഹരണത്തിന് ഡാറ്റാബേസ് സെർവർ.',
    owner:'ഏത് ടീമാണ് ഈ അസറ്റ് കൈകാര്യം ചെയ്യുന്നത്?',
    os:'ഏത് ഓപ്പറേറ്റിങ് സിസ്റ്റവും പതിപ്പുമാണ് ഉപയോഗിക്കുന്നത്? അറിയില്ലെങ്കിൽ “അറിയില്ല” എന്ന് പറയാം.',
    software:'ഏതൊക്കെ സോഫ്റ്റ്‌വെയറുകൾ ഇൻസ്റ്റാൾ ചെയ്തിട്ടുണ്ട്? അറിയാവുന്ന പതിപ്പുകൾ ചേർക്കുക. ഒന്നും ഇല്ലെങ്കിൽ “ഒന്നുമില്ല” എന്ന് പറയാം.'
  },
  hi:{
    id:'नए एसेट का होस्टनेम क्या रखूँ?',
    ip:'एसेट का आईपी पता क्या है? उदाहरण के लिए 192.0.2.50।',
    type:'यह किस प्रकार का एसेट है? उदाहरण के लिए डेटाबेस सर्वर।',
    owner:'इस एसेट की ज़िम्मेदारी किस टीम के पास है?',
    os:'इसका ऑपरेटिंग सिस्टम और संस्करण क्या है? पता न हो तो “पता नहीं” कहें।',
    software:'इसमें कौन से सॉफ़्टवेयर इंस्टॉल हैं? पता हो तो संस्करण भी बताएं। कोई न हो तो “कोई नहीं” कहें।'
  }
};

function clean(value, limit = 100) {
  return typeof value === 'string' ? value.trim().slice(0,limit) : '';
}

function validate(field, value) {
  if (field === 'id') return hostname.test(value.toLowerCase()) ? value.toLowerCase() : null;
  if (field === 'ip') {
    const match = value.match(address);
    return match && Number(match[2]) <= 254 && Number(match[2]) > 0 ? `${match[1]}.${Number(match[2])}` : null;
  }
  if (field === 'software') {
    if (/^(none|unknown|ഒന്നുമില്ല|ഇല്ല|അറിയില്ല|कोई नहीं|पता नहीं)[.!। ]*$/iu.test(value)) return [];
    const entries = value.split(/\s*[,;]\s*|\s+and\s+/i).map(item=>item.trim()).filter(Boolean);
    return entries.length && entries.length <= 8 ? entries : null;
  }
  return value || null;
}

export function normalizeDraft(input) {
  const draft = {};
  for (const field of steps) {
    const raw = field === 'software' && Array.isArray(input?.software)
      ? input.software.slice(0,8).map(item=>clean(item,50)).join(', ') || 'none'
      : clean(input?.[field],field === 'software' ? 400 : 100);
    const value = validate(field,raw);
    if (value === null) break;
    draft[field] = value;
  }
  return draft;
}

export function addedInventory(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0,25).map(asset=>normalizeDraft({...asset,os:asset?.os || 'Unknown'})).filter(draft=>Array.isArray(draft.software)).map(draft=>({
    ...draft,severity:'Unassessed',finding:'Awaiting assessment',evidence:'Added through Vaani. No assessment has been recorded.',action:null
  }));
}

export function workflowReply(text, input, inventory, selected, {language='en', intent=''} = {}) {
  const command = text.trim().replace(/^hi vaani[,.! ]+/i,'');
  const reply = (words, extra = {}) => ({...words,source:'inventory',language:['ml','hi'].includes(language)?language:'en',...extra});
  const prompt = field => ({answer:localizedPrompts[language]?.[field] || prompts[field],displayText:prompts[field]});
  const say = (en,ml,hi) => ({answer:({ml,hi}[language] || en),displayText:en});
  if (!input.draft && (intent === 'add_asset' || /^(?:(?:i (?:want|would like) to|can you|please) )?(?:add|register|create) (?:a |an |the |new )?(?:new )?asset(?: to (?:the |my )?inventory)?[?.! ]*$/i.test(command))) {
    if (inventory.filter(item=>item.severity==='Unassessed').length >= 25) return reply(say('This inventory already has 25 added assets.','ഇൻവെന്ററിയിൽ ഇതിനകം 25 പുതിയ അസറ്റുകളുണ്ട്.','इस इन्वेंट्री में पहले से 25 नए एसेट हैं।'));
    return reply(prompt('id'),{draft:{}});
  }
  if (input.draft && typeof input.draft === 'object') {
    if (intent === 'cancel' || cancel.test(command)) return reply(say('I cancelled the new asset.','പുതിയ അസറ്റ് ചേർക്കുന്നത് റദ്ദാക്കി.','नया एसेट जोड़ना रद्द कर दिया।'));
    const draft = normalizeDraft(input.draft);
    const field = steps.find(step=>draft[step] === undefined);
    if (!field) {
      if (!confirmation.test(command)) return reply(say('Say “save” to add this asset, or “cancel” to discard it.','അസറ്റ് ചേർക്കാൻ “സേവ്” എന്നും ഉപേക്ഷിക്കാൻ “വേണ്ട” എന്നും പറയൂ.','एसेट जोड़ने के लिए “सेव” कहें या छोड़ने के लिए “रद्द” कहें।'),{draft});
      if (inventory.some(item=>item.id===draft.id || item.ip===draft.ip)) return reply(say('That hostname or IP address is already in the inventory.','ആ ഹോസ്റ്റ്‌നെയിം അല്ലെങ്കിൽ ഐ.പി. വിലാസം ഇൻവെന്ററിയിൽ ഉണ്ട്.','यह होस्टनेम या आईपी पता पहले से इन्वेंट्री में है।'));
      return reply(say(`I added ${draft.id} to your inventory. Its security status is unassessed.`,`${draft.id} ഇൻവെന്ററിയിൽ ചേർത്തു. സുരക്ഷാ നില ഇതുവരെ പരിശോധിച്ചിട്ടില്ല.`,`${draft.id} इन्वेंट्री में जोड़ दिया। इसकी सुरक्षा स्थिति का आकलन बाकी है।`),{newAsset:addedInventory([draft])[0]});
    }
    const value = validate(field,clean(command,field==='software'?400:100).replace(/[.।]$/,''));
    if (value === null) return reply(prompt(field),{draft});
    if ((field==='id' || field==='ip') && inventory.some(item=>item[field]===value)) {
      const used = say('That value is already in use.','ആ വിവരം ഇതിനകം ഉപയോഗത്തിലാണ്.','यह मान पहले से उपयोग में है।');
      const nextPrompt = prompt(field);
      return reply({answer:`${used.answer} ${nextPrompt.answer}`,displayText:`${used.displayText} ${nextPrompt.displayText}`},{draft});
    }
    draft[field] = value;
    const next = steps.find(step=>draft[step] === undefined);
    return reply(next?prompt(next):say(`Ready to add ${draft.id} at ${draft.ip}. Say “save” to confirm or “cancel” to discard it.`,`${draft.id}, ${draft.ip} ചേർക്കാൻ തയ്യാറാണ്. “സേവ്” അല്ലെങ്കിൽ “വേണ്ട” എന്ന് പറയൂ.`,`${draft.id}, ${draft.ip} जोड़ने के लिए तैयार है। “सेव” या “रद्द” कहें।`),{draft});
  }

  const pending = inventory.find(item=>item.id===input.pendingId && item.action);
  if (pending && (intent === 'cancel' || cancel.test(command))) return reply(say('I cancelled the simulated response.','സിമുലേഷൻ റദ്ദാക്കി.','सिमुलेशन रद्द कर दिया।'));
  const requested = requestCall.test(command) ? 'Call owner' : requestNotice.test(command) ? 'Notify owner' : null;
  if (pending && (confirmation.test(command) || requested===pending.action)) {
    const call = pending.action==='Call owner';
    return reply(call ? say(`Simulated call completed. I logged it for ${pending.owner}.`,`${pending.owner} ടീമിനുള്ള കോൾ സിമുലേഷൻ പൂർത്തിയായി.`,`${pending.owner} के लिए कॉल सिमुलेशन पूरा हुआ।`) : say(`Simulated notification completed. I logged it for ${pending.owner}.`,`${pending.owner} ടീമിനുള്ള അറിയിപ്പ് സിമുലേഷൻ പൂർത്തിയായി.`,`${pending.owner} के लिए सूचना का सिमुलेशन पूरा हुआ।`),{completed:pending.id});
  }
  if (requested && selected.action===requested) {
    const call = requested==='Call owner';
    return reply(say(
      `Say “yes” to simulate a ${call?'call':'notification'} for ${selected.owner}, or say “cancel”.`,
      `${selected.owner} ടീമിനായി ${call?'കോൾ':'അറിയിപ്പ്'} സിമുലേറ്റ് ചെയ്യാൻ “അതെ” എന്നും ഉപേക്ഷിക്കാൻ “വേണ്ട” എന്നും പറയൂ.`,
      `${selected.owner} के लिए ${call?'कॉल':'सूचना'} का सिमुलेशन करने के लिए “हाँ” कहें या “रद्द” कहें।`
    ),{assetId:selected.id,propose:true});
  }
  return null;
}
