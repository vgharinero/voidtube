import { describe, expect, it } from 'vitest';
import { DEMO_SAMPLES, findDemoSample } from '@/lib/demo-samples';

describe('demo-samples', () => {
  it('exposes Creative Commons Blender sample entries with local WebP timelines', () => {
    expect(DEMO_SAMPLES.length).toBeGreaterThanOrEqual(3);
    for (const sample of DEMO_SAMPLES) {
      expect(sample.timeline).toMatch(/\/demo\/[a-zA-Z0-9_-]{11}\.webp$/);
      expect(sample.duration).toBeGreaterThan(0);
    }
  });

  it('matches samples by video ID, URL, or title keywords', () => {
    expect(findDemoSample('https://www.youtube.com/watch?v=R6MlUcmOul8')).toMatchObject({
      exactMatch: true,
      sample: { videoId: 'R6MlUcmOul8' },
    });

    expect(findDemoSample('elephants dream')).toMatchObject({
      exactMatch: true,
      sample: { videoId: 'TLkA0RELQ1g' },
    });
  });

  it('falls back to the default sample with exactMatch: false for arbitrary queries', () => {
    const result = findDemoSample('some arbitrary search query');
    expect(result.exactMatch).toBe(false);
    expect(result.sample.videoId).toBe(DEMO_SAMPLES[0]!.videoId);
  });
});
