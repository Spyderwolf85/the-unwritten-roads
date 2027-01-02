export const ROOKBACK_RULE = Object.freeze({
  from: 'cub',
  to: 'adult',
  minimumLevel: 16,
  seconds: 9.6,
});
// Stage 1 to 2 only, with the lava river scene. Adolescent to Prime will be a rule of its own.
export const EMBERFIN_PUP_RULE = Object.freeze({
  from: 'pup',
  to: 'adolescent',
  minimumLevel: 10,
  seconds: 12.8,
});

export class Evolution {
  constructor(snapshot = {}, {rule = ROOKBACK_RULE, save = () => {}} = {}) {
    this.rule = rule;
    this.save = save;
    this.attempt = null;
    // Never turn a form this rule does not know into the first one: that would erase a later evolution on the next save.
    if (snapshot.stage !== undefined && ![rule.from, rule.to].includes(snapshot.stage)) throw new Error(`This rule cannot handle the form ${snapshot.stage}`);
    this.level = Number.isSafeInteger(snapshot.level) && snapshot.level > 0 ? snapshot.level : rule.minimumLevel - 1;
    this.stage = snapshot.stage === rule.to ? rule.to : rule.from;
    this.resolvedLevel = Number.isSafeInteger(snapshot.resolvedLevel)
      ? Math.max(0, Math.min(this.level, snapshot.resolvedLevel)) : 0;
  }

  snapshot() {
    return {level: this.level, stage: this.stage, resolvedLevel: this.resolvedLevel};
  }

  get phase() {
    if (this.stage === this.rule.to) return 'evolved';
    if (this.attempt) return 'playing';
    if (this.level >= this.rule.minimumLevel && this.level > this.resolvedLevel) return 'offered';
    return 'waiting';
  }

  levelReached(level) {
    if (!Number.isSafeInteger(level) || level <= this.level) return false;
    this.level = level;
    this.save(this.snapshot());
    return true;
  }

  decline() {
    if (this.phase !== 'offered') return false;
    this.resolvedLevel = this.level;
    this.save(this.snapshot());
    return true;
  }

  begin() {
    if (this.phase !== 'offered') return null;
    const at = this.level;
    const id = Symbol('evolution');
    this.attempt = {id, at, elapsed: 0};
    // A save during the cinematic always holds the original cub with this level still unanswered.
    // If the game closes or crashes here, the same offer is waiting when it opens again.
    this.save(this.snapshot());
    return id;
  }

  // The player chose to stop: that answers this level's offer.
  interrupt(id) {
    if (!this.attempt || this.attempt.id !== id) return false;
    this.resolvedLevel = Math.max(this.resolvedLevel, this.attempt.at);
    this.attempt = null;
    this.save(this.snapshot());
    return true;
  }

  // Something else stopped it, such as a phone call or the app going to the background: the offer stays open.
  suspend(id) {
    if (!this.attempt || this.attempt.id !== id) return false;
    this.attempt = null;
    return true;
  }

  advance(id, elapsed) {
    if (!this.attempt || this.attempt.id !== id ||
        !Number.isFinite(elapsed) || elapsed < this.attempt.elapsed) return false;
    this.attempt.elapsed = elapsed;
    if (elapsed < this.rule.seconds) return false;
    this.attempt = null;
    // Save first: if the save fails he is still a cub, on screen and on disk.
    this.save({...this.snapshot(), stage: this.rule.to});
    this.stage = this.rule.to;
    return true;
  }
}
