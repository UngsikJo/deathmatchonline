import {
  PROJECTILES,
  RULES,
  type PlayerSnapshot,
  type SkillKey,
  type Snapshot,
} from '@deathmatch/shared';

export interface LevelSettings {
  /** Delay between first seeing a threat and acting on it, in simulation ms. */
  reactionMs: number;
  /** Chance that a given threat is noticed at all. */
  dodgeChance: number;
  /** Multiplier on how eagerly it attacks. */
  aggression: number;
}

export const LEVELS = {
  easy: { reactionMs: 300, dodgeChance: 0.25, aggression: 0.5 },
  normal: { reactionMs: 230, dodgeChance: 0.5, aggression: 1 },
  hard: { reactionMs: 130, dodgeChance: 0.8, aggression: 1.4 },
} as const satisfies Record<string, LevelSettings>;
export type Level = keyof typeof LEVELS;

export interface Intent {
  x: number;
  y: number;
  skill?: SkillKey;
}

/** Projectiles are tracked from this far out so the reaction delay still leaves time to act. */
const NOTICE_RANGE = 460;
/** Leave the ground this close to impact, so the bot is still airborne when the bolt arrives. */
const JUMP_LEAD_SECONDS = 0.35;

/** One opinion about a threat: noticed when, and whether this bot will try to avoid it. */
interface Reaction {
  seenAt: number;
  dodge: boolean;
}

/** Picks the practice bot's next input from a snapshot, the same view a player's client gets. */
export class Brain {
  private reactions = new Map<string, Reaction>();
  private plan: { until: number; intent: Intent } | null = null;

  constructor(
    private readonly level: LevelSettings,
    private readonly random: () => number = Math.random,
  ) {}

  decide(snapshot: Snapshot, me: PlayerSnapshot, rival: PlayerSnapshot): Intent {
    const now = snapshot.time;
    const dx = rival.x - me.x;
    const distance = Math.abs(dx);
    const toward = Math.sign(dx) || me.facing;
    const ready = (key: SkillKey) => now >= me.cooldowns[key];
    const chance = (p: number) => this.random() < p * this.level.aggression;

    const dodge = this.dodge(snapshot, me, rival, distance, toward);
    if (dodge) return dodge;
    // Finish a short committed plan (a pause, a retreat, a jump-in) before thinking again.
    if (this.plan && now < this.plan.until) return { ...this.plan.intent };
    this.plan = null;

    if (distance <= 125) {
      // A goes over a crouching rival, so switch to the low shockwave or the mid bolt.
      if (rival.crouching && ready('E') && chance(0.35)) return { x: 0, y: 0, skill: 'E' };
      if (rival.crouching && ready('S') && chance(0.25)) return { x: 0, y: 0, skill: 'S' };
      if (!rival.crouching && ready('A') && chance(0.3)) return { x: 0, y: 0, skill: 'A' };
      if (ready('Q') && chance(0.04)) return { x: 0, y: 0, skill: 'Q' };
      if (ready('E') && chance(0.06)) return { x: 0, y: 0, skill: 'E' };
      if (me.hp < 50 && ready('F') && rival.cast && chance(0.5)) return { x: 0, y: 0, skill: 'F' };
      if (this.random() < 0.05) return this.commit(now, 350, { x: -toward, y: 0 });
      return { x: 0, y: 0 };
    }
    if (distance > 260 && ready('S') && chance(0.05)) return { x: 0, y: 0, skill: 'S' };
    if (distance > 160 && distance < 300 && ready('R') && chance(0.012))
      return { x: 0, y: 0, skill: 'R' };
    if (distance > 140 && distance < 240 && ready('D') && chance(0.03))
      return { x: toward, y: 0, skill: 'D' };
    if (distance > 150 && distance < 230 && this.random() < 0.012)
      return this.commit(now, 450, { x: toward, y: -1 });
    if (this.random() < 0.02) return this.commit(now, 300, { x: 0, y: 0 });
    return { x: toward, y: 0 };
  }

  /** Avoids telegraphed attacks and incoming projectiles, after a human-like delay. */
  private dodge(
    snapshot: Snapshot,
    me: PlayerSnapshot,
    rival: PlayerSnapshot,
    distance: number,
    toward: number,
  ): Intent | null {
    const now = snapshot.time;
    const cast = rival.cast;
    if (cast && this.noticed(`cast:${cast.key}:${cast.resolveAt}`, now)) {
      const left = cast.resolveAt - now;
      if (cast.key === 'Q' && distance < 160) return { x: -toward, y: 0 };
      if (cast.key === 'E' && distance < 180 && left < 160) return { x: 0, y: -1 };
      if (cast.key === 'R' && distance < 340 && left < 220) return { x: 0, y: -1 };
      if (cast.key === 'A' && distance < 140) return { x: 0, y: 1 };
    }
    for (const projectile of snapshot.projectiles) {
      if (projectile.ownerId === me.id) continue;
      const { speed, height, radius } = PROJECTILES[projectile.key];
      const reach = RULES.halfWidth + radius;
      const ahead = (me.x - projectile.x) * projectile.direction;
      // Still a threat while it overlaps the body, until it is fully past.
      if (ahead < -reach || ahead - reach > NOTICE_RANGE) continue;
      const gap = Math.max(0, ahead - reach);
      if (!this.noticed(`shot:${projectile.id}`, now)) continue;
      // S flies at chest height and must be jumped; W flies high and is ducked under.
      if (height > RULES.crouchHeight) return { x: 0, y: 1 };
      if (gap / speed < JUMP_LEAD_SECONDS) return { x: 0, y: -1 };
      // Stand still meanwhile; walking in would shorten the time left to jump.
      return { x: 0, y: 0 };
    }
    return null;
  }

  private noticed(threat: string, now: number): boolean {
    let reaction = this.reactions.get(threat);
    if (!reaction) {
      reaction = { seenAt: now, dodge: this.random() < this.level.dodgeChance };
      this.reactions.set(threat, reaction);
      if (this.reactions.size > 64) this.reactions.delete(this.reactions.keys().next().value!);
    }
    return reaction.dodge && now - reaction.seenAt >= this.level.reactionMs;
  }

  private commit(now: number, ms: number, intent: Intent): Intent {
    this.plan = { until: now + ms, intent };
    return { ...intent };
  }
}
