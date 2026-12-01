// 방명록 처리(저장소는 밖에서 넣어 줌 → Netlify Blobs 또는 시험용 메모리 저장소)
// 하객은 로그인 없이 이름·비밀번호·메시지를 남기고, 같은 비밀번호로 자기 글을 지울 수 있다.
// ADMIN_PW(넷플리파이 환경변수, 선택)를 넣으면 신랑·신부가 그 비밀번호로 어떤 글이든 지울 수 있다.
import { createHash, randomBytes } from 'node:crypto';

const MAX_NAME = 20, MAX_MSG = 300, MAX_LIST = 300;
const hash = (salt, pw) => createHash('sha256').update(salt + ':' + pw).digest('hex');
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);

export async function handle(req, store, adminPw = '') {
  const method = req.method.toUpperCase();

  if (method === 'GET') {
    const { blobs } = await store.list({ prefix: 'e/' });
    const keys = blobs.map(b => b.key).sort().reverse().slice(0, MAX_LIST);   // 키가 시간순 → 최신 글 먼저
    const items = [];
    for (const key of keys) {
      const v = await store.get(key, { type: 'json' });
      if (v) items.push({ id: key.slice(2), name: v.name, msg: v.msg, at: v.at });
    }
    return json({ items });
  }

  let body;
  try { body = await req.json(); } catch { return json({ error: '잘못된 요청이에요' }, 400); }

  if (method === 'POST') {
    if (body.website) return json({ ok: true });                 // 스팸 봇용 숨은 칸에 값이 있으면 저장하지 않음
    const name = clean(body.name, MAX_NAME), msg = clean(body.msg, MAX_MSG), pw = String(body.pw ?? '');
    if (!name) return json({ error: '이름을 적어 주세요' }, 400);
    if (!msg) return json({ error: '축하 메시지를 적어 주세요' }, 400);
    if (pw.length < 4 || pw.length > 20) return json({ error: '비밀번호는 4~20자로 적어 주세요' }, 400);
    const at = new Date().toISOString();
    const id = Date.now().toString(36).padStart(9, '0') + '-' + randomBytes(4).toString('hex');
    const salt = randomBytes(8).toString('hex');
    await store.setJSON('e/' + id, { name, msg, at, salt, pw: hash(salt, pw) });
    return json({ item: { id, name, msg, at } }, 201);
  }

  if (method === 'DELETE') {
    const id = String(body.id ?? ''), pw = String(body.pw ?? '');
    if (!/^[0-9a-z]+-[0-9a-f]+$/.test(id)) return json({ error: '잘못된 요청이에요' }, 400);
    const v = await store.get('e/' + id, { type: 'json' });
    if (!v) return json({ error: '이미 지워진 글이에요' }, 404);
    const ok = (adminPw && pw === adminPw) || hash(v.salt, pw) === v.pw;
    if (!ok) return json({ error: '비밀번호가 맞지 않아요' }, 403);
    await store.delete('e/' + id);
    return json({ ok: true });
  }

  return json({ error: '지원하지 않는 요청이에요' }, 405);
}
