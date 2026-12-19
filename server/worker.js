// خادم صغير (Cloudflare Worker) يصحح كتابة النص الكويتي عبر Perplexity API.
// المفاتيح لا تُكتب هنا: تُضاف في Cloudflare كـ Secrets:
//   PPLX_KEY      مفتاح Perplexity API
//   APP_PASSWORD  نفس كلمة مرور الموقع
// اختياري: MODEL (الافتراضي anthropic/claude-haiku-5-5)

const ORIGIN = 'https://missmaisayedwork-sys.github.io';
const API = 'https://api.perplexity.ai/orchestrator/v1/chat/completions';

const SYSTEM = `أنت مدقق لغوي متخصص في اللهجة الكويتية. ستصلك جملة أو فقرة مفرّغة آلياً من تسجيل صوتي بالكويتي، وقد تحتوي أخطاء في الإملاء أو كلمات فُهمت خطأ أو كُتبت بالفصحى.
المطلوب:
- صحّح الإملاء وعلامات الترقيم، وافصل الكلمات الملتصقة.
- أعد الكلمات إلى نطقها وكتابتها الكويتية الشائعة (مثل: شلون، وايد، هالحين، أبي، ليش، شنو، باجر، يالله).
- إذا كانت كلمة واضحة الخطأ بسبب التفريغ الآلي، استبدلها بالكلمة الكويتية الأقرب صوتاً ومعنى.
- لا تترجم إلى الفصحى، ولا تضف أو تحذف أفكاراً، ولا تشرح.
أعد النص المصحح فقط، بدون أي مقدمة أو تعليق.`;

const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-App-Pass',
  'Access-Control-Max-Age': '86400',
};
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method === 'GET') return json({ ok: true, service: 'kuwaiti-fix' });
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    if (!env.PPLX_KEY || !env.APP_PASSWORD) return json({ error: 'الخادم غير مكتمل: أضيفي PPLX_KEY و APP_PASSWORD' }, 500);
    if (req.headers.get('X-App-Pass') !== env.APP_PASSWORD) return json({ error: 'كلمة المرور غير صحيحة' }, 401);

    let text = '';
    try { text = String((await req.json()).text || '').trim(); } catch { return json({ error: 'bad json' }, 400); }
    if (!text) return json({ error: 'لا يوجد نص' }, 400);
    if (text.length > 6000) return json({ error: 'النص طويل جداً' }, 413);

    const r = await fetch(API, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.PPLX_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: env.MODEL || 'anthropic/claude-haiku-5-5',
        max_tokens: 2048,
        temperature: 0.2,
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }],
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: data?.error?.message || `Perplexity error ${r.status}` }, 502);
    const out = data?.choices?.[0]?.message?.content?.trim();
    if (!out) return json({ error: 'رد فارغ' }, 502);
    return json({ text: out, model: data.model || env.MODEL || 'anthropic/claude-haiku-5-5' });
  },
};
