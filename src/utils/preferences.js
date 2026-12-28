// User preferences persistence service.
// Designed with a userId namespace so that when Supabase authentication is
// introduced later, these functions can read/write against a specific user
// account (e.g., Supabase `user_preferences` table) without changing UI code.

export const PREFERENCES_STORAGE_PREFIX = 'fintrack_preferences_v1';
export const DEFAULT_USER_ID = 'local_guest';

export function getPreferencesStorageKey(userId = DEFAULT_USER_ID) {
  return `${PREFERENCES_STORAGE_PREFIX}:${userId}`;
}

export function createDefaultPreferences(userId = DEFAULT_USER_ID) {
  return {
    userId,
    onboardingCompleted: false,
    budgetExperience: null, // 'beginner' | 'experienced' | null
    tourCompleted: false,
    updatedAt: null,
  };
}

export function loadUserPreferences(userId = DEFAULT_USER_ID) {
  const fallback = createDefaultPreferences(userId);

  try {
    const raw = window.localStorage.getItem(getPreferencesStorageKey(userId));
    if (raw === null) {
      return fallback;
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return fallback;
    }

    const experience =
      parsed.budgetExperience === 'beginner' || parsed.budgetExperience === 'experienced'
        ? parsed.budgetExperience
        : null;

    return {
      userId,
      onboardingCompleted: Boolean(parsed.onboardingCompleted),
      budgetExperience: experience,
      tourCompleted: Boolean(parsed.tourCompleted),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch (error) {
    console.error('FinTrack: Failed to read user preferences from localStorage.', error);
    return fallback;
  }
}

export function saveUserPreferences(preferences, userId = DEFAULT_USER_ID) {
  try {
    const payload = {
      ...preferences,
      userId,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      getPreferencesStorageKey(userId),
      JSON.stringify(payload)
    );
    return true;
  } catch (error) {
    console.error('FinTrack: Failed to save user preferences to localStorage.', error);
    return false;
  }
}
