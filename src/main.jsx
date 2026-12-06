import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import sampleInventory from './inventory.json';
import {readAssets,saveAsset} from './asset-store';
import {readSessions,saveSession,translateSavedReplies} from './chat-history';
import {needsEnglishText,voiceLocale} from './language.mjs';
import {openVoiceCapture} from './voice-capture';
import './style.css';

const initial = {role:'vaani', text:'Hi, I’m Vaani. Ask about an asset, review the critical finding, or choose an owner response to simulate.'};
const suggestions = ['What are the assets?', 'Inspect edge-01', 'Review the medium finding'];

function Messages({messages,replay,recording}) {
  return messages.map((message,index)=>{
    const reply = message.role==='vaani';
    const display = !reply ? message.text : message.displayText
      || (needsEnglishText(message.text,message.language) ? 'English translation is unavailable.' : message.text);
    return <div key={index} className={'message '+message.role}>
      <small>{message.role==='operator'?'You':message.source==='vertex'?'Vaani · Gemini':'Vaani'}</small>
      <p lang={reply?'en':undefined}>{display}</p>
      {message.sources?.length>0&&<ul className="sources">{message.sources.map((source,i)=><li key={i}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></li>)}</ul>}
      {message.searchSuggestions&&<iframe className="search-suggestions" title="Google Search suggestions" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" srcDoc={message.searchSuggestions}/>}
      {message.audioContent&&replay&&<button className="outline" disabled={recording} onClick={()=>replay({answer:message.text,audioContent:message.audioContent,language:message.language})}>Play reply</button>}
    </div>;
  });
}

function App() {
  const [asset, select] = useState(sampleInventory[0]);
  const [added, setAdded] = useState([]);
  const [draft, setDraft] = useState(null);
  const inventory = [...sampleInventory,...added];
  const [history, setHistory] = useState([initial]);
  const [sessionId,setSessionId] = useState(()=>crypto.randomUUID());
  const [sessions,setSessions] = useState([]);
  const [viewing,setViewing] = useState(null);
  const [language,setLanguage] = useState('');
  const [advisory,setAdvisory] = useState({ids:[],summary:'',source:''});
  const [query, setQuery] = useState('');
  const [pending, propose] = useState(null);
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [spoken, setSpoken] = useState(true);
  const [handsFree, setHandsFree] = useState(true);
  const capture = useRef(null);
  const openingMic = useRef(false);
  const autoListen = useRef(true);
  const micPermissionFailed = useRef(false);
  const latestAsk = useRef(null);
  const chat = useRef(null);
  const audioPlayer = useRef(null);
  const [followUp, setFollowUp] = useState('');
  useEffect(()=>{
    if (!viewing) return;
    const controller = new AbortController();
    translateSavedReplies(viewing,controller.signal).then(translated=>{
      if (controller.signal.aborted || translated===viewing) return;
      setViewing(current=>current?.id===translated.id ? translated : current);
      setSessions(current=>current.map(session=>session.id===translated.id ? translated : session));
    }).catch(()=>{});
    return ()=>controller.abort();
  },[viewing?.id]);
  useEffect(()=>{
    try {
      saveSession(sessionId,history);
      setSessions(readSessions());
    } catch {
      setStatus('This browser could not save conversation history.');
    }
  },[sessionId,history]);
  useEffect(()=>{
    readAssets().then(setAdded).catch(()=>setStatus('Saved assets could not be loaded in this browser.'));
    return ()=>capture.current?.();
  },[]);

  function stopSpeech() {
    audioPlayer.current?.pause();
    window.speechSynthesis?.cancel();
  }

  function continueConversation() {
    if (autoListen.current && !micPermissionFailed.current) void microphone(true);
  }

  async function speakReply(reply) {
    stopSpeech();
    if (reply.speechUnavailable) {
      setStatus('A voice reply in this language is unavailable.');
      return;
    }
    if (reply.audioContent) {
      const player = new Audio(`data:audio/mpeg;base64,${reply.audioContent}`);
      audioPlayer.current = player;
      player.onended = continueConversation;
      try { await player.play(); }
      catch { setStatus('Use Play reply to hear Vaani.'); }
      return;
    }
    if (!('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(reply.answer);
    const lang = voiceLocale(reply.language);
    const matching = window.speechSynthesis.getVoices().filter(voice=>voice.lang.split('-')[0]===lang.split('-')[0]);
    if (!matching.length && reply.language && reply.language !== 'en') {
      setStatus('A voice for this reply language is unavailable.');
      return;
    }
    utterance.voice = matching.find(voice=>/neerja|swara|zira|samantha|jenny|aria|female/i.test(voice.name))
      || matching.find(voice=>voice.lang===lang) || matching[0] || null;
    utterance.lang = utterance.voice?.lang || lang;
    utterance.rate = 0.93;
    utterance.onend = continueConversation;
    window.speechSynthesis.speak(utterance);
  }

  async function ask(text, audio, useSessionLanguage=false) {
    if ((!text?.trim() && !audio) || busy || viewing) return;
    setBusy(true);
    setStatus('');
    setQuery('');
    try {
      const result = await fetch('/api/ask', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({text, audio, assetId:asset.id, pendingId:pending?.id, added, draft, speak:spoken || Boolean(audio), followUp,
          advisoryIds:advisory.ids,advisorySummary:advisory.summary,advisorySource:advisory.source,languageHint:(useSessionLanguage || draft || audio) ? language : ''})
      });
      const reply = await result.json();
      if (!result.ok) throw new Error(reply.error);
      if (reply.newAsset) {
        try {
          await saveAsset(reply.newAsset);
        } catch (error) {
          throw new Error(error.name==='ConstraintError'?'That hostname or IP is already saved.':'This browser could not save the asset.');
        }
        setAdded(previous=>[...previous,reply.newAsset]);
        select(reply.newAsset);
      }
      if (reply.completed && pending?.id===reply.completed) recordResponse(pending);
      setDraft(reply.draft || null);
      const selected = inventory.find(item => item.id === reply.assetId);
      if (selected) select(selected);
      propose(reply.propose && selected?.action ? selected : null);
      setFollowUp(reply.followUp || '');
      setLanguage(reply.replyLanguage || reply.language || '');
      if (reply.advisoryIds?.length) setAdvisory({ids:reply.advisoryIds,summary:reply.answer,source:reply.advisorySource});
      setHistory(old => [...old, {role:'operator', text:text || reply.transcript || 'Voice message'}, {role:'vaani', text:reply.answer, displayText:reply.displayText, source:reply.source, audioContent:reply.audioContent, language:reply.language,sources:reply.sources,searchSuggestions:reply.searchSuggestions}]);
      setAdvisoryChoice(reply.advisoryChoice === true);
      if (spoken || audio) void speakReply(reply);
      requestAnimationFrame(() => chat.current?.scrollTo(0, chat.current.scrollHeight));
    } catch (error) {
      setStatus(error.message || 'Vaani could not respond.');
    } finally {
      setBusy(false);
    }
  }
  latestAsk.current = ask;
  const [advisoryChoice,setAdvisoryChoice] = useState(false);

  function newChat() {
    stopSpeech();
    capture.current?.();
    setSessionId(crypto.randomUUID());
    setHistory([initial]);
    setViewing(null);
    setDraft(null);
    propose(null);
    setFollowUp('');
    setLanguage('');
    setAdvisoryChoice(false);
    setAdvisory({ids:[],summary:'',source:''});
    setQuery('');
    setStatus('');
  }

  async function microphone(automatic=false) {
    if (openingMic.current || viewing) return;
    if (capture.current) {
      if (!automatic) capture.current();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setStatus('Microphone recording needs a supported browser and HTTPS or localhost.');
      return;
    }
    openingMic.current = true;
    try {
      stopSpeech();
      capture.current = await openVoiceCapture({
        onStop:()=>{capture.current=null;setRecording(false);setStatus('');},
        onTimeout:()=>setStatus('Microphone paused after 30 seconds of silence.'),
        onSpeech:()=>setStatus('Hearing you…'),
        onClip:clip=>{
          const reader = new FileReader();
          reader.onload = ()=>latestAsk.current('',{mime:clip.type.split(';')[0],data:reader.result.split(',')[1]});
          reader.onerror = ()=>setStatus('The recording could not be read. Try typing instead.');
          reader.readAsDataURL(clip);
        }
      });
      micPermissionFailed.current = false;
      setRecording(true);
      setStatus('Listening. The microphone pauses after 30 seconds of silence.');
    } catch {
      micPermissionFailed.current = true;
      setStatus('Microphone unavailable. You can type your question below.');
    } finally {
      openingMic.current = false;
    }
  }

  function recordResponse(target) {
    const entry = {id:crypto.randomUUID(), time:new Date().toLocaleTimeString(), message:target.action === 'Call owner' ? 'Call simulated' : 'Notification simulated', host:target.id, owner:target.owner};
    setEvents(previous => [entry, ...previous]);
  }

  return <div className="shell">
    <header className="mast"><div className="logo" aria-hidden="true">◈</div><strong>vaani<span> / secops</span></strong></header>
    <main>
      <section className="intro"><h1>Asset operations</h1><p>Review findings and coordinate a response with Vaani.</p></section>
      <div className="stats">{['Assets','Critical','Medium','Healthy'].map((label,index)=><div key={label}><span>{label}</span><strong className={label.toLowerCase()}>{index ? inventory.filter(a=>a.severity===label).length : inventory.length}</strong></div>)}</div>
      <div className="layout">
        <section className="panel inventory"><div className="assistant-top"><h2>Asset inventory</h2><button className="outline" disabled={busy||recording||Boolean(draft)} onClick={()=>ask('Add an asset')}>Add asset</button></div><div className="table-wrap"><table><thead><tr><th>Host / IP</th><th>Team</th><th>Status</th></tr></thead><tbody>
          {inventory.map(item=><tr key={item.id} className={asset.id===item.id?'selected':''}><td><button className="host" aria-pressed={asset.id===item.id} onClick={()=>{select(item);propose(null);}}>{item.id}</button><small>{item.ip}</small></td><td>{item.owner}</td><td><span className={'badge '+item.severity.toLowerCase()}>{item.severity}</span></td></tr>)}
        </tbody></table></div>
        <div className="detail"><h3>{asset.id} <span>{asset.type}</span></h3><p><strong>Operating system</strong> · {asset.os || 'Unknown'}</p><p className="software"><strong>Installed software</strong> · {asset.software.join(' · ') || 'No software recorded'}</p><strong>{asset.finding}</strong><p>{asset.evidence}</p>{asset.action&&<button className="outline" disabled={busy||recording||Boolean(draft)} onClick={()=>propose(asset)}>{asset.action}</button>}</div>
        </section>
        <section className="panel assistant"><div className="assistant-top"><h2><span aria-hidden="true">◈</span> Vaani</h2><div><label><input type="checkbox" checked={spoken} onChange={event=>setSpoken(event.target.checked)}/> Speak text replies</label> <label><input type="checkbox" checked={handsFree} onChange={event=>{autoListen.current=event.target.checked;setHandsFree(event.target.checked);if (!event.target.checked) capture.current?.();}}/> Hands-free</label></div></div>
          <div className="chat-history">
            <button className="outline" type="button" disabled={busy||recording} onClick={newChat}>New chat</button>
            <select aria-label="Previous conversations" disabled={busy||recording} value={viewing?.id || ''} onChange={event=>{
              stopSpeech();
              setViewing(sessions.find(session=>session.id===event.target.value) || null);
            }}>
              <option value="">Current chat</option>
              {sessions.filter(session=>session.id!==sessionId).map(session=><option key={session.id} value={session.id}>{new Date(session.updated).toLocaleDateString()} · {session.title}</option>)}
            </select>
          </div>
          <div className="chat" ref={chat} role="log" aria-label={viewing?'Read-only conversation':'Conversation'}><Messages messages={viewing?.messages || history} replay={viewing?null:speakReply} recording={recording}/></div>
          {viewing ? <p className="status">Previous conversation · Read only</p> : <>
          {pending&&<div className="proposal"><strong>{pending.action} · {pending.id}</strong><p>{pending.owner} · Simulation only</p><button className="primary" disabled={busy||recording} onClick={()=>ask('Yes')}>Confirm simulation</button> <button className="outline" disabled={busy||recording} onClick={()=>ask('Cancel')}>Cancel</button></div>}
          {draft&&<div className="proposal"><strong>New asset</strong>{Object.entries(draft).length>0&&<p>{[draft.id,draft.ip,draft.type,draft.owner,draft.os,draft.software?.join(', ') || (draft.software?'No software recorded':null)].filter(Boolean).join(' · ')}</p>}{draft.software&&<button className="primary" disabled={busy||recording} onClick={()=>ask('Save')}>Save asset</button>} <button className="outline" disabled={busy||recording} onClick={()=>ask('Cancel')}>Cancel</button></div>}
          {!draft&&<div className="suggestions">{(advisoryChoice?['Check CISA KEV','Google Search for trending vulnerabilities']:advisory.ids.length?advisory.ids:[...suggestions,'Trending vulnerabilities']).map(prompt=><button disabled={busy||recording} key={prompt} onClick={()=>ask(prompt,null,advisoryChoice || advisory.ids.includes(prompt))}>{prompt}</button>)}</div>}
          <form className="input" onSubmit={event=>{event.preventDefault();if (!recording) ask(query);}}><input aria-label="Ask Vaani" placeholder="Hi Vaani, what needs attention?" value={query} maxLength={500} onChange={event=>setQuery(event.target.value)}/><button type="button" className="outline" onClick={()=>microphone()} disabled={busy} aria-label={recording?'Stop recording':'Record voice question'}>{recording?'Stop':'Mic'}</button><button className="primary" disabled={busy||recording||!query.trim()}>{busy?'Thinking…':'Send'}</button></form>
          <p role="status" className="status">{status || 'Use Mic, then say “Hi Vaani” and ask your question.'}</p>
          </>}
        </section>
      </div>
      <section className="panel audit"><h2>Response activity</h2>{events.length ? <ul>{events.map(event=><li key={event.id}><strong>{event.message}</strong> <span>{event.host} · {event.owner}</span><small>{event.time} · {event.id.slice(0,8)}</small></li>)}</ul> : <p>No simulated responses yet.</p>}</section>
    </main>
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
