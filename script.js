/* ==================== PayClone - Educational Paytm Clone (script.js) ==================== */
/* NOTE: This is a purely front-end, in-browser demo. All data is stored in localStorage.
   No real money, no real banking, QR and PIN are simulated for education only. */

const STORE_KEY = 'payclone_users';
const SESSION_KEY = 'payclone_session';

let html5Qr = null;          // QR scanner instance
let pendingAction = null;    // pending PIN-confirmed action

/* ---------------- Storage helpers ---------------- */
function getUsers() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; }
  catch (e) { return []; }
}
function saveUsers(users) { localStorage.setItem(STORE_KEY, JSON.stringify(users)); }

function getSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)); }
  catch (e) { return null; }
}
function setSession(vnum) { localStorage.setItem(SESSION_KEY, JSON.stringify({ vnum })); }
function clearSession() { localStorage.removeItem(SESSION_KEY); }

function getCurrentUser() {
  const s = getSession();
  if (!s) return null;
  return getUsers().find(u => u.virtualNumber === s.vnum) || null;
}

function updateUser(user) {
  const users = getUsers();
  const i = users.findIndex(u => u.virtualNumber === user.virtualNumber);
  if (i >= 0) users[i] = user;
  saveUsers(users);
}

/* ---------------- Seed demo user ---------------- */
function seedDemoUser() {
  let users = getUsers();
  if (!users.some(u => u.virtualNumber === '9990000001')) {
    users.push({
      id: 'u_demo',
      name: 'Demo User',
email: 'demo@paybook.in',
      password: '1234',
      pin: '1234',
virtualNumber: '9990000001',
      upi: 'demo@paybook',
      upiActive: true,
      soundOn: true,
      notifOn: true,
      bank: 'Children Bank of India',
      walletBalance: 5000,
      cashbackReceived: 0,
      createdAt: Date.now(),
      notifications: [],
      requests: [],
      transactions: [
        { id: 't1', type: 'add', amount: 5000, from: 'Children Bank of India', to: 'Wallet', note: 'Opening balance', date: Date.now(), status: 'success' }
      ]
    });
    saveUsers(users);
  }
}

/* ---------------- UPI ID generation ---------------- */
function generateUpi(name) {
  const base = (name || 'user').toLowerCase().replace(/[^a-z0-9]/g, '');
  const users = getUsers();
  let upi;
  do {
    upi = base + Math.floor(Math.random() * 1000) + '@paybook';
  } while (users.some(u => u.upi === upi));
  return upi;
}

/* ---------------- Virtual number generation ---------------- */
function generateVirtualNumber() {
  const users = getUsers();
  let num;
  do {
    // 10-digit number starting with 9 (like a real Indian mobile number)
    num = '9' + String(Math.floor(100000000 + Math.random() * 900000000));
  } while (users.some(u => u.virtualNumber === num));
  return num;
}

/* ---------------- Toast ---------------- */
let toastTimer = null;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ---------------- Screen navigation ---------------- */
function showScreen(id, initFn) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(id);
  if (target) target.classList.add('active');
  if (typeof initFn === 'function') initFn();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goHome() {
  stopScanner();
  refreshHome();
  showScreen('homeScreen');
}

/* ---------------- Auth --------------- */
function switchTab(which) {
  const loginTab = document.getElementById('tabLogin');
  const signTab = document.getElementById('tabSignup');
  const loginForm = document.getElementById('loginForm');
  const signForm = document.getElementById('signupForm');
  if (which === 'login') {
    loginTab.classList.add('active');
    signTab.classList.remove('active');
    loginForm.classList.remove('hidden');
    signForm.classList.add('hidden');
  } else {
    signTab.classList.add('active');
    loginTab.classList.remove('active');
    signForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
    document.getElementById('vnumPreview').textContent = generateVirtualNumber();
  }
}

function togglePwd(inputId, btn) {
  const input = document.getElementById(inputId);
  input.type = input.type === 'password' ? 'text' : 'password';
  btn.textContent = input.type === 'password' ? '👁' : '🙈';
}

function handleSignup(e) {
  e.preventDefault();
  const name = document.getElementById('suName').value.trim();
  const email = document.getElementById('suEmail').value.trim().toLowerCase();
  const password = document.getElementById('suPassword').value;
  const bank = document.getElementById('suBank').value;

  const users = getUsers();
  if (users.some(u => u.email === email)) {
    toast('Email already registered. Please login.');
    return;
  }

  const vnum = generateVirtualNumber();
  const upiId = generateUpi(name.split(' ')[0]);
  const user = {
    id: 'u_' + Date.now(),
    name,
    email,
    password,
    pin: password.slice(0, 4),
    virtualNumber: vnum,
    upi: upiId,
    upiActive: true,
    soundOn: true,
    notifOn: true,
    bank,
    walletBalance: 0,
    cashbackReceived: 0,
    createdAt: Date.now(),
    notifications: [],
    requests: [],
    transactions: []
  };
  users.push(user);
  saveUsers(users);
addNotification(user, '🎉', 'Welcome to PayBook!', 'Your UPI ID is ' + upiId + '. Share it with friends to receive money.');
  setSession(vnum);
  toast('🎉 Account created! Your virtual number: ' + vnum);
  document.getElementById('signupForm').reset();
  goHome();
}

function handleLogin(e) {
  e.preventDefault();
  const id = document.getElementById('loginId').value.trim().toLowerCase();
  const password = document.getElementById('loginPassword').value;
  const users = getUsers();

  const user = users.find(u =>
    u.virtualNumber === id || u.email === id.toLowerCase()
  );
  if (!user) { toast('User not found. Please sign up.'); return; }
  if (user.password !== password) { toast('Incorrect password.'); return; }

  setSession(user.virtualNumber);
  document.getElementById('loginForm').reset();
  goHome();
}

function handleLogout() {
  stopScanner();
  clearSession();
  showScreen('authScreen');
  toast('Logged out. See you soon 👋');
}

/* ---------------- Helpers ---------------- */
function money(n) {
  return '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function initials(name) {
  return (name || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';
}

function formatDate(ts) {
  const d = new Date(ts);
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function makeId() { return 'T' + Date.now().toString(36).toUpperCase(); }

// Generates a unique payment transaction / reference ID (PayBook-style)
function genTxnId() {
  return 'PB' + Date.now().toString(36).toUpperCase() +
         Math.floor(Math.random() * 1000).toString().padStart(3, '0');
}

/* ---------------- Shared helpers (UPI / notifications / cashback) ---------------- */
function findUserByIdentifier(identifier) {
  const id = String(identifier || '').trim().toLowerCase();
  if (!id) return null;
  return getUsers().find(u =>
    u.virtualNumber === id ||
    (u.upi || '').toLowerCase() === id ||
    (u.email || '').toLowerCase() === id
  ) || null;
}

function addNotification(user, icon, title, text) {
  if (!user.notifications) user.notifications = [];
  user.notifications.unshift({
    id: makeId(), icon, title, text, date: Date.now(), read: false
  });
  if (user.notifications.length > 30) user.notifications.length = 30;
}

function unreadCount(user) {
  return (user.notifications || []).filter(n => !n.read).length;
}

function grantCashback(user, amount, note) {
  const cb = Math.round((amount * 0.02) * 100) / 100; // 2% cashback
  if (cb <= 0) return;
  user.walletBalance = Math.round((user.walletBalance + cb) * 100) / 100;
  user.cashbackReceived = Math.round((user.cashbackReceived + cb) * 100) / 100;
  user.transactions.push({
    id: makeId(), type: 'cashback', amount: cb,
    from: 'PayBook Cashback', to: 'Wallet', note: note || 'Cashback reward',
    date: Date.now(), status: 'success'
  });
  addNotification(user, '🎁', 'Cashback credited!', 'You earned ₹' + cb.toLocaleString('en-IN') + ' cashback (' + (note || 'reward') + ').');
}

/* ---------------- Home dashboard ---------------- */
function refreshHome() {
  const u = getCurrentUser();
  if (!u) { showScreen('authScreen'); return; }

  document.getElementById('homeUserName').textContent = u.name.split(' ')[0];
  document.getElementById('homeAvatar').textContent = initials(u.name);
  document.getElementById('homeBalance').textContent = money(u.walletBalance);
  document.getElementById('homeVnum').textContent = 'Virtual No: ' + u.virtualNumber;

  renderTxnList(u.transactions, 'homeTxnList', 4);
  renderContacts(u);
  renderNotifDot();
}

function renderTxnList(txns, containerId, limit) {
  const el = document.getElementById(containerId);
  if (!txns || txns.length === 0) {
    el.innerHTML = `<div class="empty-state"><span class="big">🧾</span>No transactions yet.<br/>Send or receive money to get started!</div>`;
    return;
  }
  const list = [...txns].reverse().slice(0, limit || txns.length);
  el.innerHTML = list.map(t => txnHtml(t)).join('');
}

function txnHtml(t) {
  let icon = '⬇️', iconClass = 'credit', sign = '+', title, sub;
  if (t.type === 'cashback') {
    icon = '🎁'; iconClass = 'credit'; sign = '+';
    title = 'Cashback Earned';
    sub = t.note || 'PayClone Cashback';
  } else if (t.type === 'add') {
    icon = '🏦'; iconClass = 'add'; sign = '+';
    title = 'Added to Wallet';
    sub = t.note || t.from || 'Children Bank of India';
  } else if (t.type === 'debit') {
    icon = '⬆️'; iconClass = 'debit'; sign = '−';
    title = t.toName ? 'Sent to ' + t.toName : 'Sent to ' + t.to;
    sub = 'To: ' + t.to + (t.note ? ' · ' + t.note : '');
  } else {
    icon = '⬇️'; iconClass = 'credit'; sign = '+';
    title = t.fromName ? 'Received from ' + t.fromName : 'Received from ' + t.from;
    sub = 'From: ' + t.from + (t.note ? ' · ' + t.note : '');
  }
  return `
    <div class="txn-item">
      <div class="txn-icon ${iconClass}">${icon}</div>
      <div class="txn-mid">
        <div class="txn-title">${title}</div>
        <div class="txn-sub">${sub} · ${formatDate(t.date)}</div>
      </div>
      <div>
        <div class="txn-amount ${t.type === 'debit' ? 'debit' : (t.type === 'add' ? 'add' : 'credit')}">${sign}${money(t.amount)}</div>
        <div class="txn-status">● ${t.status || 'success'}</div>
      </div>
    </div>`;
}

function loadPassbook() {
  const u = getCurrentUser();
  if (!u) return;
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  let sent = 0, recv = 0, cb = 0;
  (u.transactions || []).forEach(t => {
    if (t.date < monthStart) return;
    if (t.type === 'debit') sent += t.amount;
    else if (t.type === 'credit') recv += t.amount;
    else if (t.type === 'cashback') cb += t.amount;
  });
  document.getElementById('pbSent').textContent = money(sent);
  document.getElementById('pbReceived').textContent = money(recv);
  document.getElementById('pbCashback').textContent = money(cb);
  renderTxnList(u.transactions, 'txnList', 200);
}

/* ---------------- Contacts (quick send) ---------------- */
function renderContacts(u) {
  const el = document.getElementById('contactList');
  const others = getUsers().filter(x => x.virtualNumber !== u.virtualNumber);
  const recent = (u.transactions || [])
    .filter(t => t.type === 'debit' || t.type === 'credit')
    .map(t => t.toName || t.fromName)
    .filter(Boolean);
  const uniqueNames = [...new Set(recent)].slice(0, 3);
  const contacts = [];
  uniqueNames.forEach(n => {
    const c = others.find(o => o.name === n);
    if (c) contacts.push(c);
  });
  others.forEach(o => {
    if (!contacts.includes(o)) contacts.push(o);
  });
  const shown = contacts.slice(0, 5);

  if (shown.length === 0) {
    el.innerHTML = '<div class="contact-chip" onclick="toast(\'No other users yet — sign up a friend!\')"><div class="contact-avatar">+</div><span>Add user</span></div>';
    return;
  }
  el.innerHTML = shown.map(c => `
    <button class="contact-chip" onclick="quickSend('${c.upi || c.virtualNumber}')">
      <div class="contact-avatar">${initials(c.name)}</div><span>${c.name.split(' ')[0]}</span>
    </button>`).join('');
}

function quickSend(upi) {
  showSendMoney();
  document.getElementById('sendTo').value = upi;
  showRecipientInfo();
}

/* ---------------- Offers ---------------- */
function showOffers() {
  const offers = [
    { icon: '🎁', title: '2% Cashback on Sends', desc: 'Earn instant cashback on every money transfer. No minimum spend.', tag: 'LIVE' },
    { icon: '📱', title: '₹10 off Mobile Recharge', desc: 'Flat ₹10 cashback on recharge above ₹100.', tag: 'TODAY' },
    { icon: '💡', title: '5% off Electricity Bills', desc: 'Get 5% cashback capped at ₹50 on bill payments.', tag: 'WEEK' },
    { icon: '📺', title: 'DTH ₹20 Cashback', desc: 'Recharge DTH of ₹200+ and get ₹20 back.', tag: 'LIMITED' },
    { icon: '🔥', title: 'Gas Bill Bonus', desc: '₹25 cashback on gas bill payment above ₹500.', tag: 'NEW' },
    { icon: '🧾', title: 'Refer & Earn ₹50', desc: 'Invite a friend — you both get ₹50 cashback.', tag: 'REFER' }
  ];
  document.getElementById('offerList').innerHTML = offers.map(o => `
    <div class="offer-card">
      <div class="offer-icon">${o.icon}</div>
      <div>
        <strong>${o.title}</strong>
        <p>${o.desc}</p>
      </div>
      <span class="off-tag">${o.tag}</span>
    </div>`).join('');
  showScreen('offersScreen');
}

/* ---------------- Recharge & Bills ---------------- */
const RECHARGE_META = {
  mobile: { title: 'Mobile Recharge', icon: '📱', label: 'Mobile Number', placeholder: 'Enter 10-digit mobile number' },
  electricity: { title: 'Electricity Bill', icon: '💡', label: 'Consumer Number', placeholder: 'Enter consumer number' },
  dth: { title: 'DTH Recharge', icon: '📺', label: 'Viewer / Subscriber ID', placeholder: 'Enter subscriber ID' },
  gas: { title: 'Gas Bill', icon: '🔥', label: 'Gas Consumer Number', placeholder: 'Enter consumer number' }
};
let rechargeType = 'mobile';

function openRecharge(type) {
  const meta = RECHARGE_META[type] || RECHARGE_META.mobile;
  rechargeType = type;
  document.getElementById('rechargeTitle').textContent = meta.title;
  document.getElementById('rechargeNumLabel').textContent = meta.label;
  document.getElementById('rechargeNum').placeholder = meta.placeholder;
  document.getElementById('rechargeChip').innerHTML = `
    <span class="bank-logo">${meta.icon}</span>
    <div><p class="bank-name">${meta.title}</p><p class="bank-acct">Pay from PayClone Wallet</p></div>`;
  document.getElementById('rechargeForm').reset();
  showScreen('rechargeScreen');
}

function setRechargeAmount(v) {
  document.getElementById('rechargeAmount').value = v;
}

function processRecharge(e) {
  e.preventDefault();
  const u = getCurrentUser();
  if (!u) return;
  const num = document.getElementById('rechargeNum').value.trim();
  const amount = parseFloat(document.getElementById('rechargeAmount').value);
  if (rechargeType === 'mobile' && !/^\d{10}$/.test(num)) { toast('Enter a valid 10-digit mobile number.'); return; }
  if (!num) { toast('Please enter the required number.'); return; }
  if (!amount || amount <= 0) { toast('Enter a valid amount.'); return; }
  if (amount > u.walletBalance) { toast('Insufficient wallet balance!'); return; }

  const meta = RECHARGE_META[rechargeType];
  const ts = Date.now();
  u.walletBalance = Math.round((u.walletBalance - amount) * 100) / 100;
  u.transactions.push({
    id: makeId(), type: 'debit', amount,
    to: meta.title, toName: meta.title,
    note: num, date: ts, status: 'success'
  });

  // Cashback on recharge
  const prevBal = u.walletBalance;
  grantCashback(u, amount, 'Recharge reward');
  const cb = Math.round((u.walletBalance - prevBal) * 100) / 100;

  addNotification(u, meta.icon, meta.title + ' successful', 'Your ' + meta.title.toLowerCase() + ' of ₹' + amount.toLocaleString('en-IN') + ' is done.' + (cb > 0 ? ' Earned ₹' + cb + ' cashback!' : ''));

  updateUser(u);
  document.getElementById('rechargeForm').reset();
  showPaySuccess(amount, meta.title, num, 'Recharge', cb);
}

/* ---------------- Payment Requests ---------------- */
function showRequests() {
  const u = getCurrentUser();
  if (!u) return;
  document.getElementById('incomingRequests').innerHTML = renderRequests(u);
  document.getElementById('requestsScreen').classList.remove('hidden');
  showScreen('requestsScreen');
}

function renderRequests(u) {
  const reqs = (u.requests || []).filter(r => r.status === 'pending');
  if (reqs.length === 0) return '<div class="empty-state"><span class="big">📭</span>No pending requests.</div>';
  return reqs.map(r => `
    <div class="req-card">
      <div class="req-mid">
        <div class="req-title">${r.fromName} requested ₹${r.amount.toLocaleString('en-IN')}</div>
        <div class="req-sub">${r.note || 'Request money'} · ${formatDate(r.date)}</div>
      </div>
      <div class="req-actions">
        <button class="btn-secondary" onclick="declineRequest('${r.id}')">Decline</button>
        <button class="btn-primary" onclick="acceptRequest('${r.id}')">Pay</button>
      </div>
    </div>`).join('');
}

function createRequest(e) {
  e.preventDefault();
  const u = getCurrentUser();
  if (!u) return;
  const to = document.getElementById('reqTo').value.trim();
  const amount = parseFloat(document.getElementById('reqAmount').value);
  const note = document.getElementById('reqNote').value.trim();
  const target = findUserByIdentifier(to);
  if (u.upiActive === false) { toast('🔷 Activate your UPI in Settings to send requests.'); return; }
  if (!target) { toast('No PayClone user found with that UPI / number.'); return; }
  if (target.virtualNumber === u.virtualNumber) { toast("You can't request from yourself!"); return; }
  if (!amount || amount <= 0) { toast('Enter a valid amount.'); return; }

  if (!target.requests) target.requests = [];
  target.requests.push({ id: makeId(), fromVnum: u.virtualNumber, fromName: u.name, amount, note, date: Date.now(), status: 'pending' });
  addNotification(target, '🧾', 'Money requested', u.name + ' requested ₹' + amount.toLocaleString('en-IN') + (note ? ' · ' + note : ''));
  updateUser(target);

  document.getElementById('requestForm').reset();
  toast('✅ Request sent to ' + target.name);
  goHome();
}

function acceptRequest(id) {
  const u = getCurrentUser();
  if (!u) return;
  const req = (u.requests || []).find(r => r.id === id);
  if (!req) return;
  const sender = getUsers().find(x => x.virtualNumber === req.fromVnum);
  if (!sender) { toast('Sender account not found.'); return; }
  if (req.amount > u.walletBalance) { toast('Insufficient balance to pay this request.'); return; }

  req.status = 'accepted';
  u.walletBalance = Math.round((u.walletBalance - req.amount) * 100) / 100;
  sender.walletBalance = Math.round((sender.walletBalance + req.amount) * 100) / 100;

  const ts = Date.now();
  u.transactions.push({ id: makeId(), type: 'debit', amount: req.amount, to: sender.upi || sender.virtualNumber, toName: sender.name, note: req.note || 'Request payment', date: ts, status: 'success' });
  sender.transactions.push({ id: makeId(), type: 'credit', amount: req.amount, from: u.upi || u.virtualNumber, fromName: u.name, note: req.note || 'Request payment', date: ts, status: 'success' });

  addNotification(u, '⬆️', 'Request paid', 'You paid ₹' + req.amount.toLocaleString('en-IN') + ' to ' + sender.name);
  addNotification(sender, '⬇️', 'Request fulfilled', sender.name + ' paid you ₹' + req.amount.toLocaleString('en-IN'));

  updateUser(u);
  updateUser(sender);
  document.getElementById('incomingRequests').innerHTML = renderRequests(u);
  toast('✅ Paid ₹' + req.amount.toLocaleString('en-IN') + ' to ' + sender.name);
  goHome();
}

function declineRequest(id) {
  const u = getCurrentUser();
  if (!u) return;
  const req = (u.requests || []).find(r => r.id === id);
  if (!req) return;
  const sender = getUsers().find(x => x.virtualNumber === req.fromVnum);
  req.status = 'declined';
  if (sender) {
    addNotification(sender, '↩️', 'Request declined', u.name + ' declined your request of ₹' + req.amount.toLocaleString('en-IN'));
    updateUser(sender);
  }
  updateUser(u);
  document.getElementById('incomingRequests').innerHTML = renderRequests(u);
  toast('Request declined.');
}

/* ---------------- Notifications ---------------- */
function renderNotifDot() {
  const u = getCurrentUser();
  const dot = document.getElementById('notifDot');
  if (u && unreadCount(u) > 0) dot.classList.add('show');
  else dot.classList.remove('show');
}

function showNotifs() {
  const u = getCurrentUser();
  if (!u) return;
  const list = u.notifications || [];
  if (list.length === 0) {
    document.getElementById('notifList').innerHTML = '<div class="empty-state"><span class="big">🔔</span>No notifications yet.</div>';
  } else {
    document.getElementById('notifList').innerHTML = list.map(n => `
      <div class="notif-item">
        <div class="notif-icon">${n.icon}</div>
        <div>
          <strong>${n.title}</strong>
          <p>${n.text}</p>
          <div class="notif-time">${formatDate(n.date)}</div>
        </div>
      </div>`).join('');
  }
  (u.notifications || []).forEach(n => n.read = true);
  updateUser(u);
  renderNotifDot();
  showScreen('notifScreen');
}

/* ---------------- Send money (number to number) ---------------- */
function showSendMoney() {
  document.getElementById('sendForm').reset();
  document.getElementById('sendToInfo').classList.add('hidden');
  showScreen('sendMoneyScreen');
}

function showRecipientInfo() {
  const val = document.getElementById('sendTo').value.trim();
  const infoEl = document.getElementById('sendToInfo');
  const rec = findUserByIdentifier(val);
  const me = getCurrentUser();
  const isVnum = /^\d{10}$/.test(val);

  if (rec && me && rec.virtualNumber !== me.virtualNumber) {
    infoEl.classList.remove('hidden');
    infoEl.innerHTML = `👤 ${rec.name} — will receive money`;
  } else if (me && ((isVnum && val === me.virtualNumber) || (val.toLowerCase() === (me.upi || '').toLowerCase()))) {
    infoEl.classList.remove('hidden');
    infoEl.innerHTML = `⚠️ You can't send money to yourself`;
  } else if (val && !rec) {
    infoEl.classList.remove('hidden');
    infoEl.innerHTML = `❓ No PayClone user found with "${val}"`;
  } else {
    infoEl.classList.add('hidden');
  }
}

function processSend(e) {
  e.preventDefault();
  const u = getCurrentUser();
  if (!u) return;

  const to = document.getElementById('sendTo').value.trim();
  const amount = parseFloat(document.getElementById('sendAmount').value);
  const note = document.getElementById('sendNote').value.trim();
  const pin = document.getElementById('sendPin').value;

  const recipient = findUserByIdentifier(to);

  if (!to) { toast('Please enter a UPI ID or virtual number.'); return; }
  if (u.upiActive === false) { toast('🔷 Activate your UPI in Settings to send money.'); return; }
  if (to.toLowerCase() === (u.upi || '').toLowerCase() || to === u.virtualNumber) { toast("You can't send money to yourself!"); return; }
  if (!recipient) { toast('No PayClone user found with this UPI ID / number.'); return; }
  if (!amount || amount <= 0) { toast('Enter a valid amount.'); return; }
  if (amount > u.walletBalance) { toast('Insufficient wallet balance!'); return; }
  if (pin !== u.pin) { toast('Incorrect 4-digit PIN!'); return; }

const ts = Date.now();
  const txnId = genTxnId();
  u.walletBalance = Math.round((u.walletBalance - amount) * 100) / 100;
  recipient.walletBalance = Math.round((recipient.walletBalance + amount) * 100) / 100;

  u.transactions.push({
    id: makeId(), txnId, type: 'debit', amount,
    to: recipient.upi || recipient.virtualNumber, toName: recipient.name,
    note, date: ts, status: 'success'
  });
  recipient.transactions.push({
    id: makeId(), txnId, type: 'credit', amount,
    from: u.upi || u.virtualNumber, fromName: u.name,
    note, date: ts, status: 'success'
  });

  // Notifications for both parties
  addNotification(u, '⬆️', 'Payment sent', 'You sent ₹' + amount.toLocaleString('en-IN') + ' to ' + recipient.name + (note ? ' · ' + note : ''));
  addNotification(recipient, '⬇️', 'Payment received', 'You received ₹' + amount.toLocaleString('en-IN') + ' from ' + u.name + (note ? ' · ' + note : ''));

  // Cashback reward for the sender (2%)
  const prevBal = u.walletBalance;
  grantCashback(u, amount, 'Send reward');
  const cb = Math.round((prevBal >= 0 ? (u.walletBalance - prevBal) : 0) * 100) / 100;

  updateUser(u);
  updateUser(recipient);

  document.getElementById('sendForm').reset();
  showPaySuccess(amount, recipient.name, to, note, cb, txnId);
}

/* ---------------- My QR (Receive money) ---------------- */
function showMyQR() {
  const u = getCurrentUser();
  if (!u) return;

  document.getElementById('qrName').textContent = u.name;
  document.getElementById('qrVnum').textContent = u.virtualNumber;
  const box = document.getElementById('qrCodeBox');
  box.innerHTML = '';

  if (window.QRCode) {
    new QRCode(box, {
      text: 'PAYCLONE:' + u.virtualNumber,
      width: 210,
      height: 210,
      colorDark: '#002970',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.M
    });
  } else {
    box.innerHTML = '<div style="padding:50px;font-size:13px;color:#71809d">QR library not loaded.<br>Check internet connection.</div>';
  }
  showScreen('myQrScreen');
}

function copyVnum() {
  const u = getCurrentUser();
  if (!u) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(u.virtualNumber).then(() => toast('📋 Number copied: ' + u.virtualNumber));
  } else {
    toast('Your number: ' + u.virtualNumber);
  }
}

/* ---------------- QR scanning ---------------- */
function startScanner(onText) {
  showScreen('scanScreen');
  if (!window.Html5Qrcode) {
    toast('❌ QR scanner library not loaded. Check internet.');
    return;
  }
  stopScanner();
  html5Qr = new Html5Qrcode('reader');
  html5Qr.start(
    { facingMode: 'environment' },
    { fps: 10, qrbox: { width: 220, height: 220 } },
    function (decodedText) {
      stopScanner();
      onText(decodedText);
    },
    function () { /* per-frame callback, ignore */ }
  ).catch(function (err) {
    toast('❌ Camera error: ' + (err && err.message ? err.message : 'could not start camera'));
    html5Qr = null;
  });
}

function stopScanner() {
  if (html5Qr) {
    try {
      html5Qr.stop().then(() => {
        try { html5Qr.clear(); } catch (e) {}
      }).catch(() => {});
    } catch (e) {}
    html5Qr = null;
  }
}

function cancelScan() { stopScanner(); goHome(); }

function initScan() { startScanner(fillSendFromScan); }

function scanToFill() { startScanner(fillSendFromScan); }

function fillSendFromScan(raw) {
  const num = String(raw || '').replace(/[^0-9]/g, '');
  const me = getCurrentUser();
  if (num.length !== 10) {
    toast('❌ Not a PayClone QR. Try again.');
    goHome();
    return;
  }
  if (me && num === me.virtualNumber) {
    toast("⚠️ That's your own QR!");
    goHome();
    return;
  }
  document.getElementById('sendForm').reset();
  document.getElementById('sendTo').value = num;
  document.getElementById('sendToInfo').classList.add('hidden');
  showScreen('sendMoneyScreen');
  showRecipientInfo();
}

/* ---------------- Add money (Children Bank of India) ---------------- */
function initAddMoney() {
  const u = getCurrentUser();
  if (!u) return;
  document.getElementById('bankName').textContent = u.bank || 'Children Bank of India';
  document.getElementById('addAmount').value = '';
}

function setAmount(v) {
  document.getElementById('addAmount').value = v;
}

function processAddMoney(e) {
  e.preventDefault();
  const amount = parseFloat(document.getElementById('addAmount').value);
  if (!amount || amount <= 0) { toast('Enter a valid amount.'); return; }
  if (amount > 100000) { toast('Max ₹1,00,00000000000000000000 per transaction (demo).'); return; }
  pendingAction = { type: 'add', amount };
  openPinModal();
}

function doAddMoney(amount) {
  const u = getCurrentUser();
  if (!u) return;
  u.walletBalance = Math.round((u.walletBalance + amount) * 100) / 100;
  u.transactions.push({
    id: makeId(), type: 'add', amount,
    from: u.bank || 'Children Bank of India',
    note: 'Added from bank', date: Date.now(), status: 'success'
  });
  updateUser(u);
  document.getElementById('addMoneyForm').reset();
  toast('🏦 ₹' + amount.toLocaleString('en-IN') + ' added to wallet!');
  goHome();
}

/* ---------------- PIN modal ---------------- */
function openPinModal() {
  document.getElementById('modalPin').value = '';
  document.getElementById('pinModal').classList.remove('hidden');
  setTimeout(() => document.getElementById('modalPin').focus(), 100);
}

function closePinModal() {
  document.getElementById('pinModal').classList.add('hidden');
  pendingAction = null;
}

function confirmPinAction() {
  const u = getCurrentUser();
  const pin = document.getElementById('modalPin').value;
  if (!u) { closePinModal(); return; }
  if (pin !== u.pin) { toast('❌ Incorrect PIN'); return; }
  if (pendingAction && pendingAction.type === 'add') {
    const amt = pendingAction.amount;
    pendingAction = null;
    closePinModal();
    doAddMoney(amt);
  } else {
    closePinModal();
  }
}

/* ---------------- Profile ---------------- */
function showProfile() {
  const u = getCurrentUser();
  if (!u) return;
  document.getElementById('profileAvatar').textContent = initials(u.name);
  document.getElementById('profileName').textContent = u.name;
  document.getElementById('profileEmail').textContent = u.email;
  document.getElementById('profileUpi').textContent = u.upi || '—';
  document.getElementById('profileVnum').textContent = u.virtualNumber;
  document.getElementById('profileBank').textContent = u.bank || 'Children Bank of India';
  document.getElementById('profileBalance').textContent = money(u.walletBalance);
  document.getElementById('profileSince').textContent = new Date(u.createdAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });
  showScreen('profileScreen');
}

/* ---------------- Payment success overlay + sound ---------------- */
function playSendSound() {
  const cu = getCurrentUser();
  if (cu && cu.soundOn === false) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // A pleasant "whoosh" (noise sweep) to open the sound
    const bufferSize = ctx.sampleRate * 0.35;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(400, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.3);
    filter.Q.value = 1.2;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.35, now + 0.08);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    noise.connect(filter).connect(noiseGain).connect(ctx.destination);
    noise.start(now);

    // Success chime: a soft ascending arpeggio (C5 -> E5 -> G5 -> C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t = now + 0.28 + i * 0.09;
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.28, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  } catch (e) { /* audio unsupported — animation still shows */ }
}

function showPaySuccess(amount, toName, toVnum, note, cashback, txnId) {
  document.getElementById('procAmount').textContent = money(amount);
  const proc = document.getElementById('payProcessing');
  proc.classList.remove('hidden');

  // Show the processing animation for 3 seconds, then reveal the success screen
  setTimeout(function () {
    proc.classList.add('hidden');
    document.getElementById('payAmount').textContent = money(amount);
    document.getElementById('payTo').textContent = 'to ' + (toName || toVnum);
    document.getElementById('payNote').textContent = (note ? (note + ' · ') : '') + (cashback > 0 ? '🎁 +' + money(cashback) + ' cashback' : '');
    document.getElementById('payTxnId').textContent = txnId || '—';
    const overlay = document.getElementById('paySuccess');
    overlay.classList.remove('hidden');
    playSendSound();
  }, 3000);
}

function closePaySuccess() {
  document.getElementById('paySuccess').classList.add('hidden');
  toast('✅ Money sent successfully!');
  goHome();
}

/* ---------------- Payment received overlay + invoice ---------------- */
let lastInvoice = null;

function showMoneyReceived(amount, fromName, note, txnId) {
  document.getElementById('recvAmount').textContent = money(amount);
  document.getElementById('recvFrom').textContent = 'from ' + (fromName || 'User');
  document.getElementById('recvNote').textContent = note || '';
  document.getElementById('recvTxnId').textContent = txnId || '—';
  lastInvoice = { amount, fromName, toName: getCurrentUser().name, note, txnId, type: 'credit' };
  const overlay = document.getElementById('payReceived');
  overlay.classList.remove('hidden');
  playReceivedSound();
}

function closeReceived() {
  document.getElementById('payReceived').classList.add('hidden');
  lastInvoice = null;
  goHome();
}

function playReceivedSound() {
  const cu = getCurrentUser();
  if (cu && cu.soundOn === false) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    // Two cheerful "coin" blips for received money
    const freq = [880, 1174.66];
    freq.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t = now + i * 0.22;
      osc.type = 'triangle';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  } catch (e) { /* audio unsupported */ }
}

/* ---------------- Invoice generation ---------------- */
function downloadInvoice() {
  const u = getCurrentUser();
  if (!u) return;
  const txnId = document.getElementById('payTxnId').textContent !== '—'
    ? document.getElementById('payTxnId').textContent
    : document.getElementById('recvTxnId').textContent;
  const amount = parseFloat(document.getElementById('payAmount').textContent.replace(/[^0-9.]/g, '')) ||
                 parseFloat(document.getElementById('recvAmount').textContent.replace(/[^0-9.]/g, ''));
  const isSend = !document.getElementById('paySuccess').classList.contains('hidden');

  const fromName = isSend ? u.name : document.getElementById('recvFrom').textContent.replace('from ', '');
  const toName = isSend ? document.getElementById('payTo').textContent.replace('to ', '') : u.name;
  const note = document.getElementById('payNote').textContent || document.getElementById('recvNote').textContent || '';

  const lines = [
    '==============================================',
    '            PayBook Payment Invoice          ',
    '==============================================',
    '  Date    : ' + new Date().toLocaleString('en-IN'),
    '  Txn ID  : ' + (txnId !== '—' ? txnId : genTxnId()),
'  UPI Ref : ' + (u.upi || '—'),
    '------------------------------------------------',
    '  Type    : ' + (isSend ? 'PAYMENT SENT' : 'PAYMENT RECEIVED'),
    '  Amount  : ' + money(amount),
    '  From    : ' + fromName,
    '  To      : ' + toName,
    '  Note    : ' + (note || '-'),
    '------------------------------------------------',
    '  Status  : SUCCESS',
    '  Thank you for using PayBook!',
    '=============================================='
  ].join('\n');

  const blob = new Blob([lines], { type: 'text/plain' });
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = 'PayBook_Invoice_' + (txnId !== '—' ? txnId : Date.now()) + '.txt';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('🧾 Invoice downloaded');
}

/* ---------------- Settings ---------------- */
function showSettings() {
  const u = getCurrentUser();
  if (!u) return;

  const upiToggle = document.getElementById('upiToggle');
  const soundToggle = document.getElementById('soundToggle');
  const notifToggle = document.getElementById('notifToggle');

  document.getElementById('settingUpi').textContent = u.upi || '—';
  upiToggle.checked = u.upiActive !== false;
  soundToggle.checked = u.soundOn !== false;
  notifToggle.checked = u.notifOn !== false;

  showScreen('settingsScreen');
}

function toggleUpi() {
  const u = getCurrentUser();
  if (!u) return;
  const on = document.getElementById('upiToggle').checked;
  u.upiActive = on;
  updateUser(u);
  if (on) {
    addNotification(u, '🔷', 'UPI activated', 'Your UPI ID ' + (u.upi || '') + ' is now active. Start sending & receiving money!');
    updateUser(u);
    toast('🔷 UPI activated: ' + u.upi);
  } else {
    toast('UPI deactivated.');
  }
}

/* ---------------- Create / Change UPI ID ---------------- */
function showCreateUpi() {
  const u = getCurrentUser();
  if (!u) return;
  const handle = (u.upi || '').replace(/@paybook$/i, '');
  document.getElementById('cuHandle').value = handle;
  updateUpiPreview();
  document.getElementById('createUpiModal').classList.remove('hidden');
  setTimeout(() => document.getElementById('cuHandle').focus(), 100);
}

function closeCreateUpiModal() {
  document.getElementById('createUpiModal').classList.add('hidden');
}

function updateUpiPreview() {
  const handle = document.getElementById('cuHandle').value.trim();
  const preview = document.getElementById('cuPreview');
  preview.textContent = (handle ? handle + '@' : '') + 'paybook';
}

function confirmCreateUpi() {
  const u = getCurrentUser();
  if (!u) { closeCreateUpiModal(); return; }
  const raw = document.getElementById('cuHandle').value.trim();
  const handle = raw.replace(/[^a-z0-9._]/gi, '').toLowerCase();
  if (!/^[a-z0-9._]{3,20}$/.test(handle)) {
    toast('❌ Handle must be 3-20 chars (letters, digits, dot, underscore).');
    return;
  }
  const newUpi = handle + '@paybook';
  const users = getUsers();
  if (users.some(x => (x.upi || '').toLowerCase() === newUpi && x.virtualNumber !== u.virtualNumber)) {
    toast('❌ This UPI ID is already taken. Try another.');
    return;
  }
  u.upi = newUpi;
  u.upiActive = true;
  updateUser(u);
  document.getElementById('upiToggle').checked = true;
  document.getElementById('settingUpi').textContent = u.upi;
  closeCreateUpiModal();
  addNotification(u, '🔷', 'UPI ID updated', 'Your new UPI ID is ' + newUpi);
  updateUser(u);
  toast('✅ UPI ID set: ' + newUpi);
}

function toggleSound() {
  const u = getCurrentUser();
  if (!u) return;
  u.soundOn = document.getElementById('soundToggle').checked;
  updateUser(u);
  toast(u.soundOn ? '🔊 Sound effects on' : '🔇 Sound effects off');
}

function toggleNotif() {
  const u = getCurrentUser();
  if (!u) return;
  u.notifOn = document.getElementById('notifToggle').checked;
  updateUser(u);
  toast(u.notifOn ? '🔔 Notifications on' : '🔕 Notifications off');
}

/* ---------------- Change PIN ---------------- */
function showPinModal() {
  document.getElementById('cpCurrent').value = '';
  document.getElementById('cpNew').value = '';
  document.getElementById('cpConfirm').value = '';
  document.getElementById('changePinModal').classList.remove('hidden');
}

function closeChangePinModal() {
  document.getElementById('changePinModal').classList.add('hidden');
}

function confirmChangePin() {
  const u = getCurrentUser();
  if (!u) { closeChangePinModal(); return; }
  const current = document.getElementById('cpCurrent').value;
  const next = document.getElementById('cpNew').value;
  const confirm = document.getElementById('cpConfirm').value;

  if (current !== u.pin) { toast('❌ Current PIN is incorrect.'); return; }
  if (!/^\d{4}$/.test(next)) { toast('New PIN must be 4 digits.'); return; }
  if (next !== confirm) { toast('New PIN and confirm PIN do not match.'); return; }

  u.pin = next;
  updateUser(u);
  closeChangePinModal();
  toast('✅ PIN changed successfully!');
}

/* ---------------- Init ---------------- */
document.addEventListener('DOMContentLoaded', function () {
  seedDemoUser();

  // Live recipient lookup while typing
  document.getElementById('sendTo').addEventListener('input', showRecipientInfo);

  // Close PIN modal on Enter/backdrop
  document.getElementById('modalPin').addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') confirmPinAction();
  });
  document.getElementById('pinModal').addEventListener('click', function (ev) {
    if (ev.target === this) closePinModal();
  });

  // Change-PIN modal: Enter to save, backdrop to close
  document.getElementById('changePinModal').addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') confirmChangePin();
  });
  document.getElementById('changePinModal').addEventListener('click', function (ev) {
    if (ev.target === this) closeChangePinModal();
  });

// Create-UPI modal: live preview + Enter to save + backdrop to close
  document.getElementById('cuHandle').addEventListener('input', updateUpiPreview);
  document.getElementById('createUpiModal').addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') confirmCreateUpi();
  });
  document.getElementById('createUpiModal').addEventListener('click', function (ev) {
    if (ev.target === this) closeCreateUpiModal();
  });

  // Detect "money received" in another tab (localStorage sync) and show animation
  window.addEventListener('storage', function (ev) {
    if (ev.key !== STORE_KEY) return;
    const u = getCurrentUser();
    if (!u) return;
    const lastTxn = (u.transactions || [u.transactions[0]]).slice(-1)[0];
    if (lastTxn && lastTxn.type === 'credit' && !lastTxn._notified) {
      lastTxn._notified = true;
      updateUser(u);
      showMoneyReceived(lastTxn.amount, lastTxn.fromName, lastTxn.note, lastTxn.txnId);
    }
  });

  const session = getSession();
  if (session && getUsers().some(u => u.virtualNumber === session.vnum)) {
    goHome();
  } else {
    showScreen('authScreen');
  }
});
