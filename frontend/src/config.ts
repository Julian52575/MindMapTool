/** Build-time settings; Google features stay off without a client id. */
export const config = {
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "",
  /** For the Google Picker (D5). */
  googleApiKey: import.meta.env.VITE_GOOGLE_API_KEY ?? "",
  /** The Cloud project number: the Picker needs it to grant drive.file access. */
  googleAppId: import.meta.env.VITE_GOOGLE_APP_ID ?? "",
  commit: __COMMIT_HASH__,
};
