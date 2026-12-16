/**
 * Files.js — the business logo and the Home picture.
 *
 * Pictures are kept as files in a private folder in the owner's Google Drive
 * ("PotLuck pictures"). Settings keeps only the file's ID and size, never the
 * picture itself (a Sheet cell holds at most 50,000 characters).
 *
 * The phone shrinks a picture before sending it. Here it is checked again:
 * it must really be a PNG or JPEG picture (by its first bytes, not its name)
 * and under 2 MB.
 *
 * The page asks for a picture after it has loaded, and keeps a copy on the
 * device, so it shows straight away next time.
 */

var IMAGE_MAX_BYTES_ = 2 * 1024 * 1024;
var PICTURES_FOLDER_ = 'PotLuck pictures';
var HOME_PICTURES_ = ['shop', 'crafts', 'bag', 'kitchen', 'custom', 'none'];

/** "data:image/png;base64,…" -> {mime, bytes}, or a friendly error. */
function parseImage_(dataUrl) {
  var m = /^data:(image\/(png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ''));
  if (!m) throw userError_('Please choose a picture (a photo or a PNG or JPG file).');
  if (m[3].length > Math.ceil(IMAGE_MAX_BYTES_ / 3) * 4) throw userError_('That picture is too big. Please choose one under 2 MB.');
  var bytes = Utilities.base64Decode(m[3]);
  if (bytes.length > IMAGE_MAX_BYTES_) throw userError_('That picture is too big. Please choose one under 2 MB.');
  var b = function (i) { return bytes[i] & 255; };
  var isPng = bytes.length > 8 && b(0) === 137 && b(1) === 80 && b(2) === 78 && b(3) === 71 && b(4) === 13 && b(5) === 10 && b(6) === 26 && b(7) === 10;
  var isJpeg = bytes.length > 3 && b(0) === 255 && b(1) === 216 && b(2) === 255;
  if (!(m[2] === 'png' ? isPng : isJpeg)) throw userError_('That file is not a picture. Please choose a photo or a PNG or JPG file.');
  return { mime: m[1], ext: m[2] === 'png' ? 'png' : 'jpg', bytes: bytes };
}

function picturesFolder_() {
  var id = getSetting_('picturesFolderId', '');
  if (id) {
    try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* make a new one */ }
  }
  var folder = DriveApp.createFolder(PICTURES_FOLDER_);
  setSetting_('picturesFolderId', folder.getId());
  return folder;
}

/** Keep a picture in Drive. Returns what Settings stores about it. */
function storeImage_(name, dataUrl, w, h) {
  var img = parseImage_(dataUrl);
  var file = picturesFolder_().createFile(Utilities.newBlob(img.bytes, img.mime, name + '.' + img.ext));
  var size = function (n) { n = Math.round(Number(n)); return n > 0 && n <= 4000 ? n : 0; };
  return { id: file.getId(), mime: img.mime, w: size(w) || 400, h: size(h) || 400, v: Auth.randomId().slice(0, 10) };
}

/** Move an old picture file to the Drive bin (receipts made with it can still read it). */
function binImage_(meta) {
  if (!meta || !meta.id) return;
  try { DriveApp.getFileById(meta.id).setTrashed(true); } catch (e) { /* already gone */ }
}

/** The picture as "data:…;base64,…", or '' if it cannot be read. */
function readImage_(meta) {
  if (!meta || !meta.id) return '';
  try {
    var blob = DriveApp.getFileById(meta.id).getBlob();
    return 'data:' + (meta.mime || blob.getContentType()) + ';base64,' + Utilities.base64Encode(blob.getBytes());
  } catch (e) {
    console.error('Picture could not be read: ' + (e && e.message || e));
    return '';
  }
}

/** What the page may know about a picture (never the Drive ID). */
function imageInfo_(meta) { return meta && meta.id ? { v: meta.v, w: meta.w, h: meta.h } : null; }
/** What the activity log keeps (never the picture). */
function imageAudit_(meta) { return meta && meta.id ? { picture: '(picture ' + meta.w + ' × ' + meta.h + ')' } : { picture: '(none)' }; }

function logoMeta_() { var m = getSetting_('logo', null); return m && m.id ? m : null; }
function homePicture_() {
  var m = getSetting_('homePicture', null) || {};
  var choice = HOME_PICTURES_.indexOf(m.choice) >= 0 ? m.choice : 'shop';
  if (choice === 'custom' && !m.id) choice = 'shop';
  return { choice: choice, id: m.id || '', mime: m.mime || '', w: m.w || 0, h: m.h || 0, v: m.v || '' };
}

function defineFileHandlers_() {

  // The logo shows on the login screen too, so it can be read before login.
  // `have` is the version the device already keeps: then nothing is sent again.
  handler_('logo.get', { open: true }, function (p) {
    var m = logoMeta_();
    if (!m) return { logo: null };
    if (p && p.have === m.v) return { logo: imageInfo_(m), same: true };
    return { logo: imageInfo_(m), data: readImage_(m) };
  });

  handler_('logo.save', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var old = logoMeta_();
      var meta = p.remove ? null : storeImage_('Business logo', p.image, p.w, p.h);
      setSetting_('logo', meta);
      binImage_(old);
      auditLater_(ctx.user, p.remove ? 'delete' : 'edit', 'Settings', 'logo', imageAudit_(old), imageAudit_(meta));
      flushAudit_();
      return { settings: appSettings_() };
    });
  });

  handler_('homePicture.get', {}, function (p) {
    var m = homePicture_();
    if (!m.id) return { picture: null };
    if (p && p.have === m.v) return { picture: imageInfo_(m), same: true };
    return { picture: imageInfo_(m), data: readImage_(m) };
  });

  handler_('homePicture.save', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var old = homePicture_();
      if (HOME_PICTURES_.indexOf(p.choice) < 0) throw userError_('Please choose a picture.');
      // Your own picture is kept while a drawing is chosen, so you can switch back to it.
      var next = { choice: p.choice, id: old.id, mime: old.mime, w: old.w, h: old.h, v: old.v };
      if (p.choice === 'custom' && p.image) {
        var meta = storeImage_('Home picture', p.image, p.w, p.h);
        next.id = meta.id; next.mime = meta.mime; next.w = meta.w; next.h = meta.h; next.v = meta.v;
      }
      if (p.choice === 'custom' && !next.id) throw userError_('Please choose your picture.');
      setSetting_('homePicture', next);
      if (old.id && old.id !== next.id) binImage_(old);
      auditLater_(ctx.user, 'edit', 'Settings', 'homePicture',
        { choice: old.choice, picture: imageAudit_(old).picture }, { choice: next.choice, picture: imageAudit_(next.id ? next : null).picture });
      flushAudit_();
      return { settings: appSettings_() };
    });
  });
}
