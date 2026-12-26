/**
 * Join.js: inviting people with a join code, approving them, and PIN resets.
 *
 * - One join code per business (8 letters and numbers, like K7MQ-2XPA). The
 *   Sheet keeps only a salted hash, which is what is checked. The Admin must be
 *   able to show the code again, so a readable copy is kept in the script's
 *   private properties (never in the Sheet, the Excel download or any log).
 * - "Make a new code" stops the old one at once.
 * - Wrong codes are limited for the whole business (Google does not tell the
 *   script who is asking): 10 wrong in 15 minutes pauses joining for 15 minutes.
 * - New people choose their own PIN. With approval on (the default) they wait
 *   until the Admin approves them on Home or in More › People.
 * - A forgotten PIN: the Admin makes a one-time reset link (24 hours). The
 *   person opens it on their own phone and chooses a new PIN.
 */
var CODE_LETTERS_ = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
var CODE_MAX_FAILS_ = 10;
var CODE_LOCK_MINUTES_ = 15;
var RESET_HOURS_ = 24;
var MAX_WAITING_ = 10;
var JOIN_CODE_PROP_ = 'potluck.joinCode';
var APP_LINK_RE_ = /^https:\/\/script\.google\.com\/(a\/macros\/[A-Za-z0-9.-]+\/|macros\/)s\/[A-Za-z0-9_-]{20,}\/exec$/;

/** Is joining with a code switched on? (The Admin can switch it off.) */
function joiningOn_() { return getSetting_('joinOn', true) !== false; }
function joinApproval_() { return getSetting_('joinApproval', true) !== false; }

function newCode_() {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid(), Utilities.Charset.UTF_8);
  var s = '';
  for (var i = 0; i < 8; i++) s += CODE_LETTERS_.charAt((bytes[i] & 255) % CODE_LETTERS_.length);
  return s;
}
function normCode_(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function fmtCode_(c) { return c ? c.slice(0, 4) + '-' + c.slice(4) : ''; }
function codeHash_(salt, code) { return Auth.sha256('join|' + salt + '|' + code); }
function resetHash_(code) { return Auth.sha256('reset|' + code); }
function props_() { return PropertiesService.getScriptProperties(); }

/** The business's own PotLuck link (ends in /exec), for invites. */
function appLink_() {
  var l = getSetting_('appLink', '');
  if (APP_LINK_RE_.test(l)) return l;
  try {
    var u = ScriptApp.getService().getUrl();
    if (APP_LINK_RE_.test(u)) return u;
  } catch (e) { /* not deployed yet */ }
  return '';
}

/** A new join code. The old one stops working. Call inside the lock. */
function makeJoinCode_() {
  var code = newCode_();
  var prev = getSetting_('joinCode', null);
  var old = prev && prev.hash ? [{ hash: prev.hash, salt: prev.salt }].concat(prev.old || []).slice(0, 5) : [];
  var salt = Auth.randomId();
  setSetting_('joinCode', { hash: codeHash_(salt, code), salt: salt, old: old, madeAt: Auth.stamp() });
  props_().setProperty(JOIN_CODE_PROP_, code);
  return code;
}

/** The code for the Admin's Invite screen (made the first time it is needed). Call inside the lock. */
function currentJoinCode_() {
  var jc = getSetting_('joinCode', null);
  var code = props_().getProperty(JOIN_CODE_PROP_);
  if (jc && code && codeHash_(jc.salt, code) === jc.hash) return code;
  return makeJoinCode_();
}

/** Counts a wrong code or reset link; pauses joining after too many. Call inside the lock. */
function codeFailed_() {
  var t = Date.now();
  var f = getSetting_('codeFails', null) || { n: 0, since: 0, until: 0 };
  if (t - f.since > CODE_LOCK_MINUTES_ * 60000) { f.n = 0; f.since = t; }
  f.n++;
  if (f.n >= CODE_MAX_FAILS_) { f.until = t + CODE_LOCK_MINUTES_ * 60000; f.n = 0; f.since = t; }
  setSetting_('codeFails', f);
}
function codesPaused_() {
  var f = getSetting_('codeFails', null);
  if (f && f.until > Date.now()) {
    var mins = Math.ceil((f.until - Date.now()) / 60000);
    throw userError_('Too many wrong codes were tried, so joining is paused for ' + mins + ' minute' + (mins === 1 ? '' : 's') + '. Please try again then.', 'locked');
  }
}

/** Checks a join code. Throws a helpful message if it does not work. Call inside the lock. */
function checkJoinCode_(raw) {
  codesPaused_();
  if (!joiningOn_()) throw userError_('Joining is switched off for this business. Please ask the owner.', 'joinoff');
  var code = normCode_(raw);
  var jc = getSetting_('joinCode', null);
  if (jc && code.length === 8 && codeHash_(jc.salt, code) === jc.hash) return true;
  var old = jc && code.length === 8 && (jc.old || []).some(function (o) { return codeHash_(o.salt, code) === o.hash; });
  if (old) throw userError_('This invite has expired: the owner made a new code. Please ask them for the newest invite.', 'expired');
  codeFailed_();
  throw userError_('That code doesn\'t work. Please check it, or ask the owner for the newest invite.', 'badcode');
}

function findByToken_(field, hash) {
  return Db.rows('Users').filter(function (u) { return hash && u[field] === hash; })[0] || null;
}

function invitePayload_() {
  var code = currentJoinCode_();
  var link = appLink_();
  return {
    code: fmtCode_(code), link: link, joinLink: link ? link + '#join=' + code : '',
    on: joiningOn_(), approval: joinApproval_(),
    waiting: Db.rows('Users').filter(function (u) { return u.status === 'pending'; }).length
  };
}

function defineJoinHandlers_() {

  // ---------------------------------------------------- for the new person
  handler_('join.info', { open: true }, function (p) {
    return withLock_(function () {
      checkJoinCode_(p.code);
      var b = getSetting_('business', {});
      return { businessName: b.name || '', logo: imageInfo_(logoMeta_()), approval: joinApproval_(), link: appLink_() };
    });
  });

  handler_('join.request', { open: true }, function (p) {
    return withLock_(function () {
      checkJoinCode_(p.code);
      var name = cleanText_(p.name, 60);
      need_(name, 'your name');
      if (!/^\d{4,6}$/.test(String(p.pin || ''))) throw userError_('Your PIN must be 4 digits.');
      var users = Db.rows('Users');
      if (users.some(function (u) { return u.status !== 'rejected' && String(u.name).toLowerCase() === name.toLowerCase(); })) {
        throw userError_('Someone in this business already has the name ' + name + '. Please add a surname or a nickname.');
      }
      if (users.filter(function (u) { return u.status === 'pending'; }).length >= MAX_WAITING_) {
        throw userError_('Too many people are waiting for approval. Please ask the owner to approve them first.');
      }
      var approval = joinApproval_();
      var now = Auth.stamp();
      var waitToken = Auth.randomId() + Auth.randomId();
      var u = {
        id: Auth.randomId(), name: name, role: 'Member', active: !approval, status: approval ? 'pending' : 'active',
        isPartner: false, sharePct: 0, failedCount: 0, lockedUntil: 0, createdAt: now, updatedAt: now, joinedAt: now,
        joinTokenHash: approval ? Auth.sha256(waitToken) : '', resetHash: '', resetUntil: 0
      };
      Auth.setPin(u, p.pin);
      Db.insert('Users', [u]);
      auditLater_({ id: u.id, name: u.name }, approval ? 'join.request' : 'join', 'Users', u.id, null, userForAudit_(u));
      flushAudit_();
      if (approval) return { status: 'pending', waitToken: waitToken, name: u.name };
      return { status: 'active', token: Auth.createSession(u) };
    });
  });

  // The waiting phone asks this every few seconds. Once approved it gets its login.
  handler_('join.status', { open: true }, function (p) {
    var h = Auth.sha256(String(p.waitToken || ''));
    var u = findByToken_('joinTokenHash', h);
    if (!u) return { status: 'gone' };
    if (u.status === 'rejected') return { status: 'rejected' };
    if (u.status === 'pending') return { status: 'pending', name: u.name };
    return withLock_(function () {
      var x = findByToken_('joinTokenHash', h);
      if (!x || !x.active) return { status: 'gone' };
      x.joinTokenHash = '';
      Db.update('Users', [x]);
      return { status: 'active', token: Auth.createSession(x) };
    });
  });

  handler_('reset.info', { open: true }, function (p) {
    return withLock_(function () { return { name: resetUser_(p.code).name }; });
  });

  handler_('reset.finish', { open: true }, function (p) {
    return withLock_(function () {
      var u = resetUser_(p.code);
      if (!/^\d{4,6}$/.test(String(p.pin || ''))) throw userError_('Your PIN must be 4 digits.');
      Auth.setPin(u, p.pin);
      u.resetHash = ''; u.resetUntil = 0; u.updatedAt = Auth.stamp();
      Db.update('Users', [u]);
      Auth.revokeUser(u.id);
      auditLater_({ id: u.id, name: u.name }, 'pin.reset', 'Users', u.id, null, { pin: '(new PIN chosen)' });
      flushAudit_();
      return { token: Auth.createSession(u) };
    });
  });

  // --------------------------------------------------------- for the Admin
  handler_('invite.get', { admin: true }, function () {
    return withLock_(function () { return invitePayload_(); });
  });

  handler_('invite.newCode', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      makeJoinCode_();
      auditLater_(ctx.user, 'invite.newCode', 'Settings', 'joinCode', { code: '(old code)' }, { code: '(new code)' });
      flushAudit_();
      return invitePayload_();
    });
  });

  handler_('invite.settings', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var old = { joiningOn: joiningOn_(), askToApprove: joinApproval_(), link: getSetting_('appLink', '') };
      if (typeof p.on === 'boolean') setSetting_('joinOn', p.on);
      if (typeof p.approval === 'boolean') setSetting_('joinApproval', p.approval);
      if (typeof p.link === 'string') {
        var l = p.link.trim();
        if (l && !APP_LINK_RE_.test(l)) throw userError_('That doesn\'t look like a PotLuck link. It starts with https://script.google.com and ends in /exec.');
        setSetting_('appLink', l);
      }
      var now = { joiningOn: joiningOn_(), askToApprove: joinApproval_(), link: getSetting_('appLink', '') };
      auditLater_(ctx.user, 'edit', 'Settings', 'joining', old, now);
      flushAudit_();
      return invitePayload_();
    });
  });

  // The person on the waiting screen taps "Cancel my request". The request is taken away,
  // so their name is free again and the owner no longer sees it.
  handler_('join.cancel', { open: true }, function (p) {
    var h = Auth.sha256(String(p.waitToken || ''));
    return withLock_(function () {
      var u = findByToken_('joinTokenHash', h);
      if (!u || u.status !== 'pending') return { status: 'gone' };
      Db.removeRows('Users', function (x) { return x.id !== u.id; });
      auditLater_({ id: u.id, name: u.name }, 'join.cancel', 'Users', u.id, userForAudit_(u), null);
      flushAudit_();
      return { status: 'cancelled' };
    });
  });

  // The owner's app asks this now and then, so a new request shows up without a refresh.
  handler_('people.waiting', { admin: true }, function () {
    return { ids: Db.rows('Users').filter(function (u) { return u.status === 'pending'; }).map(function (u) { return u.id; }) };
  });

  function waitingUser_(id) {
    var u = byId_('Users', id);
    if (!u || u.status !== 'pending') throw userError_('This request was already answered.');
    return u;
  }

  handler_('people.approve', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var u = waitingUser_(p.id);
      var old = userForAudit_(u);
      u.status = 'active'; u.active = true; u.updatedAt = Auth.stamp();
      Db.update('Users', [u]);
      auditLater_(ctx.user, 'join.approve', 'Users', u.id, old, userForAudit_(u));
      flushAudit_();
      return { users: usersPayload_(true, ctx.user) };
    });
  });

  handler_('people.reject', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var u = waitingUser_(p.id);
      var old = userForAudit_(u);
      u.status = 'rejected'; u.active = false; u.updatedAt = Auth.stamp();
      Db.update('Users', [u]);
      auditLater_(ctx.user, 'join.reject', 'Users', u.id, old, userForAudit_(u));
      flushAudit_();
      return { users: usersPayload_(true, ctx.user) };
    });
  });

  handler_('people.resetPin', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var u = person_(p.id, ctx.user);
      if (!u || u.status === 'pending' || u.status === 'rejected') throw userError_('Person not found.');
      notOwner_(u, ctx.user);
      var code = newCode_();
      u.resetHash = resetHash_(code);
      u.resetUntil = Date.now() + RESET_HOURS_ * 3600000;
      u.failedCount = 0; u.lockedUntil = 0; u.updatedAt = Auth.stamp();
      Db.update('Users', [u]);
      if (u.id !== ctx.user.id) Auth.revokeUser(u.id);
      auditLater_(ctx.user, 'pin.resetLink', 'Users', u.id, null, { resetLink: '(made, works for ' + RESET_HOURS_ + ' hours)' });
      flushAudit_();
      var link = appLink_();
      return { name: u.name, code: fmtCode_(code), link: link ? link + '#reset=' + code : '', hours: RESET_HOURS_ };
    });
  });

  handler_('people.signOut', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var u = person_(p.id, ctx.user);
      if (!u) throw userError_('Person not found.');
      if (u.id === ctx.user.id) throw userError_('To sign yourself out, use Log out.');
      notOwner_(u, ctx.user);
      Auth.revokeUser(u.id);
      auditLater_(ctx.user, 'signOut', 'Users', u.id, null, { devices: '(all signed out)' });
      flushAudit_();
      return { users: usersPayload_(true, ctx.user) };
    });
  });
}

/** The person a reset link belongs to (or a helpful error). Call inside the lock. */
function resetUser_(raw) {
  codesPaused_();
  var code = normCode_(raw);
  var h = code.length === 8 ? resetHash_(code) : '';
  var u = findByToken_('resetHash', h);
  if (!u || !u.active || !(u.resetUntil > Date.now())) {
    codeFailed_();
    throw userError_('This PIN reset link doesn\'t work or has expired (they work for ' + RESET_HOURS_ + ' hours). Please ask the owner for a new one.', 'badcode');
  }
  return u;
}
