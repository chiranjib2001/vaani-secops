const hostname = /^[a-z0-9](?:[a-z0-9.-]{0,62})$/i;
const address = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.(\d{1,3})$/;
const confirmation = /^(?:(?:yes|yeah|sure|confirm|go ahead|please do)[\s,.!]+)*(?:yes|yeah|sure|confirm|go ahead|please do|save(?: the asset| it)?)[?.! ]*$/i;
const cancel = /^(?:no|cancel|never mind|stop)[?.! ]*$/i;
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
    if (/^(none|unknown)[.! ]*$/i.test(value)) return [];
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

export function workflowReply(text, input, inventory, selected, intent = '') {
  const command = text.trim().replace(/^hi vaani[,.! ]+/i,'');
  const reply = (answer, extra = {}) => ({answer,source:'inventory',...extra});
  if (!input.draft && (intent === 'add_asset' || /^(?:(?:i (?:want|would like) to|can you|please) )?(?:add|register|create) (?:a |an |the |new )?(?:new )?asset(?: to (?:the |my )?inventory)?[?.! ]*$/i.test(command))) {
    if (inventory.filter(item=>item.severity==='Unassessed').length >= 25) return reply('This inventory already has 25 added assets.');
    return reply(prompts.id,{draft:{}});
  }
  if (input.draft && typeof input.draft === 'object') {
    if (intent === 'cancel' || cancel.test(command)) return reply('I cancelled the new asset.');
    const draft = normalizeDraft(input.draft);
    const field = steps.find(step=>draft[step] === undefined);
    if (!field) {
      if (!confirmation.test(command)) return reply('Say “save” to add this asset, or “cancel” to discard it.',{draft});
      if (inventory.some(item=>item.id===draft.id || item.ip===draft.ip)) return reply('That hostname or IP address is already in the inventory.');
      return reply(`I added ${draft.id} to your inventory. Its security status is unassessed.`,{newAsset:addedInventory([draft])[0]});
    }
    const value = validate(field,clean(command,field==='software'?400:100).replace(/\.$/,''));
    if (value === null) return reply(prompts[field],{draft});
    if ((field==='id' || field==='ip') && inventory.some(item=>item[field]===value)) {
      return reply(`That value is already in use. ${prompts[field]}`,{draft});
    }
    draft[field] = value;
    const next = steps.find(step=>draft[step] === undefined);
    return reply(next ? prompts[next] : `Ready to add ${draft.id} at ${draft.ip}. Say “save” to confirm or “cancel” to discard it.`,{draft});
  }

  const pending = inventory.find(item=>item.id===input.pendingId && item.action);
  if (pending && (intent === 'cancel' || cancel.test(command))) return reply('I cancelled the simulated response.');
  const requested = requestCall.test(command) ? 'Call owner' : requestNotice.test(command) ? 'Notify owner' : null;
  if (pending && (confirmation.test(command) || requested===pending.action)) {
    const call = pending.action==='Call owner';
    return reply(`Simulated ${call?'call':'notification'} completed. I logged it for ${pending.owner}.`,{completed:pending.id});
  }
  if (requested && selected.action===requested) {
    const call = requested==='Call owner';
    return reply(`Say “yes” to simulate a ${call?'call':'notification'} for ${selected.owner}, or say “cancel”.`,{assetId:selected.id,propose:true});
  }
  return null;
}
