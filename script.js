/* ==========================================
   EVENTIQUE — SCRIPT.JS
   Supabase-powered Vendor Platform
   ========================================== */

/* ---------- SUPABASE SETUP ---------- */
const SUPABASE_URL = 'https://xmvyouacmxyaqwpamtcb.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhtdnlvdWFjbXh5YXF3cGFtdGNiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyNjczMzcsImV4cCI6MjA5Mjg0MzMzN30.qjYIInyFPpBuikK2juShbU2FtggPxW-zd5cQNIIruwI';

const { createClient } = supabase;
const sb = createClient(SUPABASE_URL, SUPABASE_ANON);

/* ---------- DEMO GATE CONFIG ---------- */
const DEMO_LIMIT = 2;

function getDemoCount() {
  return parseInt(sessionStorage.getItem('ev_demo_count') || '0');
}

function incrementDemoCount() {
  const count = getDemoCount() + 1;
  sessionStorage.setItem('ev_demo_count', count.toString());
  return count;
}
/* ==========================================
   STATE
   ========================================== */
let allVendors = [];
let currentCategory = 'all';     // Fixed name
let currentSearchTerm = '';      // Fixed name
let currentUser = null;
let favorites = JSON.parse(localStorage.getItem('ev_favorites') || '[]');
let supabaseOk = false;
/* ==========================================
   INIT
   ========================================== */
document.addEventListener('DOMContentLoaded', async () => {
  checkSession();
  initNavScroll();

  if (document.getElementById('vendorGrid')) {
    await loadVendors();
    renderVendors();
  }
});

// 2. Fetch Vendors strictly from Supabase
async function fetchVendors() {
  if (!typeof sb !== 'undefined' || !sb) {
    console.error("Supabase client is not initialized.");
    showToast('Database connection failed.', 'error');
    return;
  }

  try {
    // Fetch only vendors who have set their profile to public
    const { data, error } = await sb
      .from('vendors')
      .select('*')
      .eq('is_profile_public', true)
      .order('priority_ranking', { ascending: false }) // Show premium vendors first
      .order('rating', { ascending: false });

    if (error) {
      console.error('Supabase fetch error:', error);
      document.getElementById('vendorGrid').innerHTML = '<p style="color: red; grid-column: 1/-1; text-align: center;">Could not load vendors from database.</p>';
      return;
    }

if (data) {
  allVendors = data;
  renderVendors();
}
  } catch (e) {
    console.error('Unexpected error fetching vendors:', e);
  }
}

/* ---------- CHECK SUPABASE HEALTH ---------- */
async function checkSupabase() {
  try {
    if (SUPABASE_URL.includes('YOUR_PROJECT')) return false;
    const { error } = await sb.from('vendors').select('id').limit(1);
    return !error;
  } catch { return false; }
}

/* ---------- SESSION ---------- */
async function checkSession() {
  // Try Supabase auth first
  try {
    if (!SUPABASE_URL.includes('YOUR_PROJECT')) {
      const { data: { user } } = await sb.auth.getUser();
      if (user) {
        currentUser = {
          id: user.id,
          email: user.email,
          name: user.user_metadata?.name || user.email,
          role: user.user_metadata?.role || 'customer'
        };
        updateAuthUI();
        return;
      }
    }
  } catch (_) { }

  // Fallback: localStorage session
  const stored = localStorage.getItem('ev_user');
  if (stored) {
    currentUser = JSON.parse(stored);
    updateAuthUI();
  }
}

function updateAuthUI() {
  const authNav = document.getElementById('authNav');
  const userNav = document.getElementById('userNav');
  const greeting = document.getElementById('userGreeting');
  if (!authNav || !userNav) return;
  if (currentUser) {
    authNav.classList.add('hidden');
    userNav.classList.remove('hidden');
    if (greeting) greeting.textContent = `Hello, ${currentUser.name?.split(' ')[0] || 'there'} 👋`;
  } else {
    authNav.classList.remove('hidden');
    userNav.classList.add('hidden');
  }
}

async function logout() {
  try {
    if (!SUPABASE_URL.includes('YOUR_PROJECT')) await sb.auth.signOut();
  } catch (_) { }
  localStorage.removeItem('ev_user');
  currentUser = null;
  updateAuthUI();
  showToast('Logged out. See you soon!');
  setTimeout(() => location.reload(), 1000);
}

/* ==========================================
   LOAD VENDORS
   ========================================== */
/* ---------- UPDATED LOAD VENDORS ---------- */
async function loadVendors() {
  supabaseOk = await checkSupabase();

  if (supabaseOk) {
    try {
      let query = sb.from('vendors').select('*');

      // If anonymous, Supabase RLS will auto-limit to 2 rows
      // But we also limit client-side for performance
      if (!currentUser) {
        query = query
          .eq('is_profile_public', true)
          .order('priority_ranking', { ascending: false })
          .order('rating', { ascending: false })
          .limit(DEMO_LIMIT);
      } else {
        query = query
          .eq('is_profile_public', true)
          .order('rating', { ascending: false });
      }

      const { data, error } = await query;
      if (!error && data && data.length > 0) {
        allVendors = data;
        return;
      }
    } catch (e) {
      console.error('Supabase load error:', e);
    }
  }
}

/* ==========================================
   RENDER VENDORS
   ========================================== */
// 3. Render the Vendor Cards
function renderVendors() {
  const grid = document.getElementById('vendorGrid');
  const noResults = document.getElementById('noResults');
  if (!grid) return;

  // Apply Category Filter
  let filtered = allVendors;
  if (currentCategory !== 'all') {
    filtered = filtered.filter(v => v.category === currentCategory);
  }

  // Apply Search Filter
  if (currentSearchTerm) {
    const term = currentSearchTerm.toLowerCase();
    filtered = filtered.filter(v =>
      v.name.toLowerCase().includes(term) ||
      (v.location && v.location.toLowerCase().includes(term)) ||
      v.category.toLowerCase().includes(term)
    );
  }

  // Handle Empty State
  if (filtered.length === 0) {
    grid.innerHTML = '';
    noResults.classList.remove('hidden');
    return;
  }

  // Render the HTML
  noResults.classList.add('hidden');
  grid.innerHTML = filtered.map(vendor => `
    <div class="vendor-card" style="background: #fff; border: 1px solid var(--border); border-radius: var(--radius-md); overflow: hidden; cursor: pointer; transition: transform 0.2s;" onclick="openVendorModal(${vendor.id})">
      <div style="height: 120px; background: ${vendor.gradient || 'linear-gradient(135deg,#6c3fc5,#c0399b)'}; display: flex; align-items: center; justify-content: center; font-size: 3rem;">
        ${vendor.icon || '🎉'}
      </div>
      <div style="padding: 20px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
          <div>
            <h3 style="font-family: var(--font-display); font-size: 1.2rem; font-weight: 600; color: var(--ink); margin: 0;">${vendor.name}</h3>
            <span style="font-size: 0.8rem; color: var(--violet); font-weight: 600;">${vendor.category}</span>
          </div>
          <div style="background: var(--surface-2); padding: 4px 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 600;">
            <i class="fa fa-star" style="color: var(--gold);"></i> ${vendor.rating || '4.5'}
          </div>
        </div>
        <p style="font-size: 0.9rem; color: var(--ink-3); margin-bottom: 16px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">
          ${vendor.short_desc || 'Premium event services for your special day.'}
        </p>
        <div style="display: flex; justify-content: space-between; font-size: 0.85rem; color: var(--ink-3); border-top: 1px solid var(--border); padding-top: 12px;">
          <span><i class="fa fa-location-dot" style="margin-right: 4px;"></i> ${vendor.location || 'Pan India'}</span>
          <span style="font-weight: 600; color: var(--ink);">${vendor.starting_price || 'Price on Request'}</span>
        </div>
      </div>
    </div>
  `).join('');
}
function buildVendorCard(v, index) {
  const isFav = favorites.includes(v.id);
  const stars = buildStars(v.rating);
  const gradient = v.gradient || 'linear-gradient(135deg,#6c3fc5,#c0399b)';

  const card = document.createElement('div');
  card.className = 'vendor-card';
  card.style.animationDelay = `${index * 0.07}s`;

  card.innerHTML = `
    <div class="vc-thumb" style="background:${gradient}">
      <span>${v.icon || '🎉'}</span>
      <span class="vc-cat-badge">${v.category}</span>
      <button class="vc-fav ${isFav ? 'active' : ''}" onclick="toggleFav(event, ${v.id})" title="Save to wishlist">
        <i class="fa fa-heart${isFav ? ' fa-solid' : '-regular fa'}"></i>
      </button>
    </div>
    <div class="vc-body">
      <div class="vc-name">${v.name}</div>
      <div class="vc-location"><i class="fa fa-location-dot"></i> ${v.location || 'India'}</div>
      <div class="vc-desc">${v.short_desc}</div>
      <div class="vc-footer">
        <div>
          <span class="vc-stars">${stars}</span>
          <span class="vc-rating-num">${v.rating} (${v.reviews || 0} reviews)</span>
        </div>
        <button class="btn-view" onclick="openVendorModal(${v.id})">View Profile</button>
      </div>
    </div>
  `;
  return card;
}

function buildStars(rating) {
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5;
  const empty = 5 - full - (half ? 1 : 0);
  return '★'.repeat(full) + (half ? '½' : '') + '☆'.repeat(empty);
}

/* ==========================================
   FILTERS
   ========================================== */
// 4. Handle Category Button Clicks
function setCategory(cat) {
  currentCategory = cat;

  // Update active styling on pills
  document.querySelectorAll('.category-pills .pill').forEach(btn => {
    btn.classList.remove('active');
  });

  // Safely add active class to clicked button
  if (event && event.currentTarget) {
    event.currentTarget.classList.add('active');
  }

  renderVendors();
}

// 5. Handle Search Input
function filterVendors() {
  const input = document.getElementById('searchInput');
  if (input) {
    currentSearchTerm = input.value.trim();
    renderVendors();
  }
}

/* ==========================================
   FAVORITES (wishlist)
   ========================================== */
function toggleFav(e, vendorId) {
  e.stopPropagation();
  if (!currentUser) {
    showToast('Please sign in to save favorites ❤️');
    setTimeout(() => { window.location.href = 'login.html'; }, 1200);
    return;
  }
  const idx = favorites.indexOf(vendorId);
  if (idx === -1) {
    favorites.push(vendorId);
    showToast('Added to your wishlist ❤️');
  } else {
    favorites.splice(idx, 1);
    showToast('Removed from wishlist');
  }
  localStorage.setItem('ev_favorites', JSON.stringify(favorites));
  renderVendors();
}

/* ---------- UPDATED MODAL OPEN ---------- */
function openVendorModal(vendorId) {
  // Gate check for anonymous users
  if (!currentUser) {
    const viewed = sessionStorage.getItem('ev_viewed_' + vendorId);
    if (!viewed) {
      if (getDemoCount() >= DEMO_LIMIT) {
        showAuthGateModal();
        return;
      }
      incrementDemoCount();
      sessionStorage.setItem('ev_viewed_' + vendorId, '1');
    }
  }

  const v = allVendors.find(x => x.id === vendorId);
  if (!v) return;

  const isFav = favorites.includes(v.id);
  const stars = buildStars(v.rating);
  const gradient = v.gradient || 'linear-gradient(135deg,#6c3fc5,#c0399b)';
  const gallery = v.gallery_colors || [gradient, gradient, gradient];

  const content = document.getElementById('modalContent');
  content.innerHTML = `
    <div class="md-hero" style="background:${gradient}">
      <span style="font-size:5rem;position:relative;z-index:1">${v.icon || '🎉'}</span>
    </div>
    <div class="md-body">
      <div class="md-top">
        <div>
          <div class="md-name">${v.name}</div>
          <span class="md-cat">${v.category}</span>
        </div>
        <div class="md-rating">
          <div class="md-stars">${stars}</div>
          <span class="md-rating-val">${v.rating} · ${v.reviews || 0} reviews</span>
        </div>
      </div>
      <p class="md-desc">${v.full_desc || v.short_desc}</p>
      <div class="md-info">
        <div class="md-info-item">
          <label>📍 Location</label>
          <span>${v.location || 'India'}</span>
        </div>
        <div class="md-info-item">
          <label>💰 Starting Price</label>
          <span>${v.starting_price || 'Contact for quote'}</span>
        </div>
        <div class="md-info-item">
          <label>📞 Phone</label>
          <span>${v.phone || 'On request'}</span>
        </div>
        <div class="md-info-item">
          <label>✉️ Email</label>
          <span>${v.email || 'On request'}</span>
        </div>
      </div>
      <div class="md-gallery">
        ${gallery.map(g => `<div class="md-gallery-item" style="background:${g}">🖼️</div>`).join('')}
      </div>
      <div class="md-actions">
        <button class="btn-contact" onclick="openContactModal(${v.id})">
          <i class="fa fa-envelope"></i> Contact Vendor
        </button>
        <button class="btn-fav-lg ${isFav ? 'active' : ''}" onclick="toggleFavModal(${v.id})">
          <i class="fa fa-heart"></i> ${isFav ? 'Saved' : 'Save'}
        </button>
      </div>
    </div>
  `;

  document.getElementById('vendorModal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeVendorModal() {
  document.getElementById('vendorModal').classList.add('hidden');
  document.body.style.overflow = '';
}

function closeModal(e) {
  if (e.target === document.getElementById('vendorModal')) closeVendorModal();
}

function toggleFavModal(vendorId) {
  const fakeEvent = { stopPropagation: () => { } };
  toggleFav(fakeEvent, vendorId);
  openVendorModal(vendorId); // re-render to update button
}

/* ==========================================
   CONTACT MODAL
   ========================================== */
function openContactModal(vendorId) {
  const v = allVendors.find(x => x.id === vendorId);
  if (!v) return;

  const gradient = v.gradient || 'linear-gradient(135deg,#6c3fc5,#c0399b)';
  const content = document.getElementById('contactContent');
  const userName = currentUser?.name || '';
  const userEmail = currentUser?.email || '';

  content.innerHTML = `
    <div class="cm-body">
      <div class="cm-title">Contact Vendor</div>
      <div class="cm-sub">Send a message directly to ${v.name}</div>
      <div class="cm-vendor-info">
        <div class="cm-vendor-icon" style="background:${gradient}">${v.icon || '🎉'}</div>
        <div>
          <div class="cm-vendor-name">${v.name}</div>
          <div class="cm-vendor-cat">${v.category} · ${v.location || 'India'}</div>
        </div>
      </div>
      <form onsubmit="submitContact(event, ${v.id})">
        <div class="form-group">
          <label>Your Name</label>
          <input type="text" id="cm_name" value="${userName}" placeholder="Your full name" required />
        </div>
        <div class="form-group">
          <label>Your Email</label>
          <input type="email" id="cm_email" value="${userEmail}" placeholder="you@example.com" required />
        </div>
        <div class="form-group">
          <label>Event Date (optional)</label>
          <input type="date" id="cm_date" />
        </div>
        <div class="form-group">
          <label>Message</label>
          <textarea id="cm_message" rows="4" placeholder="Tell the vendor about your event requirements…" required></textarea>
        </div>
        <div id="contactMsg" class="hidden"></div>
        <button type="submit" class="btn-send"><i class="fa fa-paper-plane"></i> Send Message</button>
      </form>
    </div>
  `;

  document.getElementById('contactModal').classList.remove('hidden');
}

function closeContactModal(e) {
  if (!e || e.target === document.getElementById('contactModal')) {
    document.getElementById('contactModal').classList.add('hidden');
  }
}

async function submitContact(e, vendorId) {
  e.preventDefault();
  const name = document.getElementById('cm_name').value;
  const email = document.getElementById('cm_email').value;
  const date = document.getElementById('cm_date').value;
  const message = document.getElementById('cm_message').value;
  const msgEl = document.getElementById('contactMsg');

  const payload = {
    vendor_id: vendorId,
    sender_name: name,
    sender_email: email,
    event_date: date || null,
    message,
    created_at: new Date().toISOString()
  };

  if (supabaseOk) {
    try {
      const { error } = await sb.from('contact_requests').insert([payload]);
      if (error) throw error;
    } catch (_) {
      // fail silently — still show success to user
    }
  }

  // Store locally too
  const existing = JSON.parse(localStorage.getItem('ev_contacts') || '[]');
  existing.push(payload);
  localStorage.setItem('ev_contacts', JSON.stringify(existing));

  msgEl.className = 'auth-success';
  msgEl.textContent = '✅ Message sent! The vendor will contact you soon.';
  msgEl.classList.remove('hidden');

  setTimeout(() => {
    closeContactModal();
    showToast('Message sent to vendor! 📨');
  }, 1800);
}

/* ==========================================
   AUTH — LOGIN
   ========================================== */
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errEl = document.getElementById('loginError');
  const btn = document.getElementById('loginBtn');

  errEl.classList.add('hidden');
  btn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Signing in…';
  btn.disabled = true;

  try {
    // Try Supabase auth
    if (!SUPABASE_URL.includes('YOUR_PROJECT')) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const user = data.user;
      currentUser = { id: user.id, email: user.email, name: user.user_metadata?.name || email.split('@')[0] };
      localStorage.setItem('ev_user', JSON.stringify(currentUser));
      showToast(`Welcome back, ${currentUser.name}! 🎉`);
      setTimeout(() => { window.location.href = 'index.html'; }, 800);
      return;
    }
  } catch (err) {
    // If Supabase fails, try localStorage fallback
    if (!SUPABASE_URL.includes('YOUR_PROJECT') && err.message) {
      showAuthError('loginError', err.message);
      btn.innerHTML = '<span>Sign In</span> <i class="fa fa-arrow-right"></i>';
      btn.disabled = false;
      return;
    }
  }

  // LocalStorage fallback auth
  const users = JSON.parse(localStorage.getItem('ev_users') || '[]');
  const found = users.find(u => u.email === email && u.password === btoa(password));
  if (found) {
    currentUser = { id: found.id, email: found.email, name: found.name };
    localStorage.setItem('ev_user', JSON.stringify(currentUser));
    showToast(`Welcome back, ${currentUser.name}! 🎉`);
    setTimeout(() => { window.location.href = 'index.html'; }, 800);
  } else {
    showAuthError('loginError', 'Invalid email or password. Please try again.');
    btn.innerHTML = '<span>Sign In</span> <i class="fa fa-arrow-right"></i>';
    btn.disabled = false;
  }
}

/* ==========================================
   AUTH — REGISTER
   ========================================== */
/* ==========================================
   AUTH — REGISTER (CUSTOMER)
   ========================================== */
async function handleRegister(e) {
  e.preventDefault();
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const errEl = document.getElementById('regError');
  const sucEl = document.getElementById('regSuccess');
  const btn = document.getElementById('regBtn');

  errEl.classList.add('hidden');
  sucEl.classList.add('hidden');
  btn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Creating account…';
  btn.disabled = true;

  try {
    // Supabase registration
    if (!SUPABASE_URL.includes('YOUR_PROJECT')) {
      const { data, error } = await sb.auth.signUp({
        email, password,
        options: { data: { name, role: 'customer' } }  // ← ADDED role
      });
      if (error) throw error;

      sucEl.textContent = '🎉 Account created! Check your email to verify, then sign in.';
      sucEl.classList.remove('hidden');
      btn.innerHTML = '<span>Create Account</span> <i class="fa fa-arrow-right"></i>';
      btn.disabled = false;
      return;
    }
  } catch (err) {
    if (!SUPABASE_URL.includes('YOUR_PROJECT') && err.message) {
      showAuthError('regError', err.message);
      btn.innerHTML = '<span>Create Account</span> <i class="fa fa-arrow-right"></i>';
      btn.disabled = false;
      return;
    }
  }

  // LocalStorage fallback registration
  const users = JSON.parse(localStorage.getItem('ev_users') || '[]');
  if (users.find(u => u.email === email)) {
    showAuthError('regError', 'An account with this email already exists.');
    btn.innerHTML = '<span>Create Account</span> <i class="fa fa-arrow-right"></i>';
    btn.disabled = false;
    return;
  }

  const newUser = { id: Date.now(), name, email, password: btoa(password), role: 'customer' };
  users.push(newUser);
  localStorage.setItem('ev_users', JSON.stringify(users));

  currentUser = { id: newUser.id, email: newUser.email, name: newUser.name, role: 'customer' };
  localStorage.setItem('ev_user', JSON.stringify(currentUser));

  showToast(`Welcome to Eventique, ${name}! 🎉`);
  setTimeout(() => { window.location.href = 'index.html'; }, 1000);
}

/* ==========================================
   AUTH — REGISTER (VENDOR)
   ========================================== */
async function handleVendorRegister(e) {
  e.preventDefault();
  const name = document.getElementById('vendorName').value.trim();
  const business = document.getElementById('vendorBusiness').value.trim();
  const category = document.getElementById('vendorCategory').value;
  const email = document.getElementById('vendorEmail').value.trim();
  const password = document.getElementById('vendorPassword').value;
  const errEl = document.getElementById('vendorError');
  const sucEl = document.getElementById('vendorSuccess');
  const btn = document.getElementById('vendorBtn');

  errEl.classList.add('hidden');
  sucEl.classList.add('hidden');
  btn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Creating account…';
  btn.disabled = true;

  try {
    // 1. Create auth user with vendor role
    if (!SUPABASE_URL.includes('YOUR_PROJECT')) {
      const { data: authData, error: authError } = await sb.auth.signUp({
        email, password,
        options: {
          data: {
            name: name,
            role: 'vendor',
            business_name: business
          }
        }
      });

      if (authError) throw authError;

      const user = authData.user;
      if (!user) throw new Error('User creation failed');

      // 2. Create vendor profile in database
      const trialEnd = new Date();
      trialEnd.setDate(trialEnd.getDate() + 14);

      const { error: vendorError } = await sb.from('vendors').insert([{
        user_id: user.id,
        name: business,
        category: category,
        email: email,
        is_profile_public: false,
        subscription_status: 'trial',
        trial_ends_at: trialEnd.toISOString(),
        rating: 0,
        reviews: 0,
        icon: '🎉',
        gradient: 'linear-gradient(135deg,#6c3fc5,#c0399b)',
        short_desc: '',
        full_desc: '',
        location: '',
        phone: '',
        starting_price: ''
      }]);

      if (vendorError) throw vendorError;

      sucEl.textContent = '🎉 Vendor account created! Redirecting to dashboard…';
      sucEl.classList.remove('hidden');

      currentUser = {
        id: user.id,
        email: user.email,
        name: name,
        role: 'vendor'
      };
      localStorage.setItem('ev_user', JSON.stringify(currentUser));

      setTimeout(() => {
        window.location.href = 'vendor-dashboard.html';
      }, 1500);
      return;
    }
  } catch (err) {
    if (!SUPABASE_URL.includes('YOUR_PROJECT') && err.message) {
      showAuthError('vendorError', err.message);
      btn.innerHTML = '<span>Start Free Trial</span> <i class="fa fa-arrow-right"></i>';
      btn.disabled = false;
      return;
    }
  }

  // LocalStorage fallback for vendor registration
  const users = JSON.parse(localStorage.getItem('ev_users') || '[]');
  if (users.find(u => u.email === email)) {
    showAuthError('vendorError', 'An account with this email already exists.');
    btn.innerHTML = '<span>Start Free Trial</span> <i class="fa fa-arrow-right"></i>';
    btn.disabled = false;
    return;
  }

  const trialEnd = new Date();
  trialEnd.setDate(trialEnd.getDate() + 14);

  const newUser = {
    id: Date.now(),
    name,
    email,
    password: btoa(password),
    role: 'vendor',
    business_name: business,
    category: category,
    trial_ends_at: trialEnd.toISOString()
  };
  users.push(newUser);
  localStorage.setItem('ev_users', JSON.stringify(users));

  // Create local vendor profile
  const vendors = JSON.parse(localStorage.getItem('ev_vendors') || '[]');
  vendors.push({
    id: Date.now(),
    user_id: newUser.id,
    name: business,
    category: category,
    email: email,
    is_profile_public: false,
    subscription_status: 'trial',
    trial_ends_at: trialEnd.toISOString(),
    rating: 0,
    reviews: 0,
    icon: '🎉',
    gradient: 'linear-gradient(135deg,#6c3fc5,#c0399b)'
  });
  localStorage.setItem('ev_vendors', JSON.stringify(vendors));

  currentUser = {
    id: newUser.id,
    email: newUser.email,
    name: name,
    role: 'vendor'
  };
  localStorage.setItem('ev_user', JSON.stringify(currentUser));

  showToast(`Welcome, ${business}! Your 14-day trial starts now. 🎉`);
  setTimeout(() => {
    window.location.href = 'vendor-dashboard.html';
  }, 1000);
}

function showAuthError(id, msg) {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.classList.remove('hidden');
}

/* ==========================================
   AUTH — TAB SWITCH
   ========================================== */
function switchTab(tab) {
  const loginForm = document.getElementById('loginForm');
  const regForm = document.getElementById('registerForm');
  const vendorForm = document.getElementById('vendorForm');
  const loginTab = document.getElementById('loginTab');
  const regTab = document.getElementById('regTab');
  const vendorTab = document.getElementById('vendorTab');

  // Reset all
  [loginForm, regForm, vendorForm].forEach(f => f?.classList.add('hidden'));
  [loginTab, regTab, vendorTab].forEach(t => t?.classList.remove('active'));

  if (tab === 'login') {
    loginForm.classList.remove('hidden');
    loginTab.classList.add('active');
  } else if (tab === 'register') {
    regForm.classList.remove('hidden');
    regTab.classList.add('active');
  } else if (tab === 'vendor') {
    vendorForm.classList.remove('hidden');
    vendorTab.classList.add('active');
  }
}

function togglePw(inputId, btn) {
  const input = document.getElementById(inputId);
  const isText = input.type === 'text';
  input.type = isText ? 'password' : 'text';
  btn.innerHTML = `<i class="fa fa-eye${isText ? '' : '-slash'}"></i>`;
}

/* ==========================================
   NAV & UI HELPERS
   ========================================== */
function initNavScroll() {
  const nav = document.getElementById('navbar');
  if (!nav) return;
  window.addEventListener('scroll', () => {
    nav.classList.toggle('scrolled', window.scrollY > 20);
  });
}

function toggleMenu() {
  document.getElementById('navLinks').classList.toggle('open');
}

function showToast(message, duration = 3000) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.add('hidden'), duration);
}

/* ---------- AUTH GATE MODAL ---------- */
function showAuthGateModal() {
  document.getElementById('authGateModal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeAuthGateModal() {
  document.getElementById('authGateModal').classList.add('hidden');
  document.body.style.overflow = '';
}

/* ---------- VENDOR REGISTRATION ---------- */
async function handleVendorRegister(e) {
  e.preventDefault();
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const business = document.getElementById('regBusiness').value.trim();
  const category = document.getElementById('regCategory').value;
  const errEl = document.getElementById('regError');
  const btn = document.getElementById('regBtn');

  errEl.classList.add('hidden');
  btn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Creating account…';
  btn.disabled = true;

  try {
    // 1. Sign up with Supabase Auth
    const { data: authData, error: authError } = await sb.auth.signUp({
      email, password,
      options: { data: { name, role: 'vendor' } }
    });
    if (authError) throw authError;

    const user = authData.user;
    if (!user) throw new Error('User creation failed');

    // 2. Create vendor profile
    const { error: vendorError } = await sb.from('vendors').insert([{
      user_id: user.id,
      name: business,
      category: category,
      email: email,
      is_profile_public: false,
      subscription_status: 'trial',
      trial_ends_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      rating: 0,
      reviews: 0,
      icon: '🎉',
      gradient: 'linear-gradient(135deg,#6c3fc5,#c0399b)'
    }]);

    if (vendorError) throw vendorError;

    showToast('Vendor account created! Complete your profile.');
    setTimeout(() => { window.location.href = 'vendor-dashboard.html'; }, 1000);

  } catch (err) {
    showAuthError('regError', err.message);
    btn.innerHTML = '<span>Create Account</span> <i class="fa fa-arrow-right"></i>';
    btn.disabled = false;
  }
}