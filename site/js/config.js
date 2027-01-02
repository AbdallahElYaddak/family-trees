// Where the site finds Google. scripts/rehearse.js serves its own version of this file.

/** The site's Google client. Public by nature: it says which site a sign-in was made for. The same value is in sheet/Code.gs. */
export const CLIENT_ID = '340659361453-a55plffcoe6ltgh1ve5hl60r4gouv679.apps.googleusercontent.com';
export const SIGN_IN_SCRIPT = 'https://accounts.google.com/gsi/client';
/** The empty sheet a new admin copies. Empty until its owner gives the link: then the page says whom to ask. */
export const TEMPLATE = '';
/** The address of a tree's script, from the code in its link. */
export const apiFor = tree => `https://script.google.com/macros/s/${tree}/exec`;
