const paymentsEnabled = process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === 'true';

/** Opens the paid files without payment while testing; set in .env.local only. */
const testDownloads = process.env.NEXT_PUBLIC_TEST_DOWNLOADS === 'true';

export const flags = {
  testDownloads,
  paymentsEnabled,
  hiResEnabled: paymentsEnabled,
  fsAccessEnabled: true,
  autoComposeEnabled: true,
} as const;

export type FeatureFlag = keyof typeof flags;

export function isFeatureEnabled(flag: FeatureFlag): boolean {
  return flags[flag];
}
