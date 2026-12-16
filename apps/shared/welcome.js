/*
 * welcome.js: the app's first screen. Start a new business, join one, or
 * reopen one. It checks the link the person pastes, then asks the app
 * (Android or Windows) to remember it and open it. All text is set with
 * textContent; nothing typed is ever put into the page as HTML.
 */
(function (root) {
  'use strict';

  // ------------------------------------------------------------ link checks
  // A PotLuck link is a Google "web app" link that ends in /exec.
  var EXEC = /https:\/\/script\.google\.com\/(?:a\/macros\/[A-Za-z0-9.-]+\/|macros\/)s\/([A-Za-z0-9_-]{20,})\/exec\b/;
  var CODE_IN_LINK = /[#?&]join=([A-Za-z0-9]{4}-?[A-Za-z0-9]{4})\b/;
  var CODE_IN_TEXT = /\bcode\b[^A-Za-z0-9]{1,6}([A-Za-z0-9]{4}-?[A-Za-z0-9]{4})\b/i;

  function normCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  /** Reads a pasted link or WhatsApp message. Returns {kind, link, code}. */
  function readPaste(text) {
    var t = String(text || '').trim();
    if (!t) return { kind: 'empty' };
    var m = EXEC.exec(t);
    if (m) {
      var link = m[0];
      var after = t.slice(m.index + m[0].length);
      var c = CODE_IN_LINK.exec(after) || CODE_IN_TEXT.exec(t);
      return { kind: 'ok', link: link, code: c ? normCode(c[1]) : '' };
    }
    if (/docs\.google\.com\/spreadsheets/i.test(t)) return { kind: 'sheet' };
    if (/script\.google\.com\/(home|d\/)/i.test(t)) return { kind: 'editor' };
    if (/script\.google\.com\/[^\s]*\/dev\b/i.test(t)) return { kind: 'dev' };
    if (/^[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}$/.test(t)) return { kind: 'code-only' };
    return { kind: 'other' };
  }

  var PASTE_MESSAGES = {
    empty: 'Please paste the link first.',
    sheet: 'This is the link to the Google Sheet itself. PotLuck needs your app link instead, the one that ends in /exec. You get it in step 2 (PotLuck › Make my app link). Never send the Sheet link to the family: it would open your whole Sheet to them.',
    editor: 'This is the link to the script editor. PotLuck needs your app link instead, the one that ends in /exec. You get it in step 2 (PotLuck › Make my app link).',
    dev: 'This is a test link (it ends in /dev), which only works for you. Use the app link that ends in /exec.',
    'code-only': 'That looks like a join code, but the app also needs the business\'s link. Please paste the whole WhatsApp invite, or tap the link inside it.',
    other: 'This link doesn\'t look like a PotLuck link — see step 1.'
  };
  var JOIN_MESSAGES = {
    empty: 'Please paste the invite first.',
    other: 'This doesn\'t look like a PotLuck invite. Ask the owner to send it again from PotLuck › Invite people.',
    sheet: 'This is a link to a Google Sheet, not a PotLuck invite. Ask the owner to send the invite from PotLuck › Invite people.',
    editor: 'This is not a PotLuck invite. Ask the owner to send it from PotLuck › Invite people.',
    dev: 'This is a test link that only works for the owner. Ask the owner to send the invite from PotLuck › Invite people.'
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = { readPaste: readPaste, normCode: normCode }; return; }

  // ---------------------------------------------------------------- the page
  var doc = root.document;
  var cfg = root.POTLUCK_CONFIG || {};
  function $(sel) { return doc.querySelector(sel); }
  function views() { return Array.prototype.slice.call(doc.querySelectorAll('[data-view]')); }

  function show(name, push) {
    views().forEach(function (v) { v.hidden = v.getAttribute('data-view') !== name; });
    if (push) root.history.pushState({ view: name }, '', '#' + name);
    root.scrollTo(0, 0);
    var h = doc.querySelector('[data-view="' + name + '"] h1');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  root.addEventListener('popstate', function (e) { show((e.state && e.state.view) || 'home', false); });

  /** Ask the app to do something (it catches these addresses; they never reach the internet). */
  function appCommand(name, params) {
    var q = Object.keys(params || {}).filter(function (k) { return params[k]; })
      .map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    var base = /^(localhost|127\.0\.0\.1)$/.test(root.location.hostname) ? '/__app/' : 'https://potluck.invalid/';
    root.location.href = base + name + (q ? '?' + q : '');
  }
  function openOutside(url) { root.location.href = url; }

  function busy(on) {
    $('#busy').hidden = !on;
    Array.prototype.forEach.call(doc.querySelectorAll('button'), function (b) { b.disabled = on; });
  }
  function say(form, text) {
    var p = form.querySelector('.msg');
    p.textContent = text || '';
    p.hidden = !text;
  }

  /** Ask the link who it is. PotLuck answers {app:'PotLuck', ready, name, logo, ownerEmail, joining}. */
  function ask(link) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 25000);
    var dev = /^(localhost|127\.0\.0\.1)$/.test(root.location.hostname); // the local preview answers for any link
    return fetch((dev ? '/' : link) + '?potluck=info', { credentials: 'omit', redirect: 'follow', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.text(); })
      .then(function (text) {
        clearTimeout(timer);
        var j;
        try { j = JSON.parse(text); } catch (e) { j = null; }
        if (!j || j.app !== 'PotLuck') throw new Error('not-potluck');
        return j;
      }, function (e) { clearTimeout(timer); throw new Error('offline'); });
  }
  function askError(e) {
    return e.message === 'not-potluck'
      ? 'This link opened, but it didn\'t answer like PotLuck. If you made it by hand, check that "Who has access" is "Anyone", then copy the link again.'
      : 'PotLuck couldn\'t reach this link. Check the internet and the link, then try again.';
  }
  function setLogo(img, info) {
    if (info && info.logo) { img.src = info.logo; img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
  }

  var pending = null; // {link, code, info}

  function wireForm(kind, onOk) {
    var form = doc.querySelector('[data-form="' + kind + '"]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var r = readPaste(form.querySelector('textarea').value);
      var msgs = kind === 'join' ? JOIN_MESSAGES : PASTE_MESSAGES;
      if (r.kind !== 'ok') { say(form, msgs[r.kind] || msgs.other); return; }
      say(form, '');
      busy(true);
      ask(r.link).then(function (info) {
        busy(false);
        pending = { link: r.link, code: r.code, info: info };
        onOk(pending, form);
      }, function (err) { busy(false); say(form, askError(err)); });
    });
  }

  wireForm('owner', function (p) {
    if (p.info.ready) return showReady(p);
    $('#owner-email').textContent = p.info.ownerEmail || '(the Google account that made this link)';
    show('confirm', true);
  });
  wireForm('relink', function (p) {
    if (!p.info.ready) { $('#owner-email').textContent = p.info.ownerEmail || ''; show('confirm', true); return; }
    showReady(p);
  });
  wireForm('join', function (p, form) {
    if (!p.info.ready) { say(form, 'This business isn\'t set up yet. Ask the owner to finish setting it up first.'); return; }
    if (p.info.joining === false) { say(form, 'Joining is switched off for ' + (p.info.name || 'this business') + '. Ask the owner to switch it on in PotLuck › Invite people.'); return; }
    $('#join-title').textContent = 'Join ' + (p.info.name || 'this business') + '?';
    setLogo($('#join-logo'), p.info);
    show('join-confirm', true);
  });

  function showReady(p) {
    $('#ready-name').textContent = p.info.name || 'Your business';
    setLogo($('#ready-logo'), p.info);
    show('ready', true);
  }

  $('#confirm-yes').addEventListener('click', function () { if (pending) appCommand('connect', { u: pending.link, h: 'start=owner&link=' + encodeURIComponent(pending.link) }); });
  $('#ready-open').addEventListener('click', function () { if (pending) appCommand('connect', { u: pending.link }); });
  $('#join-yes').addEventListener('click', function () { if (pending) appCommand('connect', { u: pending.link, h: 'join=' + (pending.code || '') }); });
  $('#retry').addEventListener('click', function () { appCommand('reload'); });
  $('#open-template').addEventListener('click', function () { openOutside(cfg.templateCopyUrl || cfg.guideUrl); });
  $('#open-api').addEventListener('click', function () { openOutside('https://script.google.com/home/usersettings'); });

  Array.prototype.forEach.call(doc.querySelectorAll('[data-go]'), function (b) {
    b.addEventListener('click', function () { show(b.getAttribute('data-go'), true); });
  });
  Array.prototype.forEach.call(doc.querySelectorAll('[data-back]'), function (b) {
    b.addEventListener('click', function () { root.history.back(); });
  });

  var start = /[?&]view=offline\b/.test(root.location.search) ? 'offline' : 'home';
  root.history.replaceState({ view: start }, '', root.location.pathname + root.location.search + '#' + start);
  show(start, false);
})(typeof window !== 'undefined' ? window : this);
