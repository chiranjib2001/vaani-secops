export function knownIntent(text) {
  if (/\bassets?\b/i.test(text) && /\b(?:add|register|create)\b/i.test(text)) return 'add_asset';
  const query = text.replace(/\basse{2,}ts?\b/i,'assets');
  return /^(?:hi vaani[,.! ]*)?(?:(?:what|which) are (?:the |our |your )?assets|what (?:assets|are the assets) (?:are there|do (?:we|you|i) have|i have)|how many assets(?: (?:are there|do (?:we|you|i) have))?|(?:show|list) (?:me )?(?:the |my )?(?:assets|inventory))[?.! ]*$/i.test(query)
    ? 'inventory_count' : '';
}

export const isYes = text => /^(?:yes|sure|please do)[?.! ]*$/i.test(text.trim());

export function inventoryReply(inventory) {
  return {answer:`I have ${inventory.length} assets. Would you like me to tell you their security status?`,followUp:'security',source:'inventory'};
}

export function securityReply(inventory) {
  const [critical,medium,healthy,unassessed] = ['Critical','Medium','Healthy','Unassessed'].map(status=>inventory.filter(asset=>asset.severity===status).length);
  const answer = `${critical} critical, ${medium} medium, and ${healthy} healthy.${unassessed ? ` ${unassessed} awaiting assessment.` : ''} Would you like to review the critical finding?`;
  return {answer,followUp:'critical',source:'inventory'};
}

export function installedDetails(text, inventory, selected) {
  if (/vulnerab|critical|patch/i.test(text)) return null;
  const os = /\b(?:operating system|os)\b/i.test(text);
  const software = /\bsoftware\b/i.test(text) || (!os && /\binstalled\b/i.test(text));
  if (!software && !os) return null;
  const query = text.toLowerCase().replace(/\b([a-z]+)[ ]+(\d{2})\b/g,'$1-$2');
  const asset = inventory.find(item=>query.includes(item.id) || query.includes(item.ip)) || selected;
  const named = asset.software.filter(product=>query.includes(product.toLowerCase().split(/\s+v?\d+/)[0]));
  const products = (named.length ? named : asset.software).join(', ');
  const system = asset.os;
  const answer = [
    os && (system ? `${asset.id} runs ${system}.` : `No operating system is recorded for ${asset.id}.`),
    software && (products ? `${asset.id} has ${products} installed.` : `No software is recorded for ${asset.id}.`)
  ].filter(Boolean).join(' ');
  return {answer,assetId:asset.id,source:'inventory'};
}
