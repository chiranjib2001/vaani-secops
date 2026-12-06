import {hasNonLatinLetters} from './english.mjs';

const prefix = 'vaani.chat.';
const sessionLimit = 20;
const messageLimit = 100;

export function readSessions() {
  return Object.keys(localStorage).filter(key=>key.startsWith(prefix)).flatMap(key=>{
    try {
      const session = JSON.parse(localStorage.getItem(key));
      if (!session?.id || !Number.isFinite(session.updated) || !Array.isArray(session.messages)) return [];
      // Keep the saved records intact and reuse English replies from older versions.
      const messages = session.messages.flatMap(message=>{
        if (typeof message?.text !== 'string') return [];
        const text = message.role==='vaani' && typeof message.displayText==='string' && message.displayText.trim()
          ? message.displayText : message.text;
        const hidden = hasNonLatinLetters(text) || (!message.displayText && message.language && message.language!=='en');
        return [{...message,text:hidden ? 'This earlier message is unavailable in English.' : text}];
      });
      const title = typeof session.title==='string' && !hasNonLatinLetters(session.title) ? session.title : 'Previous conversation';
      return [{...session,title,messages}];
    } catch {
      return [];
    }
  }).sort((a,b)=>b.updated-a.updated).slice(0,sessionLimit);
}

export function saveSession(id, history) {
  const title = history.find(message=>message.role==='operator')?.text.slice(0,80);
  if (!title) return;
  const messages = history.slice(-messageLimit).map(({role,text,source,sources})=>({role,text,source,sources}));
  const key = prefix+id;
  if (localStorage.getItem(key) === null) {
    const oldest = readSessions().at(sessionLimit-1);
    if (oldest) localStorage.removeItem(prefix+oldest.id);
  }
  localStorage.setItem(key,JSON.stringify({id,title,messages,updated:Date.now()}));
}
