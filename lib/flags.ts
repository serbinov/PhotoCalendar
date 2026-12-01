export const flags = {
  paymentsEnabled: process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === 'true',
  hiResEnabled: process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === 'true',
  fsAccessEnabled: true,
  autoComposeEnabled: true,
} as const;

export type FeatureFlag = keyof typeof flags;

export function isFeatureEnabled(flag: FeatureFlag): boolean {
  return flags[flag];
}
