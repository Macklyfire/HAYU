export const DEMO_SCOPE = "demo";

export function accountScope(userId: string): string {
  return `account:${userId}`;
}

export function scopedKey(scope: string, key: string): string {
  return `thekka:${scope}:${key}`;
}

/** Remove browser-global keys from earlier versions (pre-scoping). */
export function removeUnscopedData(): void {
  try {
    for (const key of [
      "thekka_pro_profile", "thekka_pro_partners", "thekka_pro_tenders", "thekka_pro_session",
      "thekka_pro_tracked_tenders", "thekka_sathi_data", "thekka_sathi_data_v2_ppmo_sep2026",
      "thekka_sathi_data_v3_section34", "thekka_verify_registry", "thekka_verify_ts",
      "thekka-pro-nepali-applications-v1", "thekka_sync_queue_v1", "thekka_sync_mutex_v1",
      "thekka_synced_keys_v1",
    ]) localStorage.removeItem(key);
  } catch { /* browser storage may be disabled */ }
}

/** Clear all account-scoped data for a specific user. Called on logout. */
export function clearAccountScopeData(userId: string): void {
  if (!userId) return;
  const scope = accountScope(userId);
  try {
    // Clear all scoped keys for this user's account
    const scopedKeys = [
      scopedKey(scope, "thekka_sathi_data_v3_section34"),
      scopedKey(scope, "thekka_pro_profile"),
      scopedKey(scope, "thekka_pro_partners"),
      scopedKey(scope, "thekka_pro_tenders"),
      scopedKey(scope, "thekka_pro_tracked_tenders"),
      scopedKey(scope, "thekka_sync_queue_v1"),
      scopedKey(scope, "thekka_sync_mutex_v1"),
      scopedKey(scope, "thekka_synced_keys_v1"),
      scopedKey(scope, "thekka-pro-nepali-applications-v1"),
      scopedKey(scope, "thekka_verify_registry"),
      scopedKey(scope, "thekka_verify_ts"),
      scopedKey(scope, "thekka_sathi_data_v2_ppmo_sep2026"),
    ];
    for (const key of scopedKeys) localStorage.removeItem(key);
  } catch { /* browser storage may be disabled */ }
}