import { afterEach, describe, expect, it, vi } from 'vitest';

let navigateToMock: ReturnType<typeof vi.fn>;

vi.mock('@devvit/web/client', () => {
  navigateToMock = vi.fn();

  return {
    navigateTo: navigateToMock,
    context: {
      username: 'test-user',
    },
  };
});

vi.mock('./trpc', () => ({
  trpc: {
    dashboard: {
      get: {
        query: vi.fn(async () => ({
          subredditName: 'testsub',
          username: 'test-user',
          generatedAt: new Date('2026-05-21T00:00:00.000Z').toISOString(),
          rules: [
            { label: 'Spam', value: 'spam' },
            { label: 'Off-topic', value: 'off_topic' },
          ],
          thresholds: {
            finalWarningThreshold: 2,
            tempBanThreshold: 3,
            longBanThreshold: 4,
          },
          totals: {
            violations: 0,
            users: 0,
            rules: 0,
          },
          recent: [],
          topUsers: [],
          topRules: [],
        })),
      },
    },
  },
}));

afterEach(() => {
  navigateToMock?.mockReset();
});

describe('RuleLadder dashboard', () => {
  it('clicking the Docs button calls navigateTo(...)', async () => {
    document.body.innerHTML = '<div id="root"></div>';

    await import('./splash');
    await new Promise((r) => setTimeout(r, 0));

    const docsButton = Array.from(document.querySelectorAll('button')).find(
      (button) => /docs/i.test(button.textContent ?? '')
    );
    expect(docsButton).toBeTruthy();

    docsButton!.click();

    expect(navigateToMock).toHaveBeenCalledTimes(1);
    expect(navigateToMock).toHaveBeenCalledWith(
      'https://developers.reddit.com/docs/capabilities/client/menu-actions'
    );
  });
});
