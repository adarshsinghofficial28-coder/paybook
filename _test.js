/* Functional test for PayClone core logic using mocked DOM/localStorage */
const fs = require('fs');

/* ---- localStorage mock ---- */
const store = {};
global.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};

/* ---- Element mock (Proxy that accepts anything) ---- */
function makeEl(id) {
  const el = {
    id,
    textContent: '',
    innerHTML: '',
    value: '',
    type: 'text',
    className: '',
    classList: {
      _set: new Set(),
      add(...c) { c.forEach(x => this._set.add(x)); },
      remove(...c) { c.forEach(x => this._set.delete(x)); },
      contains(c) { return this._set.has(c); },
      toggle(c) { this._set.has(c) ? this._set.delete(c) : this._set.add(c); }
    },
    reset() {},
    focus() {},
    addEventListener() {},
    setAttribute() {},
    style: {}
  };
  return new Proxy(el, {
    get(t, p) { if (p in t) return t[p]; return undefined; },
    set(t, p, v) { t[p] = v; return true; }
  });
}

const els = {};
const ids = ['toast','vnumPreview','signupForm','loginForm','suName','suEmail','suPassword','suBank',
  'loginId','loginPassword','homeUserName','homeAvatar','homeBalance','homeVnum','homeTxnList',
  'txnList','sendForm','sendTo','sendToInfo','sendAmount','sendNote','sendPin','qrName','qrVnum',
  'qrCodeBox','bankName','addAmount','addMoneyForm','profileAvatar','profileName','profileEmail',
  'profileVnum','profileBank','profileBalance','profileSince','pinModal','modalPin','reader',
  'tabLogin','tabSignup'];
ids.forEach(id => els[id] = makeEl(id));

global.document = {
  getElementById: id => els[id] || makeEl(id),
  querySelectorAll: () => [],
  addEventListener: () => {}
};
global.window = global;
global.navigator = {};
global.scrollTo = () => {};
global.QRCode = function () {};
global.Html5Qrcode = function () {};

/* ---- Load script.js ---- */
const src = fs.readFileSync('script.js', 'utf8');
eval(src);

/* ---- Tests ---- */
let pass = 0, fail = 0;
function assert(name, cond) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name); }
}

console.log('\n[1] Seed demo user');
seedDemoUser();
const demo = getUsers().find(u => u.virtualNumber === '9990000001');
assert('demo user created with vnum 9990000001', !!demo);
assert('demo wallet = 5000', demo.walletBalance === 5000);
assert('demo password = 1234', demo.password === '1234');

console.log('\n[2] Virtual number generation');
let v = generateVirtualNumber();
assert('10 digits', /^\d{10}$/.test(v));
assert('starts with 9', v[0] === '9');
assert('unique vs demo', v !== '9990000001');

console.log('\n[3] Signup');
els.suName.value = 'Priya Test';
els.suEmail.value = 'priya@test.com';
els.suPassword.value = '9876';
els.suBank.value = 'Children Bank of India';
handleSignup({ preventDefault() {} });
const priya = getUsers().find(u => u.email === 'priya@test.com');
assert('user created', !!priya);
assert('vnum is 10-digit', priya && /^\d{10}$/.test(priya.virtualNumber));
assert('session set', getSession() && getSession().vnum === priya.virtualNumber);
assert('initial balance 0', priya.walletBalance === 0);

console.log('\n[4] Duplicate email rejected');
const countBefore = getUsers().length;
els.suEmail.value = 'priya@test.com';
els.suName.value = 'Dup';
els.suPassword.value = '1111';
handleSignup({ preventDefault() {} });
assert('no duplicate user', getUsers().length === countBefore);

console.log('\n[5] Login');
clearSession();
els.loginId.value = 'priya@test.com';
els.loginPassword.value = 'wrong';
handleLogin({ preventDefault() {} });
assert('wrong password not logged in', !getSession());
els.loginPassword.value = '9876';
handleLogin({ preventDefault() {} });
assert('correct login sets session', getSession() && getSession().vnum === priya.virtualNumber);

console.log('\n[6] Add money (Children Bank of India)');
const priyaAfterAdd = getCurrentUser();
assert('current user is priya', priyaAfterAdd.virtualNumber === priya.virtualNumber);
doAddMoney(1000);
const afterAdd = getUsers().find(u => u.email === 'priya@test.com');
assert('balance +1000 = 1000', afterAdd.walletBalance === 1000);
assert('add txn logged', afterAdd.transactions.length === 1 && afterAdd.transactions[0].type === 'add');

console.log('\n[7] Send money number->number');
els.sendTo.value = '9990000001';       // demo user
els.sendAmount.value = '250';
els.sendNote.value = 'lunch';
els.sendPin.value = '9876';
processSend({ preventDefault() {} });
const priyaSent = getUsers().find(u => u.email === 'priya@test.com');
const demoSent = getUsers().find(u => u.virtualNumber === '9990000001');
assert('sender balance 755 after send (750 + 2% cashback)', priyaSent.walletBalance === 755);
assert('receiver balance 5250', demoSent.walletBalance === 5250);
assert('sender debit txn recorded', priyaSent.transactions.some(t => t.type === 'debit' && t.amount === 250 && t.to === 'demo@paybook'));
assert('receiver credit txn recorded', demoSent.transactions.some(t => t.type === 'credit' && t.amount === 250 && t.from === priya.upi));

console.log('\n[8] Reject self-transfer');
els.sendTo.value = priya.virtualNumber;
els.sendAmount.value = '100';
els.sendPin.value = '9876';
const balBefore = getCurrentUser().walletBalance;
processSend({ preventDefault() {} });
assert('balance unchanged', getUsers().find(u => u.email === 'priya@test.com').walletBalance === balBefore);

console.log('\n[9] Reject unknown number');
els.sendTo.value = '9000000000';
els.sendAmount.value = '100';
els.sendPin.value = '9876';
processSend({ preventDefault() {} });
assert('balance unchanged (unknown)', getUsers().find(u => u.email === 'priya@test.com').walletBalance === balBefore);

console.log('\n[10] Reject wrong PIN');
els.sendTo.value = '9990000001';
els.sendAmount.value = '50';
els.sendPin.value = '0000';
processSend({ preventDefault() {} });
assert('balance unchanged (bad pin)', getUsers().find(u => u.email === 'priya@test.com').walletBalance === balBefore);

console.log('\n[11] Reject insufficient funds');
els.sendTo.value = '9990000001';
els.sendAmount.value = '999999';
els.sendPin.value = '9876';
processSend({ preventDefault() {} });
assert('balance unchanged (no funds)', getUsers().find(u => u.email === 'priya@test.com').walletBalance === balBefore);

console.log('\n[12] Logout');
handleLogout();
assert('session cleared', !getSession());

console.log('\n=====================================');
console.log('RESULT: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

