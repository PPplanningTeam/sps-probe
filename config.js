// S01 probe config — public values only (no secrets ever go here).
window.CFG = {
  EXEC_URL: 'REPLACE_WITH_WEB_APP_EXEC_URL',
  CLIENT_ID: 'REPLACE_WITH_OAUTH_CLIENT_ID.apps.googleusercontent.com',
  // filled by the build session after `clasp deploy` (item 10)
  CLASP: { done: false, note: '' }
};
