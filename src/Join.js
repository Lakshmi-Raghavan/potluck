/**
 * Join.js: joining a business with a code (see Phase 2).
 */

/** Is joining with a code switched on? (The Admin can switch it off.) */
function joiningOn_() { return getSetting_('joinOn', true) !== false; }
