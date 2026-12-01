// 방명록 API — 주소 /api/guestbook (넷플리파이 함수 + 넷플리파이 블롭 저장소, 별도 가입·로그인 없음)
import { getStore } from '@netlify/blobs';
import { handle } from '../gb_core.mjs';

export default async (req) => {
  const store = getStore({ name: 'guestbook', consistency: 'strong' });
  return handle(req, store, process.env.ADMIN_PW || '');
};

export const config = { path: '/api/guestbook' };
