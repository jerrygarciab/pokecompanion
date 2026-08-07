/**
 * Feature flag system: loads configuration based on APP_ENV environment variable.
 * Recognizes three valid presets: "personal", "friends", "public".
 * Falls back to "personal" with a warning for invalid/missing values.
 */

export type AppEnv = 'personal' | 'friends' | 'public';

export interface FeatureConfig {
  allowSignups: boolean;
  maxUsersAllowed: number;
  requireEmailVerification: boolean;
  enable2FA: boolean;
  enableRateLimitPerUser: boolean;
  enableAbuseDetection: boolean;
  enableAuditLog: boolean;
  enableTeamSharing: boolean;
  enableBattleHistory: boolean;
  enableOfflineMode: boolean;
  aiRequestsPerMinute: number;
  aiRequestsPerDay: number;
}

const VALID_ENVS: AppEnv[] = ['personal', 'friends', 'public'];

export const PRESETS: Record<AppEnv, FeatureConfig> = {
  personal: {
    allowSignups: true,
    maxUsersAllowed: 1,
    requireEmailVerification: false,
    enable2FA: false,
    enableRateLimitPerUser: false,
    enableAbuseDetection: false,
    enableAuditLog: false,
    enableTeamSharing: false,
    enableBattleHistory: true,
    enableOfflineMode: true,
    aiRequestsPerMinute: 20,
    aiRequestsPerDay: 500,
  },
  friends: {
    allowSignups: true,
    maxUsersAllowed: 20,
    requireEmailVerification: true,
    enable2FA: false,
    enableRateLimitPerUser: true,
    enableAbuseDetection: false,
    enableAuditLog: false,
    enableTeamSharing: true,
    enableBattleHistory: true,
    enableOfflineMode: true,
    aiRequestsPerMinute: 10,
    aiRequestsPerDay: 200,
  },
  public: {
    allowSignups: true,
    maxUsersAllowed: 10000,
    requireEmailVerification: true,
    enable2FA: true,
    enableRateLimitPerUser: true,
    enableAbuseDetection: true,
    enableAuditLog: true,
    enableTeamSharing: true,
    enableBattleHistory: true,
    enableOfflineMode: true,
    aiRequestsPerMinute: 5,
    aiRequestsPerDay: 100,
  },
};

export function loadFeatures(): FeatureConfig {
  const env = process.env.APP_ENV;
  if (!env || !VALID_ENVS.includes(env as AppEnv)) {
    console.warn(`Invalid APP_ENV "${env ?? ''}", defaulting to "personal"`);
    return PRESETS.personal;
  }
  return PRESETS[env as AppEnv];
}

export const features: FeatureConfig = loadFeatures();
