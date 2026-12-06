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
  const messages = history.slice(-messageLimit).map(({role,text,source,language,sources})=>({role,text,source,language,sources}));
  const key = prefix+id;
  if (localStorage.getItem(key) === null) {
    const oldest = readSessions().at(sessionLimit-1);
    if (oldest) localStorage.removeItem(prefix+oldest.id);
  }
  localStorage.setItem(key,JSON.stringify({id,title,messages,updated:Date.now()}));
}
