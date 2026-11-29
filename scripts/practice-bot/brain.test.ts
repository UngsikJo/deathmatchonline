import { describe, expect, it } from 'vitest';
import { RULES, Simulation, type SkillKey } from '@deathmatch/shared';
import { Brain, LEVELS, type LevelSettings } from './brain.js';

/** Bot b against a scripted attacker a, on the real server rules. */
function arena(aX: number, bX: number) {
  const game = new Simulation();
  game.addPlayer('a', '공격자');
  game.addPlayer('b', '연습봇');
  game.ready('a');
  game.ready('b');
  for (let i = 0; i < 91; i++) game.step();
  Object.assign(game.players.get('a')!, { x: aX });
  Object.assign(game.players.get('b')!, { x: bX });
  return game;
}

/** Runs the bot at its real 50ms decision rate (every second 33ms tick, so a little slower). */
function play(game: Simulation, brain: Brain, attack: SkillKey, ms: number) {
  let seq = 0;
  game.input('a', { seq: 0, x: 0, y: 0, skill: attack });
  for (let tick = 0; tick < Math.ceil(ms / RULES.tickMs); tick++) {
    if (tick % 2 === 0) {
      const snapshot = game.snapshot();
      const me = snapshot.players.find((p) => p.id === 'b')!;
      const rival = snapshot.players.find((p) => p.id === 'a')!;
      game.input('b', { seq: seq++, ...brain.decide(snapshot, me, rival) });
    }
    game.step();
  }
  return game.players.get('b')!.hp;
}

/** Always notices, never attacks or wanders, so only the dodging logic is exercised. */
const alert = (level: LevelSettings) =>
  new Brain({ ...level, dodgeChance: 1, aggression: 0 }, () => 0.99);

describe('practice bot dodging on the real rules', () => {
  for (const [name, level] of Object.entries(LEVELS)) {
    it(`${name}: jumps a mid bolt and ducks a high bolt fired from range`, () => {
      expect(play(arena(200, 600), alert(level), 'S', 1500)).toBe(100);
      expect(play(arena(200, 600), alert(level), 'W', 1500)).toBe(100);
    });
    it(`${name}: jumps over a telegraphed finisher`, () => {
      expect(play(arena(400, 650), alert(level), 'R', 1500)).toBe(100);
    });
  }
  it('gets hit when it fails to notice, so the checks above are meaningful', () => {
    const oblivious = new Brain({ ...LEVELS.hard, dodgeChance: 0, aggression: 0 }, () => 0.99);
    expect(play(arena(200, 600), oblivious, 'S', 1500)).toBeLessThan(100);
    expect(play(arena(400, 650), oblivious, 'R', 1500)).toBeLessThan(100);
  });
});
