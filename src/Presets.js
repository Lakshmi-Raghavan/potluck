/**
 * Presets.js: starting points for each kind of business, chosen in setup
 * ("What kind of business?"). A preset only fills in the first channels, stock
 * items, words and Home picture. Everything stays editable in More › Settings.
 */
var PRESETS_ = {
  food: {
    label: 'Restaurant / Food',
    words: { items: 'Menu items', item: 'menu item', unit: 'plates' },
    picture: 'kitchen',
    channels: [['Shop', 'direct', 0], ['Swiggy', 'platform', 30], ['Zomato', 'platform', 30]],
    stock: [['Parcel boxes', 'pcs', 20], ['Carry bags', 'pcs', 50]], // [name, unit, a usual warning level (not set at first)]
    expenses: ['Vegetables', 'Milk', 'Gas cylinder', 'Rice and dal', 'Cooking oil'],
    bills: ['Rent', 'Electricity', 'Helper salary']
  },
  making: {
    label: '3D printing / Making things',
    words: { items: 'Products', item: 'product', unit: 'pieces' },
    picture: 'crafts',
    channels: [['Direct orders', 'direct', 0], ['Instagram', 'direct', 0], ['WhatsApp', 'direct', 0]],
    stock: [['Filament', 'rolls', 2], ['Packing boxes', 'pcs', 10]],
    expenses: ['Filament', 'Courier', 'Spare parts', 'Packing tape', 'Paint'],
    bills: ['Rent', 'Electricity', 'Internet']
  },
  education: {
    label: 'Education / Classes',
    words: { items: 'Courses', item: 'course', unit: 'students' },
    picture: 'shop',
    channels: [['Classroom', 'direct', 0], ['Online', 'direct', 0]],
    stock: [['Notebooks', 'pcs', 10], ['Printouts', 'pages', 100]],
    expenses: ['Printing', 'Stationery', 'Snacks', 'Travel'],
    bills: ['Rent', 'Internet', 'Teacher salary']
  },
  shop: {
    label: 'Shop / Retail',
    words: { items: 'Products', item: 'product', unit: 'pieces' },
    picture: 'shop',
    channels: [['Counter', 'direct', 0], ['WhatsApp orders', 'direct', 0]],
    stock: [['Carry bags', 'pcs', 50]],
    expenses: ['New stock', 'Transport', 'Cleaning'],
    bills: ['Rent', 'Electricity', 'Staff salary']
  },
  other: {
    label: 'Other',
    words: { items: 'Items', item: 'item', unit: 'sold' },
    picture: 'shop',
    channels: [['Direct', 'direct', 0]],
    stock: [],
    expenses: ['Supplies', 'Transport'],
    bills: ['Rent']
  }
};

/** Words shown on screens. Businesses set up before 2.0 keep the 1.3 words. */
var DEFAULT_WORDS_ = { items: 'Menu items', item: 'menu item', unit: 'sold', expenses: [], bills: [] };

function wordsSetting_() {
  var w = getSetting_('words', null) || {};
  return {
    items: w.items || DEFAULT_WORDS_.items,
    item: w.item || DEFAULT_WORDS_.item,
    unit: w.unit || DEFAULT_WORDS_.unit,
    expenses: Array.isArray(w.expenses) ? w.expenses : [],
    bills: Array.isArray(w.bills) ? w.bills : []
  };
}

/** Checks words typed in Business details. */
function cleanWords_(w) {
  var list = function (a) {
    return (Array.isArray(a) ? a : []).map(function (x) { return cleanText_(x, 40); }).filter(Boolean).slice(0, 8);
  };
  var out = {
    items: cleanText_(w.items, 30), item: cleanText_(w.item, 30), unit: cleanText_(w.unit, 20),
    expenses: list(w.expenses), bills: list(w.bills)
  };
  if (!out.items || !out.item || !out.unit) throw userError_('Please fill in all three words.');
  return out;
}

function presetFor_(kind) { return PRESETS_[kind] || PRESETS_.other; }
