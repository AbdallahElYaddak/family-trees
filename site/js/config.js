// Where the site finds Google. scripts/rehearse.js serves its own version of this file.

/** The site's Google client. Public by nature: it says which site a sign-in was made for. The same value is in sheet/Code.gs. */
export const CLIENT_ID = '340659361453-a55plffcoe6ltgh1ve5hl60r4gouv679.apps.googleusercontent.com';
export const SIGN_IN_SCRIPT = 'https://accounts.google.com/gsi/client';
/** Opens Google's "Make a copy" page for the empty sheet a new admin starts from. Anyone may view that sheet; it holds no family. */
export const TEMPLATE = 'https://docs.google.com/spreadsheets/d/1KE1SZCmI0_PuGlnbMemLIS7ixv8VwB1UJaMxxCdpSso/copy';
/** The address of a tree's script, from the code in its link. */
export const apiFor = tree => `https://script.google.com/macros/s/${tree}/exec`;
