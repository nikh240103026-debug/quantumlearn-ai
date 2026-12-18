/* Shapes shared by the account centre's server loader, API routes and UI. */

export type AccountProfile = {
  full_name: string;
  username: string;
  bio: string;
  city: string;
  institute: string;
  branch: string;
  phone: string;
  learning_goal: string;
  learning_level: string;
  age: string;
  gender: string;
  role: string;
  avatar_url: string;
};

export type NotificationPrefs = {
  question_replies: boolean;
  achievements: boolean;
  course_completion: boolean;
  practice_results: boolean;
  new_challenges: boolean;
  platform_announcements: boolean;
  study_reminders: boolean;
  email_updates: boolean;
};

export type LearningPrefs = {
  daily_goal_minutes: number;
  preferred_difficulty: "adaptive" | "easy" | "medium" | "hard";
  show_completed_lessons: boolean;
};

export type AiPrefs = {
  response_style: "concise" | "balanced" | "detailed";
  show_follow_up_suggestions: boolean;
  language: string;
};

export type PrivacyPrefs = {
  profile_visibility: "private" | "public";
  show_username: boolean;
};

export type AccountSettings = {
  notifications: NotificationPrefs;
  learning: LearningPrefs;
  ai: AiPrefs;
  privacy: PrivacyPrefs;
};

export type SettingsGroup = keyof AccountSettings;

export type AccountSession = {
  id: string;
  current: boolean;
  createdAt: string;
  lastActiveAt: string;
  userAgent: string | null;
  ip: string | null;
  twoFactor: boolean;
};

export type SecurityEvent = {
  id: string;
  event_type: string;
  ip_address: string | null;
  user_agent: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

export type PushDevice = {
  /** A hash of the push token: enough to remove it, useless for sending. */
  id: string;
  platform: "android" | "ios";
  lastSeenAt: string;
};

export type SignInMethod = {
  id: string;
  provider: string;
  email: string | null;
  createdAt: string | null;
  lastUsedAt: string | null;
};

export type AccountOrder = {
  id: string;
  title: string;
  amount_paise: number;
  status: "created" | "paid" | "refunded";
  created_at: string;
  paid_at: string | null;
  access_until: string | null;
};

export type StoredData = { key: string; label: string; count: number };

export type AccountState = {
  user: {
    id: string;
    email: string;
    emailConfirmed: boolean;
    /** A new address waiting for its confirmation link to be opened. */
    pendingEmail: string | null;
    createdAt: string;
    lastSignInAt: string | null;
    hasPassword: boolean;
    termsAcceptedAt: string | null;
    termsVersion: string | null;
  };
  profile: AccountProfile;
  settings: AccountSettings;
  security: {
    twoFactor: boolean;
    recoveryCodes: number;
    passwordChangedAt: string | null;
    /** null when the sessions migration hasn't been run. */
    sessions: AccountSession[] | null;
    methods: SignInMethod[];
    events: SecurityEvent[];
    pushDevices: PushDevice[];
    googleAvailable: boolean;
  };
  billing: {
    paymentsEnabled: boolean;
    plus: boolean;
    plusUntil: string | null;
    /** Premium or Premium Pro, and when it ends. */
    premium: { tier: "premium" | "pro" | null; until: string | null };
    orders: AccountOrder[];
  };
  privacy: {
    leaderboardNickname: string | null;
    leaderboardBlocked: boolean;
  };
  data: StoredData[];
};
