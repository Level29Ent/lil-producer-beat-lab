export interface Challenge { a: number; b: number; }
export class ParentGate {
  unlocked = false;
  challenge: Challenge = { a: 9, b: 6 };
  private random: () => number;
  constructor(random: () => number = Math.random) { this.random = random; this.renew(); }
  renew(): Challenge {
    const a = 6 + Math.floor(this.random() * 7);
    const b = 6 + Math.floor(this.random() * 7);
    this.challenge = { a, b };
    return this.challenge;
  }
  submit(answer: string): boolean {
    const clean = answer.trim();
    if (/^\d+$/.test(clean) && Number(clean) === this.challenge.a * this.challenge.b) {
      this.unlocked = true;
      return true;
    }
    this.unlocked = false;
    this.renew();
    return false;
  }
  lock(): void { this.unlocked = false; this.renew(); }
}

export const PUBLISHER = {
  name: 'Level 29 Entertainment',
  location: 'Houston, TX',
  email: 'admin@level29ent.com',
  website: 'https://level29ent.com',
  beta: 'https://level29ent.com/beta',
};
