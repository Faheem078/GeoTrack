// @ts-nocheck
/* ============================================================
   GeoTrack – IP Location Finder  |  app.js
   ============================================================ */

// ── Constants ──────────────────────────────────────────────
const IPSTACK_KEY  = '5460edb60613519eea06cfa7fdc8c571';
const IPSTACK_BASE = 'http://api.ipstack.com';
const TILE_DARK    = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const TILE_LIGHT   = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
const TILE_ATTR    = '&copy; <a href="https://carto.com/">CARTO</a> &copy; <a href="https://openstreetmap.org">OpenStreetMap</a>';

// ── State ───────────────────────────────────────────────────
let map = null;
let tileLayer = null;
let marker = null;
let isDark = true;

// ── DOM refs ────────────────────────────────────────────────
const $ = id => document.getElementById(id);

const DOM = {
  themeToggle: $('themeToggle'),
  themeIcon: $('themeIcon'),
  hamburger: $('hamburger'),
  navLinks: $('navLinks'),
  navbar: $('navbar'),
  ipInput: $('ipInput'),
  searchBtn: $('searchBtn'),
  errorBanner: $('errorBanner'),
  errorMsg: $('errorMessage'),
  mapLoading: $('mapLoading'),
  mapOverlay: $('mapOverlay'),
  mapText: $('mapOverlayText'),
  // Info fields
  infoIp: $('info-ip'),
  infoLoc: $('info-location'),
  infoIsp: $('info-isp'),
  infoTz: $('info-timezone'),
  infoRegion: $('info-region'),
  infoCountry: $('info-country'),
  infoCoords: $('info-coords'),
  infoPostal: $('info-postal'),
};

// ── Helpers ─────────────────────────────────────────────────
function setThemeAttr(dark) {
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
}

function buildApiUrl(ip) {
  // ipstack: /check = auto-detect, /<ip> = specific IP lookup
  const endpoint = ip ? `${IPSTACK_BASE}/${ip}` : `${IPSTACK_BASE}/check`;
  return `${endpoint}?access_key=${IPSTACK_KEY}`;
}

function skeletonHtml() {
  return '<span class="skeleton"></span>';
}

function setSkeletons() {
  [DOM.infoIp, DOM.infoLoc, DOM.infoIsp, DOM.infoTz,
  DOM.infoRegion, DOM.infoCountry, DOM.infoCoords, DOM.infoPostal].forEach(
    el => { if (el) el.innerHTML = skeletonHtml(); }
  );
}

function safeText(el, value, fallback = 'N/A') {
  if (el) el.textContent = value || fallback;
}

function hideError() {
  DOM.errorBanner.style.display = 'none';
}

function showError(msg) {
  DOM.errorMsg.textContent = msg || 'Unable to fetch IP data. Please try again.';
  DOM.errorBanner.style.display = 'flex';
}

function flag(countryCode) {
  if (!countryCode) return '';
  return countryCode.toUpperCase().replace(/./g, ch =>
    String.fromCodePoint(127397 + ch.charCodeAt(0))
  );
}

// ── Scroll – Navbar highlight ────────────────────────────────
window.addEventListener('scroll', () => {
  // Sticky shadow
  DOM.navbar.classList.toggle('scrolled', window.scrollY > 20);

  // Active nav link based on section in view
  const sections = document.querySelectorAll('section[id]');
  const links = document.querySelectorAll('.nav-link');
  let current = '';

  sections.forEach(section => {
    if (window.scrollY >= section.offsetTop - 120) current = section.getAttribute('id');
  });

  links.forEach(link => {
    link.classList.remove('active');
    if (link.getAttribute('href') === `#${current}`) link.classList.add('active');
  });
});

// ── Hamburger Menu ───────────────────────────────────────────
DOM.hamburger.addEventListener('click', () => {
  DOM.navLinks.classList.toggle('open');
});

document.querySelectorAll('.nav-link').forEach(link => {
  link.addEventListener('click', () => DOM.navLinks.classList.remove('open'));
});

// ── Dark / Light Mode ────────────────────────────────────────
function applyTheme(dark) {
  isDark = dark;
  setThemeAttr(dark);
  DOM.themeIcon.className = dark ? 'fas fa-moon' : 'fas fa-sun';
  updateMapTiles(dark);
  localStorage.setItem('geotrack-theme', dark ? 'dark' : 'light');
}

DOM.themeToggle.addEventListener('click', () => applyTheme(!isDark));

// Restore saved theme
const savedTheme = localStorage.getItem('geotrack-theme');
if (savedTheme === 'light') applyTheme(false);

// ── Leaflet Map Init ─────────────────────────────────────────
function initMap(lat, lon) {
  if (!map) {
    map = L.map('map', {
      center: [lat, lon],
      zoom: 11,
      zoomControl: true,
    });

    tileLayer = L.tileLayer(isDark ? TILE_DARK : TILE_LIGHT, {
      attribution: TILE_ATTR,
      subdomains: 'abcd',
      maxZoom: 20,
    }).addTo(map);
  } else {
    map.setView([lat, lon], 11, { animate: true, duration: 1.2 });
    if (tileLayer) {
      tileLayer.setUrl(isDark ? TILE_DARK : TILE_LIGHT);
    }
  }

  // Custom marker icon
  const markerHtml = `
    <div style="position:relative;width:40px;height:40px;display:flex;align-items:center;justify-content:center;">
      <div style="width:36px;height:36px;background:linear-gradient(135deg,#3b82f6,#8b5cf6);border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:3px solid white;box-shadow:0 4px 16px rgba(59,130,246,0.6);"></div>
      <div style="position:absolute;width:56px;height:56px;border:2px solid rgba(59,130,246,0.4);border-radius:50%;animation:pulse 2s ease-in-out infinite;"></div>
    </div>`;

  const icon = L.divIcon({
    html: markerHtml,
    className: '',
    iconSize: [40, 40],
    iconAnchor: [20, 36],
    popupAnchor: [0, -40],
  });

  if (marker) {
    marker.setLatLng([lat, lon]);
  } else {
    marker = L.marker([lat, lon], { icon }).addTo(map);
  }

  // Hide loading overlay
  DOM.mapLoading.style.opacity = '0';
  setTimeout(() => { DOM.mapLoading.style.display = 'none'; }, 400);
}

function updateMapTiles(dark) {
  if (!tileLayer) return;
  tileLayer.setUrl(dark ? TILE_DARK : TILE_LIGHT);
}

// ── Normalize ipstack response ────────────────────────────────
function normalizeIpApi(d) {
  return {
    ip           : d.ip,
    city         : d.city,
    region       : d.region_name,
    country_code : d.country_code,
    country_name : d.country_name,
    org          : (d.connection && d.connection.isp) || '',
    timezone     : d.time_zone ? d.time_zone.id : '',
    latitude     : d.latitude,
    longitude    : d.longitude,
    postal       : d.zip,
    currency     : d.currency ? d.currency.code : null,
  };
}

// ── Fetch & Display IP Data ───────────────────────────────────
async function fetchIpData(ip) {
  hideError();
  setSkeletons();

  // Show map loading spinner if map exists
  if (!map) {
    DOM.mapLoading.style.display = 'flex';
    DOM.mapLoading.style.opacity = '1';
  }

  DOM.mapText.textContent = 'Fetching location data…';

  try {
    let data;

    // ipstack: auto-detect (/check) or specific IP
    const fetchUrl = buildApiUrl(ip);
    const res = await fetch(fetchUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    // ipstack returns { success: false, error: { info: '...' } } on failure
    if (raw.success === false) throw new Error((raw.error && raw.error.info) || 'IP lookup failed');
    data = normalizeIpApi(raw);

    renderIpInfo(data);
    updateMapOverlay(data);

    const lat = parseFloat(data.latitude);
    const lon = parseFloat(data.longitude);

    if (!isNaN(lat) && !isNaN(lon)) {
      initMap(lat, lon);

      // Bind popup
      if (marker) {
        marker.bindPopup(`
          <div style="font-family:Poppins,sans-serif;min-width:180px;">
            <div style="font-weight:700;font-size:1rem;margin-bottom:8px;">${flag(data.country_code)} ${data.city || 'Unknown'}</div>
            <div style="font-size:0.82rem;line-height:1.7;opacity:0.85;">
              <div><b>IP:</b> ${data.ip}</div>
              <div><b>Region:</b> ${data.region || 'N/A'}</div>
              <div><b>Country:</b> ${data.country_name || 'N/A'}</div>
              <div><b>ISP:</b> ${data.org || 'N/A'}</div>
              <div><b>Timezone:</b> ${data.timezone || 'N/A'}</div>
            </div>
          </div>
        `).openPopup();
      }
    } else {
      throw new Error('Coordinates not available for this IP.');
    }

  } catch (err) {
    console.error('GeoTrack error:', err);
    showError(err.message || 'Failed to fetch IP geolocation data.');
    DOM.mapLoading.style.display = 'none';

    // Clear skeletons with error text
    [DOM.infoIp, DOM.infoLoc, DOM.infoIsp, DOM.infoTz,
    DOM.infoRegion, DOM.infoCountry, DOM.infoCoords, DOM.infoPostal].forEach(
      el => { if (el) el.textContent = '—'; }
    );
  }
}

function renderIpInfo(d) {
  safeText(DOM.infoIp, d.ip);
  safeText(DOM.infoLoc, `${flag(d.country_code)} ${d.city || ''}${d.city && d.region ? ', ' : ''}${d.region || ''}`);
  safeText(DOM.infoIsp, d.org);
  safeText(DOM.infoTz, d.timezone);
  safeText(DOM.infoRegion, `${flag(d.country_code)} ${d.region || 'N/A'}`);
  safeText(DOM.infoCountry, `${flag(d.country_code)} ${d.country_name || 'N/A'}`);
  safeText(DOM.infoCoords, d.latitude && d.longitude ? `${(+d.latitude).toFixed(4)}°, ${(+d.longitude).toFixed(4)}°` : 'N/A');
  safeText(DOM.infoPostal, `${d.postal || 'N/A'} · ${d.currency || 'N/A'}`);
}

function updateMapOverlay(d) {
  const city = d.city || '';
  const country = d.country_name || '';
  const label = [city, country].filter(Boolean).join(', ') || d.ip || 'Unknown';
  if (DOM.mapText) DOM.mapText.textContent = label;
}

// ── Search ───────────────────────────────────────────────────
function handleSearch() {
  const val = DOM.ipInput.value.trim();
  // Basic IP validation (IPv4 or IPv6 or empty)
  if (val && !/^([0-9a-fA-F:.]+)$/.test(val)) {
    showError('Please enter a valid IP address (e.g. 8.8.8.8).');
    return;
  }
  fetchIpData(val || null);
  // Scroll down to info
  setTimeout(() => {
    document.getElementById('ip-info').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 300);
}

DOM.searchBtn.addEventListener('click', handleSearch);

DOM.ipInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') handleSearch();
});

// ── Intersection Observer – fade animations ──────────────────
const observerOpts = { threshold: 0.12, rootMargin: '0px 0px -50px 0px' };
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.style.animationPlayState = 'running';
      observer.unobserve(entry.target);
    }
  });
}, observerOpts);

document.querySelectorAll('.animated-fade-up').forEach(el => {
  el.style.animationPlayState = 'paused';
  observer.observe(el);
});

// ── Smooth Scroll for anchor links ─────────────────────────
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', e => {
    const target = document.querySelector(anchor.getAttribute('href'));
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});

// ── Init on page load ─────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  // Slight delay so the page paints first
  setTimeout(() => fetchIpData(null), 600);
});
