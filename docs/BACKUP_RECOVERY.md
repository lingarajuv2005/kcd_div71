# Backup and recovery
Firebase Authentication accounts are not in the Firestore backup; keep a list of member emails (Members CSV) to recreate accounts if the project is ever lost. Uploaded files live in Storage and are NOT included in `scripts/backup.js`.
1. **Regular backup (free):** run `scripts/backup.js backup` on a trusted computer weekly. Store the JSON file somewhere private and encrypted. Never commit it or the service-account key to GitHub.
2. **Managed backups:** Firestore scheduled backups / point-in-time recovery and managed exports are Google Cloud features that may need the Blaze plan. Check current Firebase documentation before relying on them.
3. **Restore:** create/choose the Firebase project, deploy rules, run `scripts/backup.js restore <file>`. Existing documents with the same path are overwritten. Test a restore on a spare project first.
4. **Accidental deletion:** records are never deleted by the app except chat messages (sender/Super Admin). Restore from the latest backup.
5. **CSV exports** (module pages and Reports) are for reporting, not full recovery.
