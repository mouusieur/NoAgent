// Limiteurs de débit : fenêtre glissante par minute (RPM) et compteur journalier (RPD).

export class RateWindow {
  private stamps: number[] = []
  constructor(
    private readonly perMinute: number,
    private readonly now: () => number = Date.now
  ) {}

  /** Millisecondes à attendre avant de pouvoir émettre une requête (0 = immédiat). */
  waitMs(): number {
    if (!Number.isFinite(this.perMinute) || this.perMinute <= 0) return 0
    const t = this.now()
    this.stamps = this.stamps.filter((s) => t - s < 60_000)
    if (this.stamps.length < this.perMinute) return 0
    return this.stamps[0] + 60_000 - t
  }

  record(): void {
    this.stamps.push(this.now())
  }
}

export interface DailyUsage {
  day: string
  count: number
}

export class DailyCounter {
  private usage: DailyUsage
  constructor(
    private readonly limit: number | undefined,
    initial: DailyUsage | undefined,
    private readonly today: () => string = () => new Date().toISOString().slice(0, 10)
  ) {
    this.usage = initial && initial.day === this.today() ? initial : { day: this.today(), count: 0 }
  }

  get count(): number {
    this.rollover()
    return this.usage.count
  }

  /** Vrai si une requête supplémentaire est autorisée aujourd'hui. */
  allowed(): boolean {
    this.rollover()
    return this.limit === undefined || this.usage.count < this.limit
  }

  record(): void {
    this.rollover()
    this.usage.count += 1
  }

  snapshot(): DailyUsage {
    this.rollover()
    return { ...this.usage }
  }

  private rollover(): void {
    const day = this.today()
    if (this.usage.day !== day) this.usage = { day, count: 0 }
  }
}
