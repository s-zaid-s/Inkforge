import { describe, expect, it } from 'vitest';
import { runMultiAuthorNovelSimulation } from './simulator.js';

describe('Multi-Author Novel Simulation', () => {
  it('completes a 6-chapter collaborative book with branch protection, reviews, auto-resolved issues, and forks offline', async () => {
    const summary = await runMultiAuthorNovelSimulation(6);
    expect(summary.mergedProposals).toBe(6);
    expect(summary.resolvedIssues).toBe(6);
    expect(summary.totalWordCount).toBeGreaterThan(80);
    expect(summary.forkCount).toBe(1);
  });
});
