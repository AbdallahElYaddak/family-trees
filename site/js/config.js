// Where the site finds Google. scripts/rehearse.js serves its own version of this file.

/** The site's Google client. Public by nature: it says which site a sign-in was made for. The same value is in sheet/Code.gs. */
export const CLIENT_ID = '';
export const SIGN_IN_SCRIPT = 'https://accounts.google.com/gsi/client';
/** The address of a tree's script, from the code in its link. */
export const apiFor = tree => `https://script.google.com/macros/s/${tree}/exec`;
