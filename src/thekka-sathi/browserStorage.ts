export const DEMO_SCOPE = "demo";

export function accountScope(userId: string): string {
  return `account:${userId}`;
}

export function scopedKey(scope: string, key: string): string {
  return `thekka:${scope}:${key}`;
}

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
