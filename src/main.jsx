import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import sampleInventory from './inventory.json';
import {readAssets,saveAsset} from './asset-store';
import './style.css';

const initial = {role:'vaani', text:'Hi, I’m Vaani. Ask about an asset, review the critical finding, or choose an owner response to simulate.'};
const suggestions = ['What are the assets?', 'Inspect edge-01', 'Review the medium finding'];

function App() {
  const [asset, select] = useState(sampleInventory[0]);
  const [added, setAdded] = useState([]);
  const [draft, setDraft] = useState(null);
  const inventory = [...sampleInventory,...added];
  const [history, setHistory] = useState([initial]);
  const [query, setQuery] = useState('');
  const [pending, propose] = useState(null);
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [spoken, setSpoken] = useState(false);
  const recorder = useRef(null);
  const streamRef = useRef(null);
  const timer = useRef(null);
  const chat = useRef(null);
  const audioPlayer = useRef(null);
  const [followUp, setFollowUp] = useState('');
  useEffect(()=>{
    readAssets().then(setAdded).catch(()=>setStatus('Saved assets could not be loaded in this browser.'));
  },[]);

  function stopSpeech() {
    audioPlayer.current?.pause();
    window.speechSynthesis?.cancel();
  }

  async function speakReply(reply) {
    stopSpeech();
    if (reply.audioContent) {
      const player = new Audio(`data:audio/mpeg;base64,${reply.audioContent}`);
      audioPlayer.current = player;
      try { await player.play(); }
      catch { setStatus('Use Play reply to hear Vaani.'); }
      return;
    }
    if (!('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(reply.answer);
    const lang = reply.language === 'hi' ? 'hi-IN' : 'en-IN';
    const matching = window.speechSynthesis.getVoices().filter(voice=>voice.lang.startsWith(lang.slice(0,2)));
    utterance.voice = matching.find(voice=>/neerja|swara|zira|samantha|jenny|aria|female/i.test(voice.name))
      || matching.find(voice=>voice.lang===lang) || matching[0] || null;
    utterance.lang = utterance.voice?.lang || lang;
    utterance.rate = 0.93;
    window.speechSynthesis.speak(utterance);
  }

  async function ask(text, audio) {
    if ((!text?.trim() && !audio) || busy) return;
    setBusy(true);
    setStatus('');
    setQuery('');
    try {
      const result = await fetch('/api/ask', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({text, audio, assetId:asset.id, pendingId:pending?.id, added, draft, speak:spoken || Boolean(audio), followUp})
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
      setHistory(old => [...old, {role:'operator', text:text || reply.transcript || 'Voice message'}, {role:'vaani', text:reply.answer, source:reply.source, audioContent:reply.audioContent, language:reply.language}]);
      if (spoken || audio) void speakReply(reply);
      requestAnimationFrame(() => chat.current?.scrollTo(0, chat.current.scrollHeight));
    } catch (error) {
      setStatus(error.message || 'Vaani could not respond.');
    } finally {
      setBusy(false);
    }
  }

  async function microphone() {
    if (busy) return;
    if (recorder.current?.state === 'recording') {
      recorder.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setStatus('Microphone recording needs a supported browser and HTTPS or localhost.');
      return;
    }
    try {
      stopSpeech();
      const stream = await navigator.mediaDevices.getUserMedia({audio:true});
      streamRef.current = stream;
      const media = new MediaRecorder(stream);
      recorder.current = media;
      const chunks = [];
      media.ondataavailable = event => chunks.push(event.data);
      media.onstop = () => {
        clearTimeout(timer.current);
        stream.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        setRecording(false);
        const blob = new Blob(chunks, {type:media.mimeType});
        if (!blob.size) return;
        const reader = new FileReader();
        reader.onload = () => ask('', {mime:media.mimeType.split(';')[0], data:reader.result.split(',')[1]});
        reader.onerror = () => setStatus('The recording could not be read. Try the text input.');
        reader.readAsDataURL(blob);
      };
      media.start();
      setRecording(true);
      setStatus('Recording for up to 8 seconds. Press Stop to send.');
      timer.current = setTimeout(() => { if (media.state === 'recording') media.stop(); }, 8000);
    } catch {
      streamRef.current?.getTracks().forEach(track => track.stop());
      setStatus('Microphone unavailable. You can type your question below.');
    }
  }

  function recordResponse(target) {
    const entry = {id:crypto.randomUUID(), time:new Date().toLocaleTimeString(), message:target.action === 'Call owner' ? 'Call simulated' : 'Notification simulated', host:target.id, owner:target.owner};
    setEvents(previous => [entry, ...previous]);
  }

  return <div className="shell">
    <header className="mast"><div className="logo" aria-hidden="true">◈</div><strong>vaani<span> / secops</span></strong><span className="tag"><i /> Synthetic demo</span></header>
    <main>
      <section className="intro"><h1>Asset operations</h1><p>Review findings and coordinate a response with Vaani.</p></section>
      <div className="stats">{['Assets','Critical','Medium','Healthy'].map((label,index)=><div key={label}><span>{label}</span><strong className={label.toLowerCase()}>{index ? inventory.filter(a=>a.severity===label).length : inventory.length}</strong></div>)}</div>
      <div className="layout">
        <section className="panel inventory"><div className="assistant-top"><h2>Asset inventory</h2><button className="outline" disabled={busy||recording||Boolean(draft)} onClick={()=>ask('Add an asset')}>Add asset</button></div><div className="table-wrap"><table><thead><tr><th>Host / IP</th><th>Team</th><th>Status</th></tr></thead><tbody>
          {inventory.map(item=><tr key={item.id} className={asset.id===item.id?'selected':''}><td><button className="host" aria-pressed={asset.id===item.id} onClick={()=>{select(item);propose(null);}}>{item.id}</button><small>{item.ip}</small></td><td>{item.owner}</td><td><span className={'badge '+item.severity.toLowerCase()}>{item.severity}</span></td></tr>)}
        </tbody></table></div>
        <div className="detail"><h3>{asset.id} <span>{asset.type}</span></h3><p className="software">{asset.software.join(' · ') || 'No software recorded'}</p><strong>{asset.finding}</strong><p>{asset.evidence}</p>{asset.action&&<button className="outline" disabled={busy||recording||Boolean(draft)} onClick={()=>propose(asset)}>{asset.action}</button>}</div>
        </section>
        <section className="panel assistant"><div className="assistant-top"><h2><span aria-hidden="true">◈</span> Vaani</h2><label><input type="checkbox" checked={spoken} onChange={event=>setSpoken(event.target.checked)}/> Speak text replies</label></div>
          <div className="chat" ref={chat} role="log" aria-label="Conversation">{history.map((message,index)=><div key={index} className={'message '+message.role}><small>{message.role==='operator'?'You':message.source==='vertex'?'Vaani · Gemini':'Vaani'}</small><p>{message.text}</p>{message.audioContent&&<button className="outline" disabled={recording} onClick={()=>speakReply({answer:message.text,audioContent:message.audioContent})}>Play reply</button>}</div>)}</div>
          {pending&&<div className="proposal"><strong>{pending.action} · {pending.id}</strong><p>{pending.owner} · Simulation only</p><button className="primary" disabled={busy||recording} onClick={()=>ask('Yes')}>Confirm simulation</button> <button className="outline" disabled={busy||recording} onClick={()=>ask('Cancel')}>Cancel</button></div>}
          {draft&&<div className="proposal"><strong>New asset</strong>{Object.entries(draft).length>0&&<p>{[draft.id,draft.ip,draft.type,draft.owner,draft.software?.join(', ') || (draft.software?'No software recorded':null)].filter(Boolean).join(' · ')}</p>}{draft.software&&<button className="primary" disabled={busy||recording} onClick={()=>ask('Save')}>Save asset</button>} <button className="outline" disabled={busy||recording} onClick={()=>ask('Cancel')}>Cancel</button></div>}
          {!draft&&<div className="suggestions">{suggestions.map(prompt=><button disabled={busy||recording} key={prompt} onClick={()=>ask(prompt)}>{prompt}</button>)}</div>}
          <form className="input" onSubmit={event=>{event.preventDefault();ask(query);}}><input aria-label="Ask Vaani" placeholder="Hi Vaani, what needs attention?" value={query} maxLength={500} onChange={event=>setQuery(event.target.value)}/><button type="button" className="outline" onClick={microphone} disabled={busy} aria-label={recording?'Stop recording':'Record voice question'}>{recording?'Stop':'Mic'}</button><button className="primary" disabled={busy||recording||!query.trim()}>{busy?'Thinking…':'Send'}</button></form>
          <p role="status" className="status">{status || 'Use Mic, then say “Hi Vaani” and ask your question.'}</p>
        </section>
      </div>
      <section className="panel audit"><h2>Response activity</h2>{events.length ? <ul>{events.map(event=><li key={event.id}><strong>{event.message}</strong> <span>{event.host} · {event.owner}</span><small>{event.time} · {event.id.slice(0,8)}</small></li>)}</ul> : <p>No simulated responses yet.</p>}</section>
    </main>
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
