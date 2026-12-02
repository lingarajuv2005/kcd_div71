# Troubleshooting
- **"Missing or insufficient permissions":** the user profile (`users/<uid>`) is missing or not `active`, or the Post ID/Sector ID does not match the post/sector records. Check the member record and redeploy rules (`firebase deploy --only firestore,storage`).
- **Cannot sign in:** create the Auth user in the Console, then add the matching `users/<uid>` document (Members > Add as Super Admin). Use "Send password reset email" for forgotten passwords.
- **A list is empty:** the query is limited to your post/sector; confirm your own `postId`/`sectorId` values.
- **Chat group missing:** post groups are created when a Post is added; division/senior/leadership groups are created when the Super Admin first signs in. Users need `postId` equal to the Post ID.
- **Query requires an index:** open the link in the browser console error and create it, or add it to `firestore.indexes.json`.
- **Uploads fail:** Storage not enabled/billing plan, file over 10 MB, or unsupported type (images, PDF, Word only).
- **Offline banner:** changes made offline are not saved until the connection returns; wait for "Saved to cloud".
- **Verify page says Not valid:** the card was replaced, expired, or never issued.
- **Vercel shows 404:** Output Directory must be `public`; add the Vercel domain under Firebase Auth > Authorized domains.
