const paymentsEnabled = process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === 'true';

export const flags = {
  paymentsEnabled,
  hiResEnabled: paymentsEnabled,
  fsAccessEnabled: true,
  autoComposeEnabled: true,
} as const;

export type FeatureFlag = keyof typeof flags;

export function isFeatureEnabled(flag: FeatureFlag): boolean {
  return flags[flag];
}
