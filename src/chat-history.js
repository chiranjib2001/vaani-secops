const prefix = 'vaani.chat.';
const sessionLimit = 20;
const messageLimit = 100;

export function readSessions() {
  return Object.keys(localStorage).filter(key=>key.startsWith(prefix)).flatMap(key=>{
    try {
      const session = JSON.parse(localStorage.getItem(key));
      return session?.id && Number.isFinite(session.updated) && Array.isArray(session.messages) ? [session] : [];
    } catch {
      return [];
    }
  }).sort((a,b)=>b.updated-a.updated).slice(0,sessionLimit);
}

export function saveSession(id, history) {
  const title = history.find(message=>message.role==='operator')?.text.slice(0,80);
  if (!title) return;
  const messages = history.slice(-messageLimit).map(({role,text,displayText,source,language,sources})=>({role,text,displayText,source,language,sources}));
  const key = prefix+id;
  if (localStorage.getItem(key) === null) {
    const oldest = readSessions().at(sessionLimit-1);
    if (oldest) localStorage.removeItem(prefix+oldest.id);
  }
  localStorage.setItem(key,JSON.stringify({id,title,messages,updated:Date.now()}));
}
import {needsEnglishText} from './language.mjs';


export async function translateSavedReplies(session,signal) {
  const messages = [...session.messages];
  const missing = messages.flatMap((message,index)=>message?.role==='vaani' && typeof message.text==='string' && message.text.trim()
    && !message.displayText && needsEnglishText(message.text,message.language)
    ? [{index,text:message.text.slice(0,1200)}] : []);
  let changed = false;
  for (let offset=0;offset<missing.length;offset+=8) {
    const batch = missing.slice(offset,offset+8);
    const result = await fetch('/api/history/english',{
      method:'POST',headers:{'Content-Type':'application/json'},signal,
      body:JSON.stringify({replies:batch.map(item=>item.text)})
    });
    if (!result.ok) break;
    const {translations} = await result.json();
    batch.forEach(({index},position)=>{
      if (!translations?.[position]) return;
      messages[index] = {...messages[index],displayText:translations[position]};
      changed = true;
    });
  }
  if (!changed || signal.aborted) return session;
  const translated = {...session,messages};
  const key = prefix+session.id;
  if (localStorage.getItem(key)!==null) localStorage.setItem(key,JSON.stringify(translated));
  return translated;
}
