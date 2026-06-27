// ════ STATE ════
let MENU_ITEMS = [];
let RATINGS = {};  // menuItemId -> { avg, count }
let cart = JSON.parse(localStorage.getItem('kabirs_cart') || '[]');
let currentFilter = 'all';
let currentSearch = '';
let currentPrice  = 'all';
let fmCurrentItem = null;
let fmQty = 1;
let appliedCoupon = null;   // { code, discount, type, value }
let loyaltyData   = null;   // { points, totalSpent }
const API_BASE = '/api';

// ════ PRELOADER — hide as soon as page loads ════
window.addEventListener('load', () => {
  const pre = document.getElementById('preloader');
  if (pre) { pre.classList.add('hide'); setTimeout(() => pre.remove(), 600); }
});


// ════ HERO TYPEWRITER ════
(function typewriter(){
  const words=['Fresh, Hot & Fast! 🔥','Biryani Tonight 🍛','BBQ Perfection 🍖','Pizza & More 🍕','Anything, Anytime ✨'];
  const el=document.getElementById('typewriter');
  if(!el)return;
  let wi=0,ci=0,del=false;
  function tick(){
    const w=words[wi];el.textContent=w.slice(0,ci);
    if(!del&&ci<w.length){ci++;setTimeout(tick,75);}
    else if(!del&&ci===w.length){del=true;setTimeout(tick,1900);}
    else if(del&&ci>0){ci--;setTimeout(tick,38);}
    else{del=false;wi=(wi+1)%words.length;setTimeout(tick,300);}
  }
  tick();
})();

// ════ LOAD MENU + RATINGS ════
async function loadMenu() {
  try {
    const menuRes = await fetch(`${API_BASE}/menu`).then(r=>r.json()).catch(()=>null);
    MENU_ITEMS = (menuRes && menuRes.length) ? menuRes : (window.FALLBACK_MENU || []);

    // Load ratings separately — never block menu if it fails
    try {
      const ratingsRes = await fetch(`${API_BASE}/reviews/averages`).then(r=>r.json());
      if (Array.isArray(ratingsRes)) {
        ratingsRes.forEach(r => { RATINGS[String(r._id)] = { avg: r.avg, count: r.count }; });
      }
    } catch(e) { /* ratings not critical */ }

  } catch(e) {
    MENU_ITEMS = window.FALLBACK_MENU || [];
  } finally {
    // Always hide preloader and render menu, even if API fails
    const pre = document.getElementById('preloader');
    if (pre) { pre.classList.add('hide'); setTimeout(() => { try{pre.remove();}catch(_){} }, 600); }
    renderMenu();
  }
}

// ════ RENDER MENU ════
function renderMenu() {
  const container = document.getElementById('menuContainer');
  const noResults = document.getElementById('noResults');
  const countEl   = document.getElementById('menuResultCount');
  container.innerHTML = '';

  let filtered = MENU_ITEMS.filter(item => {
    if (item.available === false) return false;
    const matchCat    = currentFilter === 'all' || item.category === currentFilter;
    const matchSearch = item.name.toLowerCase().includes(currentSearch.toLowerCase()) ||
                        (item.description||'').toLowerCase().includes(currentSearch.toLowerCase());
    let matchPrice = true;
    if (currentPrice !== 'all') {
      const [min,max] = currentPrice.split('-').map(Number);
      matchPrice = item.price >= min && item.price <= max;
    }
    return matchCat && matchSearch && matchPrice;
  });

  if (countEl) countEl.textContent = filtered.length ? `${filtered.length} item${filtered.length>1?'s':''}` : '';
  if (!filtered.length) { noResults.classList.remove('d-none'); return; }
  noResults.classList.add('d-none');

  filtered.forEach(item => {
    const id = item._id || item.id;
    const rating = RATINGS[String(id)];
    const stars = rating ? '★'.repeat(Math.round(rating.avg)) + '☆'.repeat(5-Math.round(rating.avg)) : '';
    const ratingHtml = rating ? `<div class="food-rating"><span class="stars">${stars}</span><span class="rating-count">(${rating.count})</span></div>` : '';
    const col = document.createElement('div');
    col.className = 'col-6 col-md-4 col-lg-3';
    col.innerHTML = `
      <div class="food-card" onclick="openFoodModal('${id}')">
        <div class="food-img-wrap">
          <span class="food-cat-badge">${item.category}</span>
          <img src="${item.image||''}" alt="${item.name}" loading="lazy"
               onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&q=70'">
          <div class="food-card-overlay"><span class="food-view-detail">👁 View Details</span></div>
        </div>
        <div class="food-body">
          <h6 class="food-name">${item.name}</h6>
          ${item.description?`<p class="food-desc">${item.description.slice(0,55)}…</p>`:''}
          ${ratingHtml}
          <div class="food-footer">
            <span class="food-price">Rs. ${item.price}</span>
            <button class="btn-add-cart" onclick="event.stopPropagation();addToCart('${id}')"><i class="fa-solid fa-plus"></i></button>
          </div>
        </div>
      </div>`;
    container.appendChild(col);
  });
}

// ════ FOOD DETAIL MODAL ════
function openFoodModal(id) {
  const item = MENU_ITEMS.find(i => (i._id||i.id) == id);
  if (!item) return;
  fmCurrentItem = item; fmQty = 1;
  const rating = RATINGS[String(id)];
  document.getElementById('fmImg').src = item.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800&q=80';
  document.getElementById('fmName').textContent = item.name;
  document.getElementById('fmCat').textContent  = item.category;
  document.getElementById('fmPrice').textContent = `Rs. ${item.price}`;
  document.getElementById('fmDesc').textContent  = item.description || 'A delicious dish prepared fresh by our expert chefs.';
  document.getElementById('fmAvail').textContent = item.available === false ? '❌ Unavailable' : '✅ Available';
  document.getElementById('fmAvail').style.color  = item.available === false ? '#e74c3c' : '#2ecc71';
  document.getElementById('fmQty').textContent = 1;
  document.getElementById('fmTotal').textContent = item.price;
  document.getElementById('fmAddBtn').disabled = item.available === false;
  // Rating
  const ratingEl = document.getElementById('fmRating');
  if (ratingEl) {
    ratingEl.innerHTML = rating
      ? `${'★'.repeat(Math.round(rating.avg))}${'☆'.repeat(5-Math.round(rating.avg))} <span style="font-size:.8rem;opacity:.6">${rating.avg.toFixed(1)} (${rating.count} reviews)</span>`
      : 'No reviews yet';
  }
  new bootstrap.Modal(document.getElementById('foodModal')).show();
}
function fmChangeQty(delta) {
  if (!fmCurrentItem) return;
  fmQty = Math.max(1, Math.min(20, fmQty + delta));
  document.getElementById('fmQty').textContent = fmQty;
  document.getElementById('fmTotal').textContent = fmCurrentItem.price * fmQty;
}
function fmAddToCart() {
  if (!fmCurrentItem) return;
  const id = fmCurrentItem._id || fmCurrentItem.id;
  const existing = cart.find(c => c.id == id);
  if (existing) existing.qty += fmQty;
  else cart.push({ id, name: fmCurrentItem.name, price: fmCurrentItem.price, image: fmCurrentItem.image, qty: fmQty });
  saveCart(); renderCart();
  bootstrap.Modal.getInstance(document.getElementById('foodModal')).hide();
  setTimeout(openCart, 300);
}

// ════ FILTER & SEARCH ════
document.getElementById('filterBtns').addEventListener('click', e => {
  if (!e.target.classList.contains('filter-btn')) return;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  e.target.classList.add('active');
  currentFilter = e.target.dataset.filter;
  renderMenu();
});
document.getElementById('searchInput').addEventListener('input', e => {
  currentSearch = e.target.value;
  document.getElementById('searchClear').style.display = currentSearch ? 'flex' : 'none';
  renderMenu();
});
document.getElementById('priceFilter').addEventListener('change', e => {
  currentPrice = e.target.value; renderMenu();
});
function clearSearch() {
  document.getElementById('searchInput').value = '';
  document.getElementById('searchClear').style.display = 'none';
  currentSearch = ''; currentPrice = 'all';
  document.getElementById('priceFilter').value = 'all';
  renderMenu();
}

// ════ CART ════
function saveCart() { localStorage.setItem('kabirs_cart', JSON.stringify(cart)); }
function openCart() {
  document.getElementById('cartSidebar').classList.add('open');
  document.getElementById('cartOverlay').classList.add('show');
  document.body.style.overflow = 'hidden';
}
function closeCart() {
  document.getElementById('cartSidebar').classList.remove('open');
  document.getElementById('cartOverlay').classList.remove('show');
  document.body.style.overflow = '';
}
function openCheckout() {
  closeCart();
  appliedCoupon = null;
  setTimeout(() => new bootstrap.Modal(document.getElementById('checkoutModal')).show(), 320);
}

function addToCart(id) {
  const item = MENU_ITEMS.find(i => (i._id||i.id) == id);
  if (!item) return;
  const existing = cart.find(c => c.id == id);
  if (existing) existing.qty += 1;
  else cart.push({ id, name: item.name, price: item.price, image: item.image, qty: 1 });
  saveCart(); renderCart();
  const btn = document.querySelector('.btn-cart');
  btn.style.transform='scale(1.25)'; setTimeout(()=>btn.style.transform='scale(1)',220);
  openCart();
}
function removeFromCart(id) { cart = cart.filter(c => c.id != id); saveCart(); renderCart(); }
function changeQty(id, delta) {
  const item = cart.find(c => c.id == id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) removeFromCart(id);
  else { saveCart(); renderCart(); }
}
function getCartTotal() { return cart.reduce((s,i) => s + i.price*i.qty, 0); }

function renderCart() {
  const cartItems  = document.getElementById('cartItems');
  const emptyCart  = document.getElementById('emptyCart');
  const cartFooter = document.getElementById('cartFooter');
  const cartCount  = document.getElementById('cartCount');
  const sbCount    = document.getElementById('cartSidebarCount');
  const totalQty   = cart.reduce((s,i)=>s+i.qty,0);
  if (cartCount) cartCount.textContent = totalQty;
  if (sbCount)   sbCount.textContent   = totalQty || '';

  if (!cart.length) {
    if (cartItems)  cartItems.innerHTML = '';
    if (emptyCart)  emptyCart.classList.remove('d-none');
    if (cartFooter) cartFooter.classList.add('d-none');
    return;
  }
  if (emptyCart)  emptyCart.classList.add('d-none');
  if (cartFooter) cartFooter.classList.remove('d-none');

  cartItems.innerHTML = cart.map(item => `
    <div class="cart-item">
      <img src="${item.image||''}" alt="${item.name}" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=100&q=60'">
      <div class="flex-grow-1">
        <h6 class="mb-1 fw-600" style="font-size:.88rem">${item.name}</h6>
        <p class="text-gold mb-1" style="font-size:.82rem;font-weight:700">Rs. ${item.price}</p>
        <div class="d-flex align-items-center gap-2 qty-controls">
          <button onclick="changeQty('${item.id}',-1)"><i class="fa-solid fa-minus fa-xs"></i></button>
          <span>${item.qty}</span>
          <button onclick="changeQty('${item.id}',1)"><i class="fa-solid fa-plus fa-xs"></i></button>
        </div>
      </div>
      <div class="d-flex flex-column align-items-end gap-2">
        <button class="btn-remove" onclick="removeFromCart('${item.id}')"><i class="fa-solid fa-trash"></i></button>
        <span style="font-size:.8rem;font-weight:700;color:#f0c14b">Rs.${item.price*item.qty}</span>
      </div>
    </div>`).join('');
  document.getElementById('cartTotal').textContent = getCartTotal();
}

// ════ COUPON ════
async function applyCoupon() {
  const code = document.getElementById('couponInput').value.trim().toUpperCase();
  const msgEl = document.getElementById('couponMsg');
  if (!code) { msgEl.innerHTML='<span style="color:#ef4444">Enter a coupon code first</span>'; return; }
  const btn = document.getElementById('couponBtn');
  btn.textContent = '…'; btn.disabled = true;
  try {
    const branch = document.querySelector('input[name="branch"]:checked')?.value || 'cantt';
    const res = await fetch(`${API_BASE}/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, orderTotal: getCartTotal(), branch })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message);
    appliedCoupon = data.coupon;
    msgEl.innerHTML = `<span style="color:#22c55e">✅ Coupon applied! You save Rs.${appliedCoupon.discount}</span>`;
    btn.textContent = '✓ Applied'; btn.disabled = true;
    updateOrderSummary();
  } catch(e) {
    appliedCoupon = null;
    msgEl.innerHTML = `<span style="color:#ef4444">❌ ${e.message}</span>`;
    btn.textContent = 'Apply'; btn.disabled = false;
    updateOrderSummary();
  }
}

// ════ LOYALTY ════
async function checkLoyalty() {
  const phone = document.getElementById('custPhone').value.trim();
  if (!phone || phone.length < 10) return;
  try {
    const res = await fetch(`${API_BASE}/loyalty/${encodeURIComponent(phone)}`);
    const data = await res.json();
    loyaltyData = data;
    const box = document.getElementById('loyaltyBox');
    const pts = document.getElementById('loyaltyPoints');
    const wrap = document.getElementById('loyaltyRedeemWrap');
    if (data.points > 0) {
      box.classList.remove('d-none');
      pts.textContent = data.points;
      if (data.points >= 100) wrap.style.display = 'flex';
      else wrap.style.display = 'none';
    } else {
      box.classList.add('d-none');
    }
  } catch(e) {}
}

function updateOrderSummary() {
  const subtotal = getCartTotal();
  const couponDisc = appliedCoupon ? (appliedCoupon.discount || 0) : 0;
  const loyaltyRedeem = document.getElementById('loyaltyRedeem')?.checked;
  const loyaltyPts = loyaltyData?.points || 0;
  const loyaltyDisc = (loyaltyRedeem && loyaltyPts >= 100) ? Math.floor(loyaltyPts/100) * 50 : 0;
  const finalTotal = Math.max(0, subtotal - couponDisc - loyaltyDisc);

  // Update totals
  const totalEl = document.getElementById('checkoutTotal');
  if (totalEl) totalEl.textContent = finalTotal.toLocaleString();
  const ptsEl = document.getElementById('pointsPreview');
  if (ptsEl) ptsEl.textContent = Math.floor(finalTotal/10);

  // Show/hide coupon discount row
  const discRow = document.getElementById('discountRow');
  if (discRow) {
    if (couponDisc > 0) {
      discRow.classList.remove('d-none');
      document.getElementById('discountAmt').textContent = couponDisc.toLocaleString();
    } else {
      discRow.classList.add('d-none');
    }
  }

  // Show/hide loyalty discount row
  const loyaltyDiscRow = document.getElementById('loyaltyDiscRow');
  if (loyaltyDiscRow) {
    if (loyaltyDisc > 0) {
      loyaltyDiscRow.classList.remove('d-none');
      document.getElementById('loyaltyDiscAmt').textContent = loyaltyDisc.toLocaleString();
    } else {
      loyaltyDiscRow.classList.add('d-none');
    }
  }
}

// ════ PAYMENT DETAIL ERROR HELPERS ════
function showPayError(fieldId, msg) {
  clearPayErrors();
  const el = document.getElementById(fieldId);
  if (el) {
    el.style.borderColor = '#ef4444';
    el.style.boxShadow   = '0 0 0 3px rgba(239,68,68,.15)';
    el.focus();
    // Insert error message below the field
    const err = document.createElement('div');
    err.id = 'payErr';
    err.style.cssText = 'color:#ef4444;font-size:.78rem;margin-top:5px;font-weight:600;display:flex;align-items:center;gap:5px';
    err.textContent = msg;
    el.parentNode.insertBefore(err, el.nextSibling);
  }
}
function clearPayErrors() {
  const old = document.getElementById('payErr');
  if (old) old.remove();
  ['cardNumber','cardExpiry','cardCvv','cardName',
   'epSenderNumber','epTransactionId',
   'jcSenderNumber','jcTransactionId','bankTxnId'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.style.borderColor = ''; el.style.boxShadow = ''; }
  });
}

// ════ PAYMENT DETAILS TOGGLE ════
function showPaymentDetails() {
  clearPayErrors();
  const method = document.getElementById('paymentMethod').value;
  const box = document.getElementById('paymentDetailsBox');
  ['cardFields','easypaisaFields','jazzcashFields','bankFields'].forEach(id => {
    document.getElementById(id).classList.add('d-none');
  });
  if (['card','easypaisa','jazzcash','bank-transfer'].includes(method)) {
    box.classList.remove('d-none');
    const map = { card:'cardFields', easypaisa:'easypaisaFields', jazzcash:'jazzcashFields', 'bank-transfer':'bankFields' };
    document.getElementById(map[method]).classList.remove('d-none');
  } else {
    box.classList.add('d-none');
  }
}

// ════ CHECKOUT MODAL OPEN ════
document.getElementById('checkoutModal').addEventListener('show.bs.modal', () => {
  document.getElementById('checkoutItems').innerHTML = cart.map(i =>
    `<div class="d-flex justify-content-between small mb-2">
      <span>${i.name} ×${i.qty}</span>
      <span class="text-gold fw-600">Rs. ${i.price*i.qty}</span>
    </div>`).join('');
  updateOrderSummary();
  document.getElementById('couponMsg').innerHTML = '';
  document.getElementById('couponInput').value = '';
  document.getElementById('couponBtn').textContent = 'Apply';
  document.getElementById('couponBtn').disabled = false;
});

// ════ CHECKOUT SUBMIT ════
document.getElementById('checkoutForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!cart.length) { alert('Your cart is empty!'); return; }

  const orderTypeEl = document.querySelector('#orderTypeGroup input[name="orderType"]:checked');
  const orderType   = orderTypeEl ? orderTypeEl.value : 'delivery';
  const branch      = document.querySelector('input[name="branch"]:checked')?.value || 'cantt';
  const method      = document.getElementById('paymentMethod').value;
  const loyaltyRedeem = document.getElementById('loyaltyRedeem')?.checked || false;

  // ── PAYMENT VALIDATION — block order if details missing ──
  let paymentDetails = {};
  if (method === 'card') {
    const cardNum  = document.getElementById('cardNumber').value.trim().replace(/\s/g,'');
    const cardExp  = document.getElementById('cardExpiry').value.trim();
    const cardCvv  = document.getElementById('cardCvv').value.trim();
    const cardName = document.getElementById('cardName').value.trim();
    if (!cardNum || cardNum.length < 12) {
      showPayError('cardNumber', '❌ Please enter a valid card number (at least 12 digits)'); return;
    }
    if (!cardExp || !/^\d{2}\/\d{2}$/.test(cardExp)) {
      showPayError('cardExpiry', '❌ Enter expiry in MM/YY format (e.g. 08/27)'); return;
    }
    if (!cardCvv || cardCvv.length < 3) {
      showPayError('cardCvv', '❌ Enter your 3-digit CVV code'); return;
    }
    if (!cardName) {
      showPayError('cardName', '❌ Enter the name on your card'); return;
    }
    paymentDetails = { cardNumber: cardNum.slice(-4), cardName, cardExpiry: cardExp };

  } else if (method === 'easypaisa') {
    const sender = document.getElementById('epSenderNumber').value.trim();
    const txn    = document.getElementById('epTransactionId').value.trim();
    if (!sender || sender.length < 10) {
      showPayError('epSenderNumber', '❌ Enter your EasyPaisa number (e.g. 03xx-xxxxxxx)'); return;
    }
    if (!txn) {
      showPayError('epTransactionId', '❌ Enter the Transaction ID from your EasyPaisa SMS'); return;
    }
    paymentDetails = { senderNumber: sender, transactionId: txn };

  } else if (method === 'jazzcash') {
    const sender = document.getElementById('jcSenderNumber').value.trim();
    const txn    = document.getElementById('jcTransactionId').value.trim();
    if (!sender || sender.length < 10) {
      showPayError('jcSenderNumber', '❌ Enter your JazzCash number (e.g. 03xx-xxxxxxx)'); return;
    }
    if (!txn) {
      showPayError('jcTransactionId', '❌ Enter the Transaction ID from your JazzCash confirmation'); return;
    }
    paymentDetails = { senderNumber: sender, transactionId: txn };

  } else if (method === 'bank-transfer') {
    const txn = document.getElementById('bankTxnId').value.trim();
    if (!txn) {
      showPayError('bankTxnId', '❌ Enter the Bank Transfer Reference Number'); return;
    }
    paymentDetails = { transactionId: txn };
  }
  // Clear any previous payment errors
  clearPayErrors();

  const subtotal = getCartTotal();
  const couponDisc = appliedCoupon ? appliedCoupon.discount : 0;
  const loyaltyPts = loyaltyData?.points || 0;
  const loyaltyDisc = (loyaltyRedeem && loyaltyPts >= 100) ? Math.floor(loyaltyPts/100)*50 : 0;
  const total = Math.max(0, subtotal - couponDisc - loyaltyDisc);

  const order = {
    customerName: document.getElementById('custName').value,
    phone:        document.getElementById('custPhone').value,
    email:        document.getElementById('custEmail')?.value || '',
    address:      orderType==='delivery' ? document.getElementById('custAddress').value : '',
    paymentMethod: method,
    paymentDetails,
    orderType,
    branch,
    tableNumber:  orderType==='dine-in'  ? (document.getElementById('tableNumber')?.value||'') : '',
    pickupTime:   orderType==='takeaway' ? (document.getElementById('pickupTime')?.value||'')  : '',
    items: cart.map(c => ({ name:c.name, price:c.price, qty:c.qty })),
    subtotal,
    discount: couponDisc,
    total,
    couponCode: appliedCoupon?.code || '',
    loyaltyRedeem,
  };

  const btn = e.target.querySelector('[type=submit]');
  btn.disabled=true; btn.innerHTML='<i class="fa-solid fa-spinner fa-spin me-2"></i>Placing Order…';

  try {
    const res = await fetch(`${API_BASE}/orders`, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(order)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message||'Order failed');
    // Show loyalty points earned
    if (data.loyalty) {
      const pts = data.loyalty.pointsEarned;
      if (pts > 0) setTimeout(()=>alert(`🎉 Order placed! You earned ${pts} loyalty points. Total: ${data.loyalty.totalPoints} points`), 500);
    }
  } catch(err) { console.warn('Order:', err.message); }

  cart=[]; saveCart(); renderCart(); appliedCoupon=null; loyaltyData=null;
  bootstrap.Modal.getInstance(document.getElementById('checkoutModal')).hide();
  e.target.reset(); showPaymentDetails();
  btn.disabled=false; btn.innerHTML='<i class="fa-solid fa-check me-2"></i>Place Order';
  new bootstrap.Toast(document.getElementById('orderToast')).show();
});

// ════ ORDER TYPE TOGGLE ════
document.querySelectorAll('#orderTypeGroup input[name="orderType"]').forEach(radio=>{
  radio.addEventListener('change',function(){
    const a=document.getElementById('addressField'),p=document.getElementById('pickupTimeField'),t=document.getElementById('tableNumberField'),ca=document.getElementById('custAddress');
    a.classList.add('d-none');p.classList.add('d-none');t.classList.add('d-none');ca.required=false;
    if(this.value==='delivery'){a.classList.remove('d-none');ca.required=true;}
    else if(this.value==='takeaway'){p.classList.remove('d-none');}
    else if(this.value==='dine-in'){t.classList.remove('d-none');}
  });
});

// ════ CONTACT FORM ════
document.getElementById('contactForm')?.addEventListener('submit', e => {
  e.preventDefault();
  alert("Thank you for contacting Kabir's Restaurant! We will get back to you shortly.");
  e.target.reset();
});

// ════ STICKY NAV ════
window.addEventListener('scroll', () => {
  document.getElementById('mainNav').classList.toggle('scrolled', window.scrollY > 60);
});

// ════ CLOSE MOBILE NAV ════
document.querySelectorAll('#navMenu .nav-link').forEach(link => {
  link.addEventListener('click', () => {
    const nav = document.getElementById('navMenu');
    if (nav.classList.contains('show')) (bootstrap.Collapse.getInstance(nav)||new bootstrap.Collapse(nav)).hide();
  });
});

// ════ AOS ════
const _aosObs = new IntersectionObserver(entries=>{
  entries.forEach(e=>{ if(e.isIntersecting) e.target.classList.add('aos-show'); });
}, { threshold: 0.12 });
document.querySelectorAll('[data-aos]').forEach(el => _aosObs.observe(el));

// ════ INIT ════
loadMenu();
renderCart();
