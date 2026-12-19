// Cloudflare Worker: fixes Kuwaiti-dialect transcripts via Perplexity API.
// POST / {text} -> AI spelling fix. POST /asr (raw audio body) -> Groq Whisper transcription.
// Secrets (set in Cloudflare, never here): PPLX_KEY, APP_PASSWORD, GROQ_KEY. Optional vars: MODEL, API_URL (e.g. https://api.perplexity.ai/chat/completions with MODEL=sonar).
const O='https://missmaisayedwork-sys.github.io';
const API='https://api.perplexity.ai/orchestrator/v1/chat/completions';
const SYS='You proofread Arabic text auto-transcribed from Kuwaiti dialect speech. Fix spelling, punctuation and split joined words. Restore common Kuwaiti spellings of words the transcriber wrote in MSA or misheard (e.g. shlon, wayed, halhin, abi, laish, shino, bacher). Keep it in Kuwaiti dialect: do not translate to MSA, do not add or remove ideas, do not explain. Reply with the corrected Arabic text only.';
const DS='Identify the Arabic dialect of this text transcribed from speech. Reply with exactly one English word from: Kuwaiti, Saudi, Emirati, Qatari, Bahraini, Omani, Iraqi, Egyptian, Levantine, Sudanese, Yemeni, Maghrebi, Gulf, MSA, Mixed.';
const H={'Access-Control-Allow-Origin':O,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, X-App-Pass, X-Ext'};
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{...H,'Content-Type':'application/json'}});
export default{async fetch(q,env){
if(q.method==='OPTIONS')return new Response(null,{headers:H});
if(q.method!=='POST')return J({ok:true});
if(!env.APP_PASSWORD)return J({error:'server missing APP_PASSWORD'},500);
if(q.headers.get('X-App-Pass')!==env.APP_PASSWORD)return J({error:'wrong password'},401);
if(new URL(q.url).pathname==='/asr')return asr(q,env);
if(!env.PPLX_KEY)return J({error:'server missing PPLX_KEY'},500);
let t='',k='';try{const b=await q.json();t=String(b.text||'').trim();k=b.task||''}catch(e){}
if(!t||t.length>6000)return J({error:'empty or too long'},400);
const m=env.MODEL||'google/gemini-3.8-flash';
const r=await fetch(env.API_URL||API,{method:'POST',headers:{Authorization:'Bearer '+env.PPLX_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:m,max_tokens:2048,temperature:0.2,messages:[{role:'system',content:k==='dialect'?DS:SYS},{role:'user',content:t}]})});
const d=await r.json().catch(()=>({}));
const out=d.choices&&d.choices[0]&&d.choices[0].message&&d.choices[0].message.content;
if(!r.ok||!out)return J({error:(d.error&&d.error.message)||('Perplexity error '+r.status)},502);
return J({text:out.trim(),model:m});
}};
async function asr(q,env){
if(!env.GROQ_KEY)return J({error:'server missing GROQ_KEY'},500);
const b=await q.blob();if(!b.size||b.size>25e6)return J({error:'file empty or over 25MB'},400);
const x=(q.headers.get('X-Ext')||'webm').replace(/[^a-z0-9]/g,'');
const f=new FormData();f.append('file',b,'audio.'+x);f.append('model',env.ASR_MODEL||'whisper-large-v3');f.append('language','ar');f.append('response_format','verbose_json');f.append('temperature','0');f.append('prompt',env.ASR_PROMPT||'لهجة كويتية');
const r=await fetch('https://api.groq.com/openai/v1/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+env.GROQ_KEY},body:f});
const d=await r.json().catch(()=>({}));
if(!r.ok)return J({error:(d.error&&d.error.message)||('Groq error '+r.status)},502);
const g=(d.segments||[]).filter(s=>!(s.no_speech_prob>0.9)).map(s=>({start:s.start,end:s.end,text:s.text}));
return J({text:g.length?g.map(s=>s.text).join(' ').trim():(d.text||'').trim(),segments:g});
}
