// A hint that lets the server skip the login page for signed-in admins.
// It holds no credentials and grants no access: every API route still verifies
// the Firebase ID token.
export const SESSION_COOKIE = "korp_session";

const MAX_AGE = 60 * 60 * 24 * 30; // 30 days, renewed on every visit

export const setSessionCookie = () => {
  document.cookie = `${SESSION_COOKIE}=1; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax`;
};

export const clearSessionCookie = () => {
  document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
};
