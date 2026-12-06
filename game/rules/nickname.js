// Nicknames (user 12-06): the name other players see is a nickname, separate from the login ID, and no two accounts
// share one (case-insensitive). Sign-up asks for a nickname, the 중복 확인 button checks it, and only a free nickname
// lets the account be made. The shop's 닉네임 변경권 changes it later. Shared by the Worker (server/src/accounts.js),
// the local account server (lobby/accounts.mjs) and the sign-up form (lobby/home.js).
import {isMaster} from './masters.js';

export const MASTER_NICKNAME = '아우라';
// Words the game itself prints next to players, and the master's nickname, are never anyone's nickname.
const RESERVED = ['코치님', '코치', '파트너', '상대', '마스터', '운영자', '관리자', 'admin', 'master', MASTER_NICKNAME];
export const NICKNAME_RULE = '닉네임은 한글·영문·숫자·밑줄 2~12자로 입력하세요.';

export const cleanNickname = v => typeof v === 'string' ? v.trim().normalize('NFC') : '';
// null when the nickname may be used, otherwise the reason it may not (before checking who already has it).
export function nicknameProblem(nickname) {
  if (!/^[가-힣a-zA-Z0-9_]{2,12}$/u.test(nickname)) return NICKNAME_RULE;
  const low = nickname.toLowerCase();
  if (low.startsWith('게스트') || RESERVED.some(r => r.toLowerCase() === low)) return '사용할 수 없는 닉네임입니다.';
  return null;
}
// The name shown for an account row {name, nickname}: masters are 아우라 until they pick a nickname of their own.
export const displayName = row => row.nickname || (isMaster(row.name) ? MASTER_NICKNAME : row.name);
