// Practice opponent for local testing. It joins like any client, sees only the snapshots the
// server broadcasts, and sends ordinary inputs, so every hit is still judged by the server.
//
//   npm run bot                     # normal difficulty
//   npm run bot -- --level=easy     # easy | normal | hard
import { Client, type Room } from '@colyseus/sdk';
import { PRACTICE_BOT_PROFILE, type Snapshot } from '@deathmatch/shared';
import { Brain, LEVELS, type Level } from './practice-bot/brain.js';

const SERVER_URL = process.env.GAME_SERVER_URL || 'http://127.0.0.1:2567';
const DECISION_MS = 50;
const RESULT_PAUSE_MS = 3000;
const levelArg = process.argv.find((arg) => arg.startsWith('--level='))?.slice('--level='.length);
const levelName: Level = levelArg && levelArg in LEVELS ? (levelArg as Level) : 'normal';
const level = LEVELS[levelName];
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (message: string) =>
  console.log(`[연습봇 ${new Date().toLocaleTimeString('ko-KR')}] ${message}`);

async function waitForServer(): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      if ((await fetch(`${SERVER_URL}/health`)).ok) return;
    } catch {
      // still booting
    }
    if (attempt === 0) log(`게임 서버(${SERVER_URL})를 기다리는 중…`);
    await sleep(1000);
  }
}

async function playOneMatch(client: Client): Promise<void> {
  await waitForServer();
  const room: Room = await client.joinOrCreate('duel', {
    guestId: PRACTICE_BOT_PROFILE.guestId,
    nickname: PRACTICE_BOT_PROFILE.nickname,
  });
  const brain = new Brain(level);
  let latest: Snapshot | null = null;
  let sequence = 0;
  let announced = '';
  const finished = new Promise<void>((resolve) => {
    room.onMessage<Snapshot>('snapshot', (snapshot) => {
      latest = snapshot;
      const me = snapshot.players.find((p) => p.id === room.sessionId);
      const rival = snapshot.players.find((p) => p.id !== room.sessionId);
      const state = `${snapshot.phase}:${rival?.nickname ?? ''}`;
      if (state !== announced) {
        announced = state;
        if (snapshot.phase === 'waiting')
          log('상대를 기다리는 중입니다. 브라우저에서 대전 찾기를 누르세요.');
        if (snapshot.phase === 'countdown')
          log(`${rival?.nickname ?? '상대'}와(과) 대전을 시작합니다.`);
        if (snapshot.phase === 'finished') {
          const winner = snapshot.result?.winnerId;
          const outcome =
            winner === null ? '무승부' : winner === me?.id ? '연습봇 승리' : '연습봇 패배';
          log(`경기 종료 · ${outcome} (${snapshot.result?.reason})`);
          resolve();
        }
      }
    });
    room.onLeave(() => resolve());
  });
  room.onMessage('welcome', () => undefined);
  room.onMessage('stats', () => undefined);
  room.send('sync');
  room.send('ready');

  const timer = setInterval(() => {
    const snapshot: Snapshot | null = latest;
    if (snapshot?.phase !== 'active') return;
    const me = snapshot.players.find((p) => p.id === room.sessionId);
    const rival = snapshot.players.find((p) => p.id !== room.sessionId);
    if (!me || !rival) return;
    const intent = brain.decide(snapshot, me, rival);
    room.send('input', { seq: sequence++, ...intent });
  }, DECISION_MS);
  try {
    await finished;
    await sleep(RESULT_PAUSE_MS);
  } finally {
    clearInterval(timer);
    await room.leave().catch(() => undefined);
  }
}

log(`난이도 ${levelName}로 시작합니다. 끝내려면 Ctrl+C를 누르세요.`);
const client = new Client(SERVER_URL);
for (;;) {
  try {
    await playOneMatch(client);
  } catch (error) {
    // Typically the dev server restarting, or the previous room still holding the bot's seat.
    log(`다시 접속합니다: ${error instanceof Error ? error.message : String(error)}`);
    await sleep(2000);
  }
}
