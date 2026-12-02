import type { IsoTimestamp } from '@inkforge/core';
import type { IClock } from '@inkforge/ports';

export class ManualClock implements IClock {
  private epochMs: number;

  constructor(initialIso = '2026-12-02T10:00:00.000Z') {
    this.epochMs = Date.parse(initialIso);
  }

  now(): IsoTimestamp {
    return new Date(this.epochMs).toISOString() as IsoTimestamp;
  }

  advanceMinutes(minutes: number): IsoTimestamp {
    this.epochMs += minutes * 60_000;
    return this.now();
  }
}
