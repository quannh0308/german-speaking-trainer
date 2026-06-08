// Migration: remove old seed/cleanup gate keys. Do NOT clear vocabulary_bank
// (it serves as the fast cache while DDB fetch is in-flight).
const MIGRATION_KEY = 'vocab_ddb_migration_v1';

export function cleanupVocabulary() {
  if (localStorage.getItem(MIGRATION_KEY)) return;
  localStorage.removeItem('vocab_seeded_v6');
  localStorage.removeItem('vocab_seeded_v7');
  localStorage.removeItem('vocab_cleanup_v2');
  localStorage.removeItem('vocab_cleanup_v3');
  localStorage.setItem(MIGRATION_KEY, 'true');
}
