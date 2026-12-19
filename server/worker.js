// Cloudflare Worker: fixes Kuwaiti-dialect transcripts via Perplexity API.
// Secrets (set in Cloudflare, never here): PPLX_KEY, APP_PASSWORD. Optional vars: MODEL, API_URL (e.g. https://api.perplexity.ai/chat/completions with MODEL=sonar).
const O='https://missmaisayedwork-sys.github.io';
const API='https://api.perplexity.ai/orchestrator/v1/chat/completions';
const SYS='You proofread Arabic text auto-transcribed from Kuwaiti dialect speech. Fix spelling, punctuation and split joined words. Restore common Kuwaiti spellings of words the transcriber wrote in MSA or misheard (e.g. shlon, wayed, halhin, abi, laish, shino, bacher). Keep it in Kuwaiti dialect: do not translate to MSA, do not add or remove ideas, do not explain. Reply with the corrected Arabic text only.';
const H={'Access-Control-Allow-Origin':O,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, X-App-Pass'};
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{...H,'Content-Type':'application/json'}});
export default{async fetch(q,env){
if(q.method==='OPTIONS')return new Response(null,{headers:H});
if(q.method!=='POST')return J({ok:true});
if(!env.PPLX_KEY||!env.APP_PASSWORD)return J({error:'server missing PPLX_KEY or APP_PASSWORD'},500);
if(q.headers.get('X-App-Pass')!==env.APP_PASSWORD)return J({error:'wrong password'},401);
let t='';try{t=String((await q.json()).text||'').trim()}catch(e){}
if(!t||t.length>6000)return J({error:'empty or too long'},400);
const m=env.MODEL||'anthropic/claude-haiku-5-5';
const r=await fetch(env.API_URL||API,{method:'POST',headers:{Authorization:'Bearer '+env.PPLX_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:m,max_tokens:2048,temperature:0.2,messages:[{role:'system',content:SYS},{role:'user',content:t}]})});
const d=await r.json().catch(()=>({}));
const out=d.choices&&d.choices[0]&&d.choices[0].message&&d.choices[0].message.content;
if(!r.ok||!out)return J({error:(d.error&&d.error.message)||('Perplexity error '+r.status)},502);
return J({text:out.trim(),model:m});
}};
