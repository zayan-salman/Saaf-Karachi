const $ = id => document.getElementById(id);

const STORE = {
    users: 'saaf_users_v1',
    complaints: 'saaf_complaints_v1',
    votes: 'saaf_votes_v1',
    session: 'saaf_session_v1',
    theme: 'saaf_theme',
    gemini: 'saaf_gemini_key'
};

// ---------- THEME ----------

function syncThemeBtn() {
    const t = document.documentElement.getAttribute('data-theme') || 'dark';
    const btn = $('themeBtn');
    if (btn) {
        btn.textContent = t === 'light' ? '🌙' : '☀️';
        btn.setAttribute('aria-label', t === 'light' ? 'Switch to dark mode' : 'Switch to light mode');
        btn.title = t === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
    }
}

function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem(STORE.theme, next); } catch {}
    syncThemeBtn();
}

syncThemeBtn();

// ---------- LOADER ----------

const start = performance.now();
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function loading(now) {
    if (reduceMotion) {
        $('loader').classList.add('gone');
        return;
    }

    const p = Math.max(0, Math.min((now - start) / 600, 1));
    if ($('meter')) $('meter').style.width = p * 100 + '%';
    if ($('pct')) $('pct').textContent = Math.round(p * 100) + '%';

    p < 1
        ? requestAnimationFrame(loading)
        : $('loader').classList.add('gone');
}

requestAnimationFrame(loading);

// ---------- HELPERS ----------

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const arg = v => JSON.stringify(v).replace(/"/g, '&quot;');

let toastTimer;
const toast = m => {
    $('toast').textContent = m;
    $('toast').style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').style.display = 'none', 3800);
};

async function hashPassword(pw) {
    try {
        if (crypto?.subtle) {
            const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pw));
            return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
        }
    } catch {}
    return 'plain:' + pw;
}

function readJSON(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function writeJSON(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch {
        toast('Browser storage is full. Try removing old complaints or using a smaller photo.');
        return false;
    }
}

const uid = prefix => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

// ---------- SEED DATA ----------

const SEED_USERS = [
    {
        id: 'u_admin',
        full_name: 'Zayan Salman (Admin)',
        email: 'admin@saafkarachi.pk',
        password_hash: 'plain:admin123',
        role: 'admin',
        points: 120,
        created_at: new Date('2026-12-20T09:00:00Z').toISOString()
    },
    {
        id: 'u_worker',
        full_name: 'Bilal Ahmed (Volunteer)',
        email: 'worker@saafkarachi.pk',
        password_hash: 'plain:worker123',
        role: 'worker',
        points: 80,
        created_at: new Date('2026-12-21T10:30:00Z').toISOString()
    },
    {
        id: 'u_citizen',
        full_name: 'Ayesha Khan',
        email: 'citizen@saafkarachi.pk',
        password_hash: 'plain:citizen123',
        role: 'citizen',
        points: 30,
        created_at: new Date('2026-12-22T12:00:00Z').toISOString()
    }
];

const SEED_COMPLAINTS = [
    {
        id: 1,
        user_id: 'u_citizen',
        title: 'Garbage pile',
        description: 'Large pile of household waste near Empress Market east gate blocking pedestrian path.',
        location: 'Saddar',
        latitude: 24.8621,
        longitude: 67.0282,
        image_url: '',
        status: 'pending',
        created_at: new Date('2026-12-23T08:15:00Z').toISOString()
    },
    {
        id: 2,
        user_id: 'u_citizen',
        title: 'Blocked drain',
        description: 'Plastic bags clogging the roadside storm drain outside Block 13-D market.',
        location: 'Gulshan',
        latitude: 24.9186,
        longitude: 67.0951,
        image_url: '',
        status: 'progress',
        created_at: new Date('2026-12-23T14:40:00Z').toISOString()
    },
    {
        id: 3,
        user_id: 'u_worker',
        title: 'Garbage pile',
        description: 'Overflowing bin near Clifton coastal walkway — cleaned by weekend volunteer drive.',
        location: 'Clifton',
        latitude: 24.8141,
        longitude: 67.0315,
        image_url: '',
        status: 'done',
        created_at: new Date('2026-12-22T16:10:00Z').toISOString()
    }
];

const SEED_VOTES = [
    { id: 'v_1', user_id: 'u_worker', complaint_id: 1, created_at: new Date().toISOString() },
    { id: 'v_2', user_id: 'u_admin', complaint_id: 1, created_at: new Date().toISOString() },
    { id: 'v_3', user_id: 'u_citizen', complaint_id: 2, created_at: new Date().toISOString() }
];

function ensureSeed() {
    if (!localStorage.getItem(STORE.users)) {
        writeJSON(STORE.users, SEED_USERS);
    }
    if (!localStorage.getItem(STORE.complaints)) {
        writeJSON(STORE.complaints, SEED_COMPLAINTS);
    }
    if (!localStorage.getItem(STORE.votes)) {
        writeJSON(STORE.votes, SEED_VOTES);
    }
}

async function passwordMatches(user, plainPw) {
    if (!user?.password_hash) return false;
    if (user.password_hash.startsWith('plain:')) {
        return user.password_hash === 'plain:' + plainPw;
    }
    return user.password_hash === await hashPassword(plainPw);
}

// ---------- CONSTANTS ----------

const LABEL = {
    pending: 'Pending',
    assigned: 'Assigned',
    progress: 'In progress',
    done: 'Cleaned'
};

const AREAS = [
    'Saddar',
    'Gulshan',
    'Gulistan-e-Jauhar',
    'Nazimabad',
    'North Karachi',
    'Korangi',
    'Landhi',
    'Malir',
    'Lyari',
    'Orangi',
    'Keamari',
    'Clifton',
    'Baldia',
    'Surjani'
];

// Public water sabeels and shaded parks/cooling points across Karachi
const COOL_SPOTS = [
    { name: 'Frere Hall Gardens', area: 'Saddar', kind: 'both', lat: 24.8469, lng: 67.0326, note: 'Shaded trees, benches & drinking water' },
    { name: 'Bagh Ibne Qasim', area: 'Clifton', kind: 'both', lat: 24.8126, lng: 67.0308, note: 'Coastal park with shade & water kiosks' },
    { name: 'Empress Market Shade Point', area: 'Saddar', kind: 'water', lat: 24.8626, lng: 67.0289, note: 'Community water sabeel near market gate' },
    { name: 'Burnes Road Sabeel', area: 'Saddar', kind: 'water', lat: 24.8551, lng: 67.0169, note: 'Free chilled drinking water point' },
    { name: 'Safari Park Shade Zone', area: 'Gulistan-e-Jauhar', kind: 'shade', lat: 24.9221, lng: 67.1103, note: 'Large tree canopy & shaded walking paths' },
    { name: 'Askari Park', area: 'Gulshan', kind: 'both', lat: 24.8884, lng: 67.0688, note: 'Shaded family seating & water coolers' },
    { name: 'Hill Park', area: 'Clifton', kind: 'shade', lat: 24.8712, lng: 67.0715, note: 'Hilltop breeze, trees & covered spots' },
    { name: 'Zamzama Park', area: 'Clifton', kind: 'both', lat: 24.8189, lng: 67.0434, note: 'Shaded track & drinking water fountain' },
    { name: 'Allama Iqbal Park (Gulshan)', area: 'Gulshan', kind: 'shade', lat: 24.9181, lng: 67.0942, note: 'Neighborhood park with green shade' },
    { name: 'Paposh Nagar Park & Sabeel', area: 'Nazimabad', kind: 'both', lat: 24.9154, lng: 67.0332, note: 'Community shade & public water station' },
    { name: 'Buffer Zone Family Park', area: 'North Karachi', kind: 'shade', lat: 24.9597, lng: 67.0642, note: 'Shaded benches & open air' },
    { name: 'Korangi No. 4 Water Point', area: 'Korangi', kind: 'water', lat: 24.8358, lng: 67.1319, note: 'Filtered drinking water station' },
    { name: 'Landhi Community Park', area: 'Landhi', kind: 'both', lat: 24.8442, lng: 67.1943, note: 'Shaded seating & water cooler' },
    { name: 'Malir Model Park', area: 'Malir', kind: 'both', lat: 24.8935, lng: 67.2063, note: 'Trees, covered huts & drinking water' },
    { name: 'Kakri Ground Shade Spot', area: 'Lyari', kind: 'water', lat: 24.8685, lng: 66.9964, note: 'Community water & relief point' },
    { name: 'Orangi Town Community Park', area: 'Orangi', kind: 'shade', lat: 24.9462, lng: 66.9888, note: 'Open shaded neighborhood park' },
    { name: 'Keamari Jetty Relief Point', area: 'Keamari', kind: 'water', lat: 24.8183, lng: 66.9765, note: 'Free water station near jetty road' },
    { name: 'Surjani Sector 7 Park', area: 'Surjani', kind: 'shade', lat: 25.0211, lng: 67.0659, note: 'Shaded seating for families' }
];

const COOL_LABEL = {
    water: '💧 Water',
    shade: '🌳 Shade',
    both: '💧🌳 Water & Shade'
};

// ---------- STATE ----------

let me = null;
let list = [];
let votes = [];
let people = [];
let map = null;
let pos = null;
let pickMarker = null;
let reportLayer = null;
let waterLayer = null;
let shadeLayer = null;
let mapLayers = { reports: true, water: true, shade: true };
let weather = null;
let lastAiText = '';

const guide = `
<div class="box">
    <h2>How it works</h2>
    <ol>
        <li>Create an account or log in instantly (all data persists in your browser via <code>localStorage</code>).</li>
        <li>Spot a garbage pile? Pick your area, enter a description, upload a photo, share location (or tap the map), and optionally scan recyclables with <b>Gemini AI</b>.</li>
        <li>Volunteers and admins can claim open clean-ups, update status, and mark them cleaned (+10 points).</li>
        <li>Check the live <b>Heat Warning</b> banner to find the nearest public <b>water &amp; shade points</b>.</li>
    </ol>
    <p>For an official government complaint, call <b>1128</b>.</p>
</div>
`;

const cName = p => p?.full_name || p?.email || 'Citizen';
const normalizeStatus = s => (LABEL[s] ? s : 'pending');

// ---------- HEAT & COOLING ----------

function haversine(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = d => d * Math.PI / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function heatLevel(feels) {
    if (feels >= 42) return { cls: 'extreme', tagCls: 'heat-extreme-tag', label: 'EXTREME HEAT ALERT', tip: 'Stay indoors from 11 AM–5 PM. Drink ORS/water frequently. Call 1128 / Edhi for heatstroke help.' };
    if (feels >= 38) return { cls: 'warning', tagCls: 'heat-warn-tag', label: 'HIGH HEAT WARNING', tip: 'Avoid direct sun between 12–4 PM. Carry water and rest in shade points below.' };
    if (feels >= 32) return { cls: 'caution', tagCls: 'progress', label: 'HEAT CAUTION', tip: 'Stay hydrated and wear light clothes when outdoors.' };
    return { cls: 'safe', tagCls: 'done', label: 'COMFORTABLE / LOW HEAT', tip: 'Good weather for a neighborhood clean-up! Still bring water.' };
}

async function loadWeather() {
    const lat = pos ? pos.latitude : 24.8607;
    const lng = pos ? pos.longitude : 67.0011;
    try {
        const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,apparent_temperature,relative_humidity_2m&timezone=Asia%2FKarachi`);
        if (!res.ok) throw new Error('Weather unavailable');
        const data = await res.json();
        const cur = data.current;
        weather = {
            temp: Math.round(cur.temperature_2m),
            feels: Math.round(cur.apparent_temperature),
            humidity: Math.round(cur.relative_humidity_2m),
            live: true
        };
    } catch {
        weather = { temp: 36, feels: 40, humidity: 58, live: false };
    }
    if ($('heatBox')) $('heatBox').innerHTML = heatMarkup();
    const info = heatLevel(weather.feels);
    if ($('heroTemp')) $('heroTemp').textContent = `${weather.temp}°C`;
    if ($('heroHeat')) $('heroHeat').textContent = `${info.label} • Feels ${weather.feels}°C`;
}

function sortedCoolSpots() {
    const baseLat = pos ? pos.latitude : 24.8607;
    const baseLng = pos ? pos.longitude : 67.0011;
    return COOL_SPOTS.map(s => ({
        ...s,
        dist: haversine(baseLat, baseLng, s.lat, s.lng)
    })).sort((a, b) => a.dist - b.dist);
}

function heatMarkup() {
    const w = weather || { temp: '--', feels: 36, humidity: '--', live: false };
    const info = heatLevel(typeof w.feels === 'number' ? w.feels : 36);
    const nearby = sortedCoolSpots().slice(0, 6);

    return `
        <div class="box heat-banner ${info.cls}">
            <div class="heat-top">
                <div>
                    <span class="tag ${info.tagCls}">🌡️ ${info.label}</span>
                    <h2>Karachi Heat &amp; Cooling Points</h2>
                    <p class="muted">${esc(info.tip)}</p>
                </div>
                <div style="text-align:right">
                    <div class="heat-temp">${w.temp}°C</div>
                    <div class="heat-meta">
                        <span>Feels ${w.feels}°C</span>
                        <span>💧 ${w.humidity}%</span>
                    </div>
                    <div class="muted">${weather ? (w.live ? 'Live Open-Meteo' : 'Estimated') : 'Loading weather...'}</div>
                </div>
            </div>

            <div class="cool-grid">
                ${nearby.map(s => `
                    <div class="cool-card">
                        <span class="cool-tag ${s.kind}">${COOL_LABEL[s.kind]}</span>
                        <h4>${esc(s.name)}</h4>
                        <div class="muted">${esc(s.area)} • ${s.dist.toFixed(1)} km ${pos ? 'away' : 'from center'}</div>
                        <p class="muted" style="margin:4px 0 8px">${esc(s.note)}</p>
                        <div class="row-btns">
                            <button class="sm sky" onclick="focusSpot(${s.lat},${s.lng},${arg(s.name)})">Show on map</button>
                            <a class="btn sm mint" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}">Directions</a>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

// ---------- LOCALSTORAGE AUTH & DATA ----------

function load() {
    ensureSeed();
    people = readJSON(STORE.users, []);
    list = readJSON(STORE.complaints, []).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    votes = readJSON(STORE.votes, []);

    const sessionId = localStorage.getItem(STORE.session);
    me = sessionId ? people.find(u => u.id === sessionId) || null : null;

    if (!me) return auth();
    render();
}

function auth() {
    if (map) {
        map.remove();
        map = null;
    }
    pickMarker = null;
    pos = null;
    me = null;
    $('who').innerHTML = '';

    $('app').innerHTML = `
    <div id="heatAnchor"></div>
    <div id="heatBox">${heatMarkup()}</div>
    <div id="reportAnchor" class="box">
        <h2>Log in or create an account</h2>
        <p class="muted">Instant local accounts — no email confirmation required. Everything saves in your browser.</p>
        <input id="nm" placeholder="Full name (for sign up only)">
        <input id="em" type="email" placeholder="Email address">
        <input id="pw" type="password" placeholder="Password (6+ characters)" onkeydown="if(event.key==='Enter')sign(0)">

        <div class="row-btns">
            <button id="loginBtn" onclick="sign(0)">Log in</button>
            <button id="signupBtn" class="primary" onclick="sign(1)">Create account</button>
        </div>

        <p class="muted" style="margin-top:14px">
            <b>Demo accounts:</b>
            <button class="sm ghost" type="button" onclick="quickLogin('admin@saafkarachi.pk','admin123')">Admin</button>
            <button class="sm ghost" type="button" onclick="quickLogin('worker@saafkarachi.pk','worker123')">Volunteer</button>
            <button class="sm ghost" type="button" onclick="quickLogin('citizen@saafkarachi.pk','citizen123')">Citizen</button>
        </p>
    </div>
    ` + guide;

    if (!weather) loadWeather();
}

function quickLogin(email, password) {
    if ($('em')) $('em').value = email;
    if ($('pw')) $('pw').value = password;
    sign(0);
}

async function sign(up) {
    const email = ($('em')?.value || '').trim().toLowerCase();
    const password = $('pw')?.value || '';
    const fullName = ($('nm')?.value || '').trim();

    if (!email || !password) {
        return toast('Please enter your email and password');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return toast('Please enter a valid email address');
    }
    if (up && password.length < 6) {
        return toast('Password must be at least 6 characters');
    }
    if (up && !fullName) {
        return toast('Please enter your full name to sign up');
    }

    ensureSeed();
    const users = readJSON(STORE.users, []);

    if (up) {
        if (users.some(u => u.email.toLowerCase() === email)) {
            return toast('An account with this email already exists. Please log in.');
        }
        const user = {
            id: uid('u'),
            full_name: fullName,
            email,
            password_hash: await hashPassword(password),
            role: 'citizen',
            points: 0,
            created_at: new Date().toISOString()
        };
        users.push(user);
        if (!writeJSON(STORE.users, users)) return;
        localStorage.setItem(STORE.session, user.id);
        toast('Account created! Welcome to Saaf Karachi.');
        load();
    } else {
        const user = users.find(u => u.email.toLowerCase() === email);
        if (!user || !(await passwordMatches(user, password))) {
            return toast('Invalid email or password');
        }
        localStorage.setItem(STORE.session, user.id);
        toast('Logged in successfully.');
        load();
    }
}

function logout() {
    localStorage.removeItem(STORE.session);
    me = null;
    toast('Logged out');
    auth();
}

// ---------- RENDER DASHBOARD ----------

function render() {
    const isAdmin = me.role === 'admin';
    const isWorker = me.role === 'worker';
    const displayName = cName(me);

    $('who').innerHTML = `
        <button class="sm ghost" onclick="logout()">Log out (${esc(displayName)})</button>
    `;

    const done = list.filter(x => x.status === 'done').length;
    const myReports = list.filter(x => x.user_id === me.id);

    let h = `
    <div id="heatAnchor"></div>
    <div id="heatBox">${heatMarkup()}</div>

    <div class="box">
        <div class="heat-top">
            <div>
                <span class="tag assigned">${esc(me.role || 'citizen')}</span>
                <h2 style="margin-top:8px">Welcome, ${esc(displayName)}</h2>
                <p class="muted" style="margin-bottom:0">${esc(me.email || '')}</p>
            </div>
            <div style="text-align:right">
                <div class="metric-label">Your points</div>
                <div class="heat-temp">${me.points ?? 0}</div>
            </div>
        </div>
    </div>

    <div class="stats">
        ${[
            ['Total complaints', list.length],
            ['Open', list.length - done],
            ['Cleaned', done],
            [isAdmin ? 'Registered users' : 'Your submissions', isAdmin ? people.length : myReports.length]
        ].map(([t, n]) => `
            <div class="box">
                <big>${n}</big>
                ${t}
            </div>
        `).join('')}
    </div>

    <div id="reportAnchor" class="box">
        <h2>Report a garbage pile</h2>
        <p class="muted">Upload a photo and pin the location so volunteers and city teams can act quickly.</p>

        <select id="title">
            <option>Garbage pile</option>
            <option>Blocked drain</option>
            <option>Sewage overflow</option>
            <option>Dead animal</option>
            <option>Burning waste</option>
        </select>

        <select id="location">
            ${AREAS.map(a => `<option>${a}</option>`).join('')}
        </select>

        <textarea id="description" placeholder="Describe the problem and a nearby landmark"></textarea>

        <input id="ph" type="file" accept="image/*" onchange="previewPhoto(this)">
        <img id="phPreview" class="preview-img" alt="Selected photo preview">

        <div class="row-btns">
            <button id="locBtn" class="ghost" onclick="locate()">${pos ? '📍 Location added' : '📍 Use my location'}</button>
            <button class="sky" id="scanBtn" onclick="scanRecyclables()">♻️ Scan recyclables (Gemini)</button>
            <button class="primary" id="send" onclick="report()">Submit complaint</button>
        </div>
        <p class="muted" style="margin:8px 0 0">Tip: You can also tap anywhere on the Karachi map below to pin the exact latitude &amp; longitude.</p>

        <div id="aiResult"></div>
    </div>

    <div id="mapAnchor" class="box">
        <h2>Karachi map — Clean &amp; Cool</h2>
        <div class="map-toggles">
            <button class="sm ${mapLayers.reports ? 'on' : ''}" id="tgReports" onclick="toggleLayer('reports')">🗑️ Complaints</button>
            <button class="sm ${mapLayers.water ? 'on' : ''}" id="tgWater" onclick="toggleLayer('water')">💧 Water points</button>
            <button class="sm ${mapLayers.shade ? 'on' : ''}" id="tgShade" onclick="toggleLayer('shade')">🌳 Shade points</button>
        </div>
        <div id="map"></div>
    </div>

    <div class="box">
        <h2>${isAdmin ? 'All complaints (Admin Dashboard)' : isWorker ? 'Clean-up complaints (claim &amp; complete)' : 'Community complaints &amp; your history'}</h2>

        <div class="grid" style="margin-bottom:14px">
            <input id="q" placeholder="Search by location, title, description or ID" oninput="cards()">
            <select id="fs" onchange="cards()">
                <option value="">All statuses</option>
                ${Object.entries(LABEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
            </select>
            <select id="scope" onchange="cards()">
                <option value="all">All complaints (${list.length})</option>
                <option value="mine">My complaints (${myReports.length})</option>
            </select>
        </div>

        <div class="grid" id="cards"></div>
    </div>
    `;

    const areas = {};
    list.filter(x => x.status !== 'done').forEach(x => {
        const loc = x.location || 'Unknown';
        areas[loc] = (areas[loc] || 0) + 1;
    });
    const max = Math.max(1, ...Object.values(areas));

    const rankedPeople = [...people].sort((a, b) => (b.points ?? 0) - (a.points ?? 0));

    h += `
    <div class="grid">
        <div class="box">
            <h3>Areas needing attention</h3>
            ${Object.entries(areas)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 6)
                .map(([a, n]) => `
                    <div style="display:flex;justify-content:space-between;font-size:.88rem">
                        <span>${esc(a)}</span>
                        <span class="muted">${n} open</span>
                    </div>
                    <div class="bar" style="width:${n / max * 100}%"></div>
                `).join('') || '<p class="muted">No open complaints yet.</p>'}
        </div>

        <div class="box">
            <h3>Top citizens</h3>
            <ol>
                ${rankedPeople.slice(0, 5).map(p => `
                    <li>${esc(cName(p))}: <b>${p.points ?? 0}</b> points <span class="muted">(${esc(p.role || 'citizen')})</span></li>
                `).join('')}
            </ol>
        </div>
    </div>
    `;

    if (isAdmin) {
        h += `
        <div class="box">
            <h2>Registered users (Admin)</h2>
            <p class="muted">Manage user roles locally.</p>
            <div style="overflow-x:auto">
                <table style="width:100%;border-collapse:collapse;font-size:.9rem">
                    <thead>
                        <tr style="text-align:left;border-bottom:1px solid var(--border)">
                            <th style="padding:10px 8px">Name</th>
                            <th style="padding:10px 8px">Email</th>
                            <th style="padding:10px 8px">Role</th>
                            <th style="padding:10px 8px">Points</th>
                            <th style="padding:10px 8px">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${people.map(p => `
                            <tr style="border-bottom:1px solid var(--border)">
                                <td style="padding:10px 8px">${esc(cName(p))}</td>
                                <td style="padding:10px 8px" class="muted">${esc(p.email || '—')}</td>
                                <td style="padding:10px 8px"><span class="tag ${p.role === 'admin' ? 'heat-warn-tag' : p.role === 'worker' ? 'assigned' : 'done'}">${esc(p.role || 'citizen')}</span></td>
                                <td style="padding:10px 8px">${p.points ?? 0}</td>
                                <td style="padding:10px 8px">
                                    ${p.id === me.id ? '<span class="muted">You</span>' : `
                                        <select style="width:auto;min-width:120px;margin:0;padding:6px 10px" onchange="setRole(${arg(p.id)}, this.value)">
                                            <option value="citizen" ${p.role === 'citizen' ? 'selected' : ''}>citizen</option>
                                            <option value="worker" ${p.role === 'worker' ? 'selected' : ''}>worker</option>
                                            <option value="admin" ${p.role === 'admin' ? 'selected' : ''}>admin</option>
                                        </select>
                                    `}
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
        `;
    }

    $('app').innerHTML = h + guide;

    cards();
    drawMap();
    if (!weather) loadWeather();
}

function cards() {
    const q = ($('q')?.value || '').trim().toLowerCase();
    const s = $('fs')?.value || '';
    const scope = $('scope')?.value || 'all';
    const isAdmin = me.role === 'admin';
    const isWorker = me.role === 'worker';

    const rows = list.filter(x =>
        (scope !== 'mine' || x.user_id === me.id) &&
        (!s || x.status === s) &&
        `#${x.id} ${x.location || ''} ${x.title || ''} ${x.description || ''}`.toLowerCase().includes(q)
    );

    $('cards').innerHTML = rows.map(x => {
        const voteList = votes.filter(v => String(v.complaint_id) === String(x.id));
        const n = voteList.length;
        const voted = voteList.some(v => v.user_id === me.id);
        const st = normalizeStatus(x.status);
        const dateStr = x.created_at ? new Date(x.created_at).toLocaleDateString() : '';

        let act = '';

        if (isAdmin) {
            act = `
                <select onchange="updateStatus(${arg(x.id)}, this.value)">
                    ${Object.entries(LABEL).map(([k, v]) => `
                        <option value="${k}" ${st === k ? 'selected' : ''}>${v}</option>
                    `).join('')}
                </select>
                <div class="row-btns">
                    <button class="sm ${voted ? 'ghost' : ''}" onclick="vote(${arg(x.id)})" ${voted ? 'disabled' : ''}>
                        👍 ${voted ? 'Voted' : 'Upvote'} (${n})
                    </button>
                    <button class="sm pink" onclick="del(${arg(x.id)})">Delete</button>
                </div>
            `;
        } else if (isWorker && st !== 'done') {
            act = `
                <div class="row-btns">
                    <button class="sm ${voted ? 'ghost' : ''}" onclick="vote(${arg(x.id)})" ${voted ? 'disabled' : ''}>
                        👍 ${voted ? 'Voted' : 'Upvote'} (${n})
                    </button>
                    ${st === 'pending' ? `<button class="sm sky" onclick="updateStatus(${arg(x.id)}, 'progress')">Start clean-up</button>` : ''}
                    <button class="sm mint" onclick="updateStatus(${arg(x.id)}, 'done')">Mark cleaned</button>
                </div>
            `;
        } else {
            act = `
                <div class="row-btns">
                    <button class="sm ${voted ? 'ghost' : ''}" onclick="vote(${arg(x.id)})" ${voted ? 'disabled' : ''}>
                        👍 ${voted ? 'Voted' : 'Me too'} (${n})
                    </button>
                    ${x.latitude != null && x.longitude != null ? `
                        <button class="sm ghost" onclick="focusSpot(${Number(x.latitude)}, ${Number(x.longitude)}, ${arg(x.title || x.location || 'Complaint')})">View pin</button>
                    ` : ''}
                    ${x.user_id === me.id ? `<button class="sm pink" onclick="del(${arg(x.id)})">Delete</button>` : ''}
                </div>
            `;
        }

        return `
        <div class="box card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <span class="tag ${esc(st)}">${LABEL[st]}</span>
                <span class="muted">${esc(dateStr)}</span>
            </div>
            <h3>#${esc(x.id)} ${esc(x.title || 'Complaint')}</h3>
            <div class="muted"><b>${esc(x.location || 'Karachi')}</b>${x.user_id === me.id ? ' • Your report' : ''}</div>
            <p>${esc(x.description || '')}</p>

            ${x.image_url ? `<img src="${esc(x.image_url)}" alt="${esc(x.title || 'Complaint image')}" loading="lazy">` : ''}

            <div style="margin-top:auto">${act}</div>
        </div>
        `;
    }).join('') || '<p class="muted">No complaints match your filter yet.</p>';
}

// ---------- MAP & GEOLOCATION ----------

function drawMap() {
    if (map) {
        map.remove();
        map = null;
    }
    pickMarker = null;

    if (typeof L === 'undefined') {
        $('map').innerHTML = '<p class="muted">Map could not be loaded.</p>';
        return;
    }

    map = L.map('map').setView(pos ? [pos.latitude, pos.longitude] : [24.8607, 67.0011], pos ? 13 : 11);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap'
    }).addTo(map);

    reportLayer = L.layerGroup();
    waterLayer = L.layerGroup();
    shadeLayer = L.layerGroup();

    list.filter(x =>
        x.latitude !== null &&
        x.longitude !== null &&
        Number.isFinite(Number(x.latitude)) &&
        Number.isFinite(Number(x.longitude))
    ).forEach(x =>
        L.circleMarker([Number(x.latitude), Number(x.longitude)], {
            color: x.status === 'done' ? '#3d7a5a' : '#d97757',
            fillColor: x.status === 'done' ? '#3d7a5a' : '#d97757',
            fillOpacity: .75,
            radius: 9
        })
        .bindPopup(`<b>#${esc(x.id)} ${esc(x.title || 'Complaint')}</b><br>${esc(x.location || 'Karachi')} • ${LABEL[normalizeStatus(x.status)]}`)
        .addTo(reportLayer)
    );

    COOL_SPOTS.forEach(s => {
        const popup = `<b>${COOL_LABEL[s.kind]}</b><br>${esc(s.name)}<br>${esc(s.area)}<br><small>${esc(s.note)}</small>`;
        if (s.kind === 'water' || s.kind === 'both') {
            L.circleMarker([s.lat, s.lng], {
                color: '#4a7c9b',
                fillColor: '#4a7c9b',
                fillOpacity: .8,
                radius: 8
            }).bindPopup(popup).addTo(waterLayer);
        }
        if (s.kind === 'shade' || s.kind === 'both') {
            L.circleMarker([s.lat, s.lng], {
                color: '#3d7a5a',
                fillColor: '#3d7a5a',
                fillOpacity: .65,
                radius: 10
            }).bindPopup(popup).addTo(shadeLayer);
        }
    });

    if (mapLayers.reports) reportLayer.addTo(map);
    if (mapLayers.water) waterLayer.addTo(map);
    if (mapLayers.shade) shadeLayer.addTo(map);

    if (pos) {
        pickMarker = L.circleMarker([pos.latitude, pos.longitude], {
            color: '#b8842f',
            fillColor: '#b8842f',
            fillOpacity: .9,
            radius: 10
        }).addTo(map).bindPopup('Selected report location');
    }

    map.on('click', e => {
        pos = { latitude: e.latlng.lat, longitude: e.latlng.lng };
        if (pickMarker) map.removeLayer(pickMarker);
        pickMarker = L.circleMarker([pos.latitude, pos.longitude], {
            color: '#b8842f',
            fillColor: '#b8842f',
            fillOpacity: .9,
            radius: 10
        }).addTo(map).bindPopup('Selected report location').openPopup();
        if ($('locBtn')) $('locBtn').textContent = '📍 Location added';
        if ($('heatBox')) $('heatBox').innerHTML = heatMarkup();
        toast('Location pinned on map');
    });
}

function toggleLayer(name) {
    mapLayers[name] = !mapLayers[name];
    const layer = name === 'reports' ? reportLayer : name === 'water' ? waterLayer : shadeLayer;
    const btn = $(name === 'reports' ? 'tgReports' : name === 'water' ? 'tgWater' : 'tgShade');
    if (btn) btn.classList.toggle('on', mapLayers[name]);
    if (map && layer) {
        mapLayers[name] ? layer.addTo(map) : map.removeLayer(layer);
    }
}

function focusSpot(lat, lng, name) {
    if (!map) return;
    $('map').scrollIntoView({ behavior: 'smooth', block: 'center' });
    map.setView([lat, lng], 15);
    L.popup().setLatLng([lat, lng]).setContent(`<b>${esc(name)}</b>`).openOn(map);
}

function locate() {
    if (!navigator.geolocation) {
        return toast('Geolocation is not supported by your browser');
    }

    navigator.geolocation.getCurrentPosition(
        p => {
            pos = { latitude: p.coords.latitude, longitude: p.coords.longitude };
            if (map) {
                map.setView([pos.latitude, pos.longitude], 14);
                if (pickMarker) map.removeLayer(pickMarker);
                pickMarker = L.circleMarker([pos.latitude, pos.longitude], {
                    color: '#b8842f',
                    fillColor: '#b8842f',
                    fillOpacity: .9,
                    radius: 10
                }).addTo(map).bindPopup('Your location').openPopup();
            }
            if ($('locBtn')) $('locBtn').textContent = '📍 Location added';
            loadWeather();
            toast('Location added & cooling points sorted');
        },
        () => toast('Please allow location access (or tap on the map)')
    );
}

// ---------- PHOTO PREVIEW, COMPRESSION & GEMINI ----------

function compressImage(file, maxW = 900, quality = 0.72) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read photo'));
        reader.onload = e => {
            const img = new Image();
            img.onerror = () => resolve(e.target.result);
            img.onload = () => {
                const scale = Math.min(1, maxW / img.width);
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

function previewPhoto(input) {
    const file = input.files && input.files[0];
    const img = $('phPreview');
    lastAiText = '';
    if ($('aiResult')) $('aiResult').innerHTML = '';
    if (!img) return;
    if (!file) {
        img.style.display = 'none';
        img.src = '';
        return;
    }
    const reader = new FileReader();
    reader.onload = e => {
        img.src = e.target.result;
        img.style.display = 'block';
    };
    reader.readAsDataURL(file);
}

function getGeminiKey() {
    return localStorage.getItem(STORE.gemini) || '';
}

function saveGeminiKey() {
    const input = $('gemKey');
    const key = input ? input.value.trim() : '';
    if (!key) return toast('Please paste your Gemini API key');
    localStorage.setItem(STORE.gemini, key);
    toast('Gemini key saved in your browser');
    scanRecyclables();
}

function clearGeminiKey() {
    localStorage.removeItem(STORE.gemini);
    toast('Gemini key removed');
    if ($('aiResult')) $('aiResult').innerHTML = '';
}

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(new Error('Could not read photo'));
        reader.readAsDataURL(file);
    });
}

function addAiToDetails() {
    if (!lastAiText || !$('description')) return;
    const cur = $('description').value.trim();
    $('description').value = cur ? `${cur}\n\n${lastAiText}` : lastAiText;
    toast('Recycling scan added to description');
}

async function scanRecyclables() {
    const box = $('aiResult');
    const file = $('ph')?.files[0];

    if (!file) {
        return toast('Please choose a photo first');
    }

    const key = getGeminiKey();
    if (!key) {
        box.innerHTML = `
            <div class="ai-box">
                <b>♻️ Gemini Recycling Scanner</b>
                <p class="muted">Enter your Gemini API key to spot recyclables in this photo. It stays saved only in your browser.</p>
                <div class="ai-key-box">
                    <input id="gemKey" type="password" placeholder="AIza...">
                    <button class="sm sky" onclick="saveGeminiKey()">Save &amp; Scan</button>
                </div>
            </div>
        `;
        return;
    }

    const btn = $('scanBtn');
    if (btn) btn.disabled = true;
    box.innerHTML = '<div class="ai-box">🔍 Scanning photo with Gemini...</div>';

    try {
        const b64 = await fileToBase64(file);
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                    parts: [
                        {
                            text: 'Look at this garbage/waste photo from Karachi. Return ONLY valid JSON with keys: "recyclable" (array of short strings of items that can be recycled), "non_recyclable" (array of short strings), "tip" (one short practical sorting/recycling tip). If no waste is visible, return empty arrays and a brief tip.'
                        },
                        {
                            inline_data: {
                                mime_type: file.type || 'image/jpeg',
                                data: b64
                            }
                        }
                    ]
                }],
                generationConfig: {
                    responseMimeType: 'application/json'
                }
            })
        });

        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.error?.message || 'Gemini request failed');
        }

        const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        const parsed = JSON.parse(raw);
        const rec = Array.isArray(parsed.recyclable) ? parsed.recyclable : [];
        const non = Array.isArray(parsed.non_recyclable) ? parsed.non_recyclable : [];
        const tip = parsed.tip || 'Keep dry recyclables separate from wet waste.';

        lastAiText = `Recyclables spotted (Gemini): ${rec.length ? rec.join(', ') : 'None clearly visible'}.`;

        box.innerHTML = `
            <div class="ai-box">
                <b>♻️ Gemini Recycling Scan</b>
                <p><b>Can be recycled:</b></p>
                <ul>${rec.length ? rec.map(i => `<li>${esc(i)}</li>`).join('') : '<li>None clearly spotted</li>'}</ul>
                ${non.length ? `<p><b>Non-recyclable / general waste:</b></p><ul>${non.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}
                <p class="muted"><b>Tip:</b> ${esc(tip)}</p>
                <div class="row-btns">
                    <button class="sm mint" onclick="addAiToDetails()">Add to description</button>
                    <button class="sm ghost" onclick="clearGeminiKey()">Remove key</button>
                </div>
            </div>
        `;
    } catch (e) {
        box.innerHTML = `
            <div class="ai-box">
                <b>⚠️ Gemini Scan Error</b>
                <p class="muted">${esc(e.message)}</p>
                <button class="sm ghost" onclick="clearGeminiKey()">Change / remove key</button>
            </div>
        `;
    } finally {
        if (btn) btn.disabled = false;
    }
}

// ---------- LOCALSTORAGE MUTATIONS ----------

async function report() {
    const title = $('title').value.trim();
    const location = $('location').value.trim();
    const description = $('description').value.trim();
    const file = $('ph').files[0];

    if (!title || !location || !description) {
        return toast('Please fill in title, location, and description');
    }

    $('send').disabled = true;

    try {
        const image_url = file ? await compressImage(file) : '';
        const complaints = readJSON(STORE.complaints, []);
        const nextId = complaints.reduce((m, c) => Math.max(m, Number(c.id) || 0), 0) + 1;

        complaints.unshift({
            id: nextId,
            user_id: me.id,
            title,
            description,
            location,
            latitude: pos ? pos.latitude : null,
            longitude: pos ? pos.longitude : null,
            image_url,
            status: 'pending',
            created_at: new Date().toISOString()
        });

        if (!writeJSON(STORE.complaints, complaints)) {
            $('send').disabled = false;
            return;
        }

        pos = null;
        lastAiText = '';
        toast('Complaint submitted!');
        load();
    } catch (e) {
        if ($('send')) $('send').disabled = false;
        toast(e.message || 'Failed to submit complaint');
    }
}

function vote(complaintId) {
    const allVotes = readJSON(STORE.votes, []);
    const exists = allVotes.some(v => v.user_id === me.id && String(v.complaint_id) === String(complaintId));
    if (exists) {
        return toast('You already voted on this complaint');
    }

    allVotes.push({
        id: uid('v'),
        user_id: me.id,
        complaint_id: complaintId,
        created_at: new Date().toISOString()
    });

    if (!writeJSON(STORE.votes, allVotes)) return;
    votes = allVotes;
    cards();
    toast('Vote added!');
}

function updateStatus(id, status) {
    const complaints = readJSON(STORE.complaints, []);
    const item = complaints.find(c => String(c.id) === String(id));
    if (!item) return;

    const wasDone = item.status === 'done';
    item.status = status;
    if (!writeJSON(STORE.complaints, complaints)) return;

    // Award +10 points to the reporter when marked cleaned for the first time
    if (status === 'done' && !wasDone) {
        const users = readJSON(STORE.users, []);
        const owner = users.find(u => u.id === item.user_id);
        if (owner) {
            owner.points = (owner.points ?? 0) + 10;
            writeJSON(STORE.users, users);
        }
    }

    toast(`Status updated to ${LABEL[status] || status}`);
    load();
}

function del(id) {
    if (!confirm('Delete this complaint?')) return;
    const complaints = readJSON(STORE.complaints, []).filter(c => String(c.id) !== String(id));
    const allVotes = readJSON(STORE.votes, []).filter(v => String(v.complaint_id) !== String(id));
    writeJSON(STORE.complaints, complaints);
    writeJSON(STORE.votes, allVotes);
    toast('Complaint deleted');
    load();
}

function setRole(id, role) {
    if (me.role !== 'admin') return toast('Only admins can change roles');
    const users = readJSON(STORE.users, []);
    const target = users.find(u => u.id === id);
    if (!target) return;
    target.role = role;
    writeJSON(STORE.users, users);
    toast('Role updated');
    load();
}

load();
