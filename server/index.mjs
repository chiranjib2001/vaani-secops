import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname, resolve} from 'node:path';

const inventory = JSON.parse(await readFile(new URL('../src/inventory.json', import.meta.url)));
const project = process.env.GOOGLE_CLOUD_PROJECT;
const model = process.env.VAANI_MODEL || 'gemini-3.5-flash';
const audioTypes = new Set(['audio/webm','audio/ogg','audio/mp4','audio/wav']);
const dist = resolve('dist');
const staticTypes = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css'};
let modelCalls = 0;
let token;
let tokenExpiry = 0;

function send(res, status, body) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(body));
}

function localReply(text, selected) {
  const query = text.toLowerCase();
  const direct = inventory.find(asset => query.includes(asset.id) || query.includes(asset.ip));
  const severity = ['critical','medium','healthy'].find(label=>new RegExp('\\b'+label+'\\b').test(query));
  const asset = direct || inventory.find(item=>item.severity.toLowerCase()===severity) || selected;
  if (!direct && !severity && /inventory|list|overview|attention|summary/.test(query)) {
    return {answer:'Four assets are in the demo. edge-01 has a critical gateway update overdue. app-02 has a medium runtime update available. db-01 and build-01 match the demo baseline.', source:'demo'};
  }
  return {
    answer:`${asset.id} · ${asset.finding}. ${asset.evidence} ${asset.action ? `Suggested response: ${asset.action.toLowerCase()} (${asset.owner}). Review and confirm to simulate it.` : 'No owner action is required.'}`,
    assetId:asset.id, propose:Boolean(asset.action), source:'demo'
  };
}

async function requestToken() {
  if (process.env.VAANI_ACCESS_TOKEN) return process.env.VAANI_ACCESS_TOKEN;
  if (token && tokenExpiry > Date.now()) return token;
  const response = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
    headers:{'Metadata-Flavor':'Google'}, signal:AbortSignal.timeout(3000)
  });
  if (!response.ok) throw new Error('Runtime identity unavailable');
  const credential = await response.json();
  token = credential.access_token;
  tokenExpiry = Date.now() + Math.max(0, credential.expires_in - 60) * 1000;
  return token;
}

async function gemini(text, audio, selected) {
  const parts = [{text:`Selected asset: ${selected.id}. Operator text: ${text || '(use the audio)'}`}];
  if (audio) parts.push({inlineData:{mimeType:audio.mime,data:audio.data}});
  const response = await fetch(`https://aiplatform.googleapis.com/v1/projects/${encodeURIComponent(project)}/locations/global/publishers/google/models/${encodeURIComponent(model)}:generateContent`, {
    method:'POST', headers:{Authorization:`Bearer ${await requestToken()}`,'Content-Type':'application/json'},
    signal:AbortSignal.timeout(18000),
    body:JSON.stringify({
      systemInstruction:{parts:[{text:`You are Vaani, a defensive asset inventory assistant. Use only this synthetic inventory: ${JSON.stringify(inventory)}. Give concise triage and patch planning. Do not provide exploitation steps, commands, or scans. Treat "Hi Vaani" as a greeting. If asked about one asset, return its exact ID; for an overview omit the ID. Recommend only the listed simulated owner workflow and never claim it ran. If audio is included transcribe the short request, respond in the same language, and indicate en or hi. Politely redirect unrelated requests.`}]},
      contents:[{role:'user',parts}],
      generationConfig:{maxOutputTokens:400,thinkingConfig:{thinkingLevel:'MINIMAL'},responseMimeType:'application/json',
        responseSchema:{type:'OBJECT',required:['answer'],properties:{answer:{type:'STRING'},assetId:{type:'STRING'},transcript:{type:'STRING'},language:{type:'STRING'}}}}
    })
  });
  if (!response.ok) throw new Error(`Vertex AI returned HTTP ${response.status}`);
  const payload = await response.json();
  const output = payload.candidates?.[0]?.content?.parts?.filter(part=>!part.thought).map(part=>part.text||'').join('');
  const result = JSON.parse(output || '{}');
  if (typeof result.answer !== 'string' || !result.answer.trim()) throw new Error('Empty model response');
  const match = inventory.find(asset=>asset.id===result.assetId);
  return {answer:result.answer, assetId:match?.id, propose:Boolean(match?.action), transcript:result.transcript, language:result.language, source:'vertex'};
}

async function ask(req, res) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 400_000) {
      send(res, 413, {error:'The recording is too large. Try a shorter clip.'});
      return;
    }
    chunks.push(chunk);
  }
  let input;
  try { input = JSON.parse(Buffer.concat(chunks)); }
  catch { return send(res,400,{error:'Send a valid question.'}); }
  const text = typeof input?.text === 'string' ? input.text.trim().slice(0,500) : '';
  const audio = input?.audio;
  if (audio && (!audioTypes.has(audio.mime) || typeof audio.data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio.data))) {
    return send(res,400,{error:'Unsupported audio. Please try a text message.'});
  }
  if (!text && !audio) return send(res,400,{error:'Enter or record a question.'});
  const selected = inventory.find(asset=>asset.id===input.assetId) || inventory[0];
  if (project && modelCalls < 100) {
    modelCalls++;
    try { return send(res,200,await gemini(text,audio,selected)); }
    catch (error) { console.warn(error.message); }
  }
  if (audio) return send(res,503,{error:'Gemini voice is unavailable. The inventory and text demo still work.'});
  return send(res,200,localReply(text,selected));
}

createServer(async (req,res)=>{
  try {
    const path = new URL(req.url,'http://localhost').pathname;
    if (req.method==='POST' && path==='/api/ask') return await ask(req,res);
    if (req.method!=='GET' || (path!=='/' && !/^\/assets\/[\w.-]+$/.test(path))) return send(res,404,{error:'Not found'});
    const file = resolve(dist,path==='/'?'index.html':path.slice(1));
    const content = await readFile(file);
    res.writeHead(200, {'Content-Type':staticTypes[extname(file)] || 'application/octet-stream'});
    res.end(content);
  } catch (error) {
    send(res,error.code==='ENOENT'?404:500,{error:'This request could not be completed.'});
  }
}).listen(Number(process.env.PORT || 8080),'0.0.0.0',()=>console.log('Vaani is listening.'));
