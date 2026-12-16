/**
 * Auth.js — PIN login and sessions.
 *
 * - PINs are never stored. We store a random "salt" and SHA-256(salt + PIN).
 * - 5 wrong PINs lock the person out for 15 minutes.
 * - A login creates a random token. Only a hash of the token is stored, with a
 *   30-day expiry. The phone keeps the token itself.
 */
var Auth = (function () {
  var SESSION_DAYS = 30;
  var MAX_TRIES = 5;
  var LOCK_MINUTES = 15;
  var CACHE_SECONDS = 600;

  function hex(bytes) {
    return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
  }
  function sha256(text) {
    return hex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
  }
  function randomId() { return Utilities.getUuid().replace(/-/g, ''); }
  function hashPin(salt, pin) { return sha256(salt + '|' + String(pin)); }
  function validPin(pin) { return /^\d{4,6}$/.test(String(pin || '')); }
  function now() { return Date.now(); }
  function stamp() { return Db.fmtDate(new Date(), 'yyyy-MM-dd HH:mm:ss'); }
  function cache() { return CacheService.getScriptCache(); }

  function setPin(user, pin) {
    if (!validPin(pin)) throw userError_('A PIN must be 4 to 6 digits.');
    user.salt = randomId();
    user.pinHash = hashPin(user.salt, pin);
    user.failedCount = 0;
    user.lockedUntil = 0;
  }

  /** Check a PIN. Must be called inside a lock (it updates the wrong-try counter). */
  function login(userId, pin) {
    var user = Db.rows('Users').filter(function (u) { return u.id === userId && u.active; })[0];
    if (!user) throw userError_('Please choose your name again.');
    var t = now();
    if (user.lockedUntil && user.lockedUntil > t) {
      var mins = Math.ceil((user.lockedUntil - t) / 60000);
      throw userError_('Too many wrong PINs. Please try again in ' + mins + ' minute' + (mins === 1 ? '' : 's') + '.', 'locked');
    }
    if (!validPin(pin) || hashPin(user.salt, pin) !== user.pinHash) {
      user.failedCount = (user.failedCount || 0) + 1;
      var left = MAX_TRIES - user.failedCount;
      if (user.failedCount >= MAX_TRIES) {
        user.failedCount = 0;
        user.lockedUntil = t + LOCK_MINUTES * 60000;
        Db.update('Users', [user]);
        throw userError_('Too many wrong PINs. Please try again in ' + LOCK_MINUTES + ' minutes.', 'locked');
      }
      Db.update('Users', [user]);
      throw userError_('Wrong PIN. ' + left + ' tr' + (left === 1 ? 'y' : 'ies') + ' left.', 'badpin');
    }
    if (user.failedCount || user.lockedUntil) {
      user.failedCount = 0; user.lockedUntil = 0;
      Db.update('Users', [user]);
    }
    return createSession(user);
  }

  function createSession(user) {
    // Tidy up expired sessions while we are here.
    var t = now();
    Db.removeRows('Sessions', function (s) { return s.expiresAt > t; });
    var token = randomId() + randomId();
    Db.insert('Sessions', [{
      tokenHash: sha256(token), userId: user.id, createdAt: stamp(),
      expiresAt: t + SESSION_DAYS * 86400000
    }]);
    return token;
  }

  /** Returns the logged-in user for a token, or throws. */
  function check(token) {
    if (!token || typeof token !== 'string' || token.length < 20) throw userError_('Please log in.', 'auth');
    var h = sha256(token);
    var userId = cache().get('s_' + h);
    if (!userId) {
      var s = Db.rows('Sessions').filter(function (x) { return x.tokenHash === h; })[0];
      if (!s || s.expiresAt < now()) throw userError_('Your login has expired. Please log in again.', 'auth');
      userId = s.userId;
      cache().put('s_' + h, userId, CACHE_SECONDS);
    }
    var user = Db.rows('Users').filter(function (u) { return u.id === userId; })[0];
    if (!user || !user.active) throw userError_('Your login is no longer active. Please ask the Admin.', 'auth');
    return user;
  }

  function logout(token) {
    if (!token) return;
    var h = sha256(token);
    cache().remove('s_' + h);
    Db.removeRows('Sessions', function (s) { return s.tokenHash !== h; });
  }

  /** Log a user out everywhere (used when their PIN changes or they are switched off). */
  function revokeUser(userId) {
    var hashes = Db.rows('Sessions').filter(function (s) { return s.userId === userId; })
      .map(function (s) { return 's_' + s.tokenHash; });
    if (hashes.length) cache().removeAll(hashes);
    Db.removeRows('Sessions', function (s) { return s.userId !== userId; });
  }

  return {
    setPin: setPin, login: login, check: check, logout: logout, revokeUser: revokeUser,
    createSession: createSession, validPin: validPin, randomId: randomId, stamp: stamp, sha256: sha256
  };
})();
