import React, {useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import inventory from './inventory.json';
import './style.css';

const initial = {role:'vaani', text:'Hi, I’m Vaani. Ask about an asset, review the critical finding, or choose an owner response to simulate.'};
const suggestions = ['What needs attention?', 'Inspect edge-01', 'Review the medium finding'];

function App() {
  const [asset, select] = useState(inventory[0]);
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

  async function ask(text, audio) {
    if ((!text?.trim() && !audio) || busy) return;
    setBusy(true);
    setStatus('');
    setQuery('');
    propose(null);
    try {
      const result = await fetch('/api/ask', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({text, audio, assetId:asset.id})
      });
      const reply = await result.json();
      if (!result.ok) throw new Error(reply.error);
      const selected = inventory.find(item => item.id === reply.assetId);
      if (selected) {
        select(selected);
        if (reply.propose && selected.action) propose(selected);
      }
      setHistory(old => [...old, {role:'operator', text:text || reply.transcript || 'Voice message'}, {role:'vaani', text:reply.answer, source:reply.source}]);
      if (spoken && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(reply.answer);
        utterance.lang = reply.language === 'hi' ? 'hi-IN' : 'en-IN';
        window.speechSynthesis.speak(utterance);
      }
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

  function confirm() {
    if (!pending) return;
    const entry = {id:crypto.randomUUID(), time:new Date().toLocaleTimeString(), message:pending.action === 'Call owner' ? 'Call simulated' : 'Notification simulated', host:pending.id, owner:pending.owner};
    setEvents(previous => [entry, ...previous]);
    propose(null);
  }

  return <div className="shell">
    <header className="mast"><div className="logo" aria-hidden="true">◈</div><strong>vaani<span> / secops</span></strong><span className="tag"><i /> Synthetic demo</span></header>
    <main>
      <section className="intro"><h1>Asset operations</h1><p>Review findings and coordinate a response with Vaani.</p></section>
      <div className="stats">{['Assets','Critical','Medium','Healthy'].map((label,index)=><div key={label}><span>{label}</span><strong className={label.toLowerCase()}>{index ? inventory.filter(a=>a.severity===label).length : inventory.length}</strong></div>)}</div>
      <div className="layout">
        <section className="panel inventory"><h2>Asset inventory</h2><div className="table-wrap"><table><thead><tr><th>Host / IP</th><th>Team</th><th>Status</th></tr></thead><tbody>
          {inventory.map(item=><tr key={item.id} className={asset.id===item.id?'selected':''}><td><button className="host" aria-pressed={asset.id===item.id} onClick={()=>{select(item);propose(null);}}>{item.id}</button><small>{item.ip}</small></td><td>{item.owner}</td><td><span className={'badge '+item.severity.toLowerCase()}>{item.severity}</span></td></tr>)}
        </tbody></table></div>
        <div className="detail"><h3>{asset.id} <span>{asset.type}</span></h3><p className="software">{asset.software.join(' · ')}</p><strong>{asset.finding}</strong><p>{asset.evidence}</p>{asset.action&&<button className="outline" disabled={busy||recording} onClick={()=>propose(asset)}>{asset.action}</button>}</div>
        </section>
        <section className="panel assistant"><div className="assistant-top"><h2><span aria-hidden="true">◈</span> Vaani</h2><label><input type="checkbox" checked={spoken} onChange={event=>setSpoken(event.target.checked)}/> Read replies aloud</label></div>
          <div className="chat" ref={chat} role="log" aria-label="Conversation">{history.map((message,index)=><div key={index} className={'message '+message.role}><small>{message.role==='operator'?'You':message.source==='vertex'?'Vaani · Gemini':'Vaani'}</small><p>{message.text}</p></div>)}</div>
          {pending&&<div className="proposal"><strong>{pending.action} · {pending.id}</strong><p>{pending.owner} · Simulation only</p><button className="primary" onClick={confirm}>Confirm simulation</button> <button className="outline" onClick={()=>propose(null)}>Cancel</button></div>}
          <div className="suggestions">{suggestions.map(prompt=><button disabled={busy||recording} key={prompt} onClick={()=>ask(prompt)}>{prompt}</button>)}</div>
          <form className="input" onSubmit={event=>{event.preventDefault();ask(query);}}><input aria-label="Ask Vaani" placeholder="Hi Vaani, what needs attention?" value={query} maxLength={500} onChange={event=>setQuery(event.target.value)}/><button type="button" className="outline" onClick={microphone} disabled={busy} aria-label={recording?'Stop recording':'Record voice question'}>{recording?'Stop':'Mic'}</button><button className="primary" disabled={busy||recording||!query.trim()}>{busy?'Thinking…':'Send'}</button></form>
          <p role="status" className="status">{status || 'Use Mic, then say “Hi Vaani” and ask your question.'}</p>
        </section>
      </div>
      <section className="panel audit"><h2>Response activity</h2>{events.length ? <ul>{events.map(event=><li key={event.id}><strong>{event.message}</strong> <span>{event.host} · {event.owner}</span><small>{event.time} · {event.id.slice(0,8)}</small></li>)}</ul> : <p>No simulated responses yet.</p>}</section>
    </main>
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
