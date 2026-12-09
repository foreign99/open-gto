/**
 * The Vite dev server's address. Fixture lessons exist only in development builds, so specs that
 * open one point at this server whichever server the app projects use. PW_DEV_PORT moves it.
 */
export const DEV_PORT = process.env.PW_DEV_PORT || '4341';
export const DEV_URL = `http://localhost:${DEV_PORT}`;
