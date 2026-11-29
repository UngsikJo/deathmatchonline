import type { PlayerStats } from './protocol.js';

/**
 * Made-up accounts for local testing. The dev server preloads their records into its
 * in-memory store whenever guest mode is on; they never reach a real database.
 */
export interface DevProfile {
  key: string;
  guestId: string;
  nickname: string;
  description: string;
  stats: PlayerStats;
}

export const DEV_PROFILES: readonly DevProfile[] = [
  {
    key: 'veteran',
    guestId: '00000000-0000-4000-8000-00000000d001',
    nickname: '연승왕',
    description: '7연승 진행 중, 최고 12연승',
    stats: { currentStreak: 7, bestStreak: 12, wins: 48, losses: 19, draws: 3 },
  },
  {
    key: 'comeback',
    guestId: '00000000-0000-4000-8000-00000000d002',
    nickname: '재도전',
    description: '연승이 끊긴 고수, 최고 9연승',
    stats: { currentStreak: 0, bestStreak: 9, wins: 31, losses: 24, draws: 2 },
  },
  {
    key: 'rookie',
    guestId: '00000000-0000-4000-8000-00000000d003',
    nickname: '새내기',
    description: '첫 승을 거둔 신규 사용자',
    stats: { currentStreak: 1, bestStreak: 1, wins: 1, losses: 2, draws: 0 },
  },
];

/** The practice bot's own account, kept apart from the profiles a person can pick. */
export const PRACTICE_BOT_PROFILE: DevProfile = {
  key: 'bot',
  guestId: '00000000-0000-4000-8000-00000000b071',
  nickname: '연습봇',
  description: '자동으로 대전하는 연습 상대',
  stats: { currentStreak: 0, bestStreak: 3, wins: 20, losses: 41, draws: 1 },
};
