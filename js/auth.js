/* ============================================================
   auth.js - Login, logout and password safety.
   Passwords are NEVER stored as plain text. We use:
   - a random salt per user
   - PBKDF2-SHA256 (100,000 iterations) from the browser's Web Crypto API
   ============================================================ */

const Auth = (() => {
  const SESSION_KEY = "cfsms_session";
  const ITERATIONS = 100000;

  // Convert bytes to a hex string (for storing salt and hash)
  function toHex(buffer) {
    return Array.from(new Uint8Array(buffer))
      .map(b => b.toString(16).padStart(2, "0"))
      .join("");
  }

  // Derive a hash from password + salt using PBKDF2
  async function hashPassword(password, saltHex) {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      "raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]
    );
    const saltBytes = new Uint8Array(saltHex.match(/.{2}/g).map(h => parseInt(h, 16)));
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: saltBytes, iterations: ITERATIONS, hash: "SHA-256" },
      keyMaterial,
      256
    );
    return toHex(bits);
  }

  // Make a new salt + hash for a password (used when creating users)
  async function makeCredentials(password) {
    const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await hashPassword(password, salt);
    return { salt, hash };
  }

  // Check a username + password against stored users
  async function login(username, password) {
    const users = DB.read("users");
    const user = users.find(u => u.username === username.trim());
    if (!user) return { ok: false, message: "Wrong username or password" };
    const hash = await hashPassword(password, user.salt);
    if (hash !== user.hash) return { ok: false, message: "Wrong username or password" };
    const session = { userId: user.id, username: user.username, name: user.name, role: user.role, studentId: user.studentId };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return { ok: true, session };
  }

  function current() {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
  }

  return { login, logout, current, makeCredentials };
})();