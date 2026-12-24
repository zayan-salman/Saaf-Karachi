
const URL_ = 'https://airpfzflriputllmxgok.supabase.co';
const KEY = 'sb_publishable_uW9GHpkgPLvWOtL69DW3QA_3k7UeTNC';

const $ = id => document.getElementById(id);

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
    try { localStorage.setItem('saaf_theme', next); } catch {}
    syncThemeBtn();
}

syncThemeBtn();

// Minimal fast loader animation
const start = performance.now();
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function loading(now) {
    if (reduceMotion) {
        $('loader').classList.add('gone');
        return;
    }

    const p = Math.max(0, Math.min((now - start) / 650, 1));
    if ($('meter')) $('meter').style.width = p * 100 + '%';
    if ($('pct')) $('pct').textContent = Math.round(p * 100) + '%';

    p < 1
        ? requestAnimationFrame(loading)
        : $('loader').classList.add('gone');
}

requestAnimationFrame(loading);

const db = supabase.createClient(URL_, KEY);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const arg = v => JSON.stringify(v).replace(/"/g, '&quot;');

let toastTimer;
const toast = m => {
    $('toast').textContent = m;
    $('toast').style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').style.display = 'none', 3500);
};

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

// Nearby public water sabeels and shaded parks/cooling points across Karachi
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

let me, list = [], votes = [], people = [], map, pos, pickMarker;
let reportLayer, waterLayer, shadeLayer;
let mapLayers = { reports: true, water: true, shade: true };
let weather = null;
let lastAiText = '';

const guide = `
<div class="box">
    <h2>How it works</h2>
    <ol>
        <li>Create an account or log in.</li>
        <li>Spot a garbage pile? Pick your area, upload a photo, share location (or tap the map), and optionally scan recyclables with <b>Gemini AI</b>.</li>
        <li>Volunteers / sanitation workers claim open clean-ups, start work, and upload an after photo to mark them done.</li>
        <li>Check the live <b>Heat Warning</b> banner to find the nearest public <b>water &amp; shade points</b>.</li>
    </ol>
    <p>For an official government complaint, call <b>1128</b>.</p>
</div>
`;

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
                    <span class="tag ${info.tagCls}">
                        🌡️ ${info.label}
                    </span>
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
                    <span class="tag ${info.tagCls}">
                        🌡️ ${info.label}
                    </span>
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

async function load() {
    try {
        const { data: { user }, error: userErr } = await db.auth.getUser();

        if (userErr) {
            toast(userErr.message);
            return auth();
        }

        if (!user) return auth();

        const [p, c, v, all] = await Promise.all([
            db.from('profiles').select('*').eq('id', user.id).single(),
            db.from('complaints').select('*').order('created_at', { ascending: false }),
            db.from('votes').select('*'),
            db.from('profiles').select('*').order('points', { ascending: false })
        ]);

        const err = p.error || c.error || v.error || all.error;

        if (err) {
            toast(err.message);
            $('app').innerHTML = `<div class="box"><h2>Could not load data</h2><p>${esc(err.message)}</p><button onclick="load()">Retry</button></div>`;
            return;
        }

        me = p.data;
        list = c.data || [];
        votes = v.data || [];
        people = all.data || [];

        render();
    } catch (e) {
        toast(e.message || 'Failed to load');
        $('app').innerHTML = `<div class="box"><h2>Could not load data</h2><p>${esc(e.message || 'Network error')}</p><button onclick="load()">Retry</button></div>`;
    }
}

function auth() {
    if (map) {
        map.remove();
        map = null;
    }
    pickMarker = null;
    pos = null;
    $('who').innerHTML = '';

    $('app').innerHTML = `
    <div id="heatAnchor"></div>
    <div id="heatBox">${heatMarkup()}</div>
    <div id="reportAnchor" class="box">
        <h2>Log in or sign up</h2>
        <input id="nm" placeholder="Name (for sign up only)">
        <input id="em" type="email" placeholder="Email">
        <input id="pw" type="password" placeholder="Password (6+ characters)" onkeydown="if(event.key==='Enter')sign(0)">

        <div class="row-btns">
            <button onclick="sign(0)">Log in</button>
            <button class="pink" onclick="sign(1)">Create account</button>
        </div>
    </div>
    ` + guide;

    if (!weather) loadWeather();
}

async function sign(up) {
    const email = $('em').value.trim();
    const password = $('pw').value;

    if (!email || !password) {
        return toast('Please enter email and password');
    }

    if (up && password.length < 6) {
        return toast('Password must be at least 6 characters');
    }

    const { data, error } = up
        ? await db.auth.signUp({
            email,
            password,
            options: {
                data: {
                    name: $('nm').value.trim() || 'Citizen'
                }
            }
        })
        : await db.auth.signInWithPassword({
            email,
            password
        });

    if (error) return toast(error.message);

    if (up && !data.session) {
        return toast('Account created! Please check your email to confirm.');
    }

    load();
}

async function logout() {
    await db.auth.signOut();
    me = null;
    list = [];
    votes = [];
    people = [];
    auth();
}

function render() {
    $('who').innerHTML = `
        <button class="sm ghost" onclick="logout()">Log out (${esc(me.name)})</button>
    `;

    const done = list.filter(x => x.status === 'done').length;

    let h = `
    <div id="heatAnchor"></div>
    <div id="heatBox">${heatMarkup()}</div>

    <div class="stats">
        ${[
            ['Total reports', list.length],
            ['Open', list.length - done],
            ['Cleaned', done],
            ['Your points', me.points ?? 0]
        ].map(([t, n]) => `
            <div class="box">
                <big>${n}</big>
                ${t}
            </div>
        `).join('')}
    </div>
    `;

    if (me.role === 'citizen') {
        h += `
        <div id="reportAnchor" class="box">
            <h2>Report a problem</h2>

            <select id="type">
                <option>Garbage pile</option>
                <option>Blocked drain</option>
                <option>Sewage overflow</option>
                <option>Dead animal</option>
            </select>

            <select id="area">
                ${AREAS.map(a => `<option>${a}</option>`).join('')}
            </select>

            <textarea id="det" placeholder="Describe the problem and a nearby landmark"></textarea>

            <input id="ph" type="file" accept="image/*" onchange="previewPhoto(this)">
            <img id="phPreview" class="preview-img" alt="Selected photo preview">

            <div class="row-btns">
                <button id="locBtn" onclick="locate()">${pos ? '📍 Location added' : '📍 Use my location'}</button>
                <button class="sky" id="scanBtn" onclick="scanRecyclables()">♻️ Scan recyclables (Gemini)</button>
                <button class="pink" id="send" onclick="report()">Send report</button>
            </div>
            <p class="muted" style="margin:6px 0 0">Tip: You can also tap anywhere on the Karachi map below to pin the exact spot.</p>

            <div id="aiResult"></div>
        </div>
        `;
    }

    h += `
    <div id="mapAnchor" class="box">
        <h2>Karachi map — Clean &amp; Cool</h2>
        <div class="map-toggles">
            <button class="sm pink ${mapLayers.reports ? 'on' : ''}" id="tgReports" onclick="toggleLayer('reports')">🗑️ Garbage reports</button>
            <button class="sm sky ${mapLayers.water ? 'on' : ''}" id="tgWater" onclick="toggleLayer('water')">💧 Water points</button>
            <button class="sm mint ${mapLayers.shade ? 'on' : ''}" id="tgShade" onclick="toggleLayer('shade')">🌳 Shade points</button>
        </div>
        <div id="map"></div>
    </div>

    <div class="box">
        <h2>${me.role === 'worker' ? 'Clean-up tasks (claim &amp; complete)' : 'Reports'}</h2>

        <input id="q" placeholder="Search by area, type or ID" oninput="cards()">

        <select id="fs" onchange="cards()">
            <option value="">All statuses</option>
            ${Object.entries(LABEL).map(([k, v]) =>
                `<option value="${k}">${v}</option>`
            ).join('')}
        </select>

        <div class="grid" id="cards"></div>
    </div>
    `;

    const areas = {};

    list.filter(x => x.status !== 'done').forEach(x => {
        areas[x.area] = (areas[x.area] || 0) + 1;
    });

    const max = Math.max(1, ...Object.values(areas));

    h += `
    <div class="grid">
        <div class="box">
            <h3>Areas needing attention</h3>

            ${Object.entries(areas)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .map(([a, n]) => `
                    ${esc(a)} (${n})
                    <div class="bar" style="width:${n / max * 100}%"></div>
                `).join('') || 'No open reports'}
        </div>

        <div class="box">
            <h3>Top citizens</h3>
            <ol>
                ${people.filter(p => p.role === 'citizen')
                    .slice(0, 5)
                    .map(p => `
                        <li>${esc(p.name)}: ${p.points ?? 0} points</li>
                    `).join('')}
            </ol>
        </div>
    </div>
    `;

    if (me.role === 'admin') {
        h += `
        <div class="box">
            <h2>Sanitation team</h2>

            ${people.filter(p => p.role !== 'admin').map(p => `
                <p>
                    ${esc(p.name)} (${p.role})

                    <button onclick="setRole(${arg(p.id)},'${p.role === 'worker' ? 'citizen' : 'worker'}')">
                        ${p.role === 'worker' ? 'Remove worker' : 'Make worker'}
                    </button>
                </p>
            `).join('')}
        </div>
        `;
    }

    $('app').innerHTML = h + guide;

    cards();
    drawMap();
    if (!weather) loadWeather();
}

function cards() {
    const q = $('q').value.trim().toLowerCase();
    const s = $('fs').value;

    const rows = list.filter(x =>
        (me.role !== 'worker' || x.worker_id === me.id || !x.worker_id) &&
        (!s || x.status === s) &&
        `#${x.id} ${x.area} ${x.type} ${x.details || ''}`.toLowerCase().includes(q)
    );

    const workers = people.filter(p => p.role === 'worker');

    $('cards').innerHTML = rows.map(x => {
        const n = votes.filter(v => v.complaint_id === x.id).length;

        let act = '';

        if (me.role === 'citizen' && x.status !== 'done') {
            act = `
                <div class="row-btns">
                    <button onclick="vote(${arg(x.id)})">
                        👍 Me too (${n})
                    </button>
                </div>
            `;
        }

        if (me.role === 'admin') {
            act = `
                ${x.status !== 'done' ? `
                    <select onchange="assign(${arg(x.id)},this.value)">
                        <option value="">Assign a worker</option>
                        ${workers.map(w => `
                            <option value="${esc(w.id)}" ${w.id === x.worker_id ? 'selected' : ''}>
                                ${esc(w.name)}
                            </option>
                        `).join('')}
                    </select>
                ` : ''}

                <p>👍 ${n}</p>

                <button class="pink" onclick="del(${arg(x.id)})">
                    Delete
                </button>
            `;
        }

        if (me.role === 'worker' && x.status !== 'done') {
            if (!x.worker_id) {
                act = `
                    <button class="mint" onclick="claim(${arg(x.id)},this)">
                        ✋ Claim clean-up
                    </button>
                `;
            } else {
                act = `
                    <button onclick="work(${arg(x.id)},'progress',this)">
                        Start work
                    </button>

                    <p>After photo:</p>

                    <input type="file" accept="image/*" id="a${esc(x.id)}">

                    <button class="pink" onclick="work(${arg(x.id)},'done',this)">
                        Mark cleaned
                    </button>
                `;
            }
        }

        return `
        <div class="box card">
            <h3>#${esc(x.id)} ${esc(x.type)}</h3>

            <span class="tag ${esc(x.status)}">
                ${LABEL[x.status] || esc(x.status)}
            </span>

            <p>
                <b>${esc(x.area)}</b><br>
                ${esc(x.details)}
            </p>

            ${x.photo_url ? `
                <p>Before</p>
                <img src="${esc(x.photo_url)}" alt="Before">
            ` : ''}

            ${x.after_url ? `
                <p>After</p>
                <img src="${esc(x.after_url)}" alt="After">
            ` : ''}

            <p>${act}</p>
        </div>
        `;
    }).join('') || '<p>No reports here yet.</p>';
}

function drawMap() {
    if (map) {
        map.remove();
        map = null;
    }
    pickMarker = null;

    if (typeof L === 'undefined') {
        $('map').innerHTML = '<p>Map could not be loaded.</p>';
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
        Number.isFinite(Number(x.lat)) &&
        Number.isFinite(Number(x.lng)) &&
        x.lat !== null &&
        x.lng !== null &&
        (me.role !== 'worker' || x.worker_id === me.id || !x.worker_id)
    ).forEach(x =>
        L.circleMarker([Number(x.lat), Number(x.lng)], {
            color: x.status === 'done' ? '#3ddc97' : '#ff5d8f',
            fillOpacity: .75,
            radius: 9
        })
        .bindPopup(`<b>#${esc(x.id)} ${esc(x.type)}</b><br>${esc(x.area)} • ${LABEL[x.status] || esc(x.status)}`)
        .addTo(reportLayer)
    );

    COOL_SPOTS.forEach(s => {
        const popup = `<b>${COOL_LABEL[s.kind]}</b><br>${esc(s.name)}<br>${esc(s.area)}<br><small>${esc(s.note)}</small>`;
        if (s.kind === 'water' || s.kind === 'both') {
            L.circleMarker([s.lat, s.lng], {
                color: '#5bc0eb',
                fillColor: '#5bc0eb',
                fillOpacity: .8,
                radius: 8
            }).bindPopup(popup).addTo(waterLayer);
        }
        if (s.kind === 'shade' || s.kind === 'both') {
            L.circleMarker([s.lat, s.lng], {
                color: '#3ddc97',
                fillColor: '#3ddc97',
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
            color: '#ffc43d',
            fillColor: '#ffc43d',
            fillOpacity: .9,
            radius: 10
        }).addTo(map).bindPopup('Selected report location');
    }

    if (me.role === 'citizen') {
        map.on('click', e => {
            pos = { latitude: e.latlng.lat, longitude: e.latlng.lng };
            if (pickMarker) map.removeLayer(pickMarker);
            pickMarker = L.circleMarker([pos.latitude, pos.longitude], {
                color: '#ffc43d',
                fillColor: '#ffc43d',
                fillOpacity: .9,
                radius: 10
            }).addTo(map).bindPopup('Selected report location').openPopup();
            if ($('locBtn')) $('locBtn').textContent = '📍 Location added';
            if ($('heatBox')) $('heatBox').innerHTML = heatMarkup();
            toast('Location pinned on map');
        });
    }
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
            pos = p.coords;
            if (map) {
                map.setView([pos.latitude, pos.longitude], 14);
                if (pickMarker) map.removeLayer(pickMarker);
                pickMarker = L.circleMarker([pos.latitude, pos.longitude], {
                    color: '#ffc43d',
                    fillColor: '#ffc43d',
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
    return localStorage.getItem('saaf_gemini_key') || '';
}

function saveGeminiKey() {
    const input = $('gemKey');
    const key = input ? input.value.trim() : '';
    if (!key) return toast('Please paste your Gemini API key');
    localStorage.setItem('saaf_gemini_key', key);
    toast('Gemini key saved in your browser');
    scanRecyclables();
}

function clearGeminiKey() {
    localStorage.removeItem('saaf_gemini_key');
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
    if (!lastAiText || !$('det')) return;
    const cur = $('det').value.trim();
    $('det').value = cur ? `${cur}\n\n${lastAiText}` : lastAiText;
    toast('Recycling scan added to details');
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
                <p class="muted">Enter your Gemini API key to spot recyclables in this photo. It stays saved only in your browser (localStorage).</p>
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
                    <button class="sm mint" onclick="addAiToDetails()">Add to report details</button>
                    <button class="sm" onclick="clearGeminiKey()">Remove key</button>
                </div>
            </div>
        `;
    } catch (e) {
        box.innerHTML = `
            <div class="ai-box">
                <b>⚠️ Gemini Scan Error</b>
                <p class="muted">${esc(e.message)}</p>
                <button class="sm" onclick="clearGeminiKey()">Change / remove key</button>
            </div>
        `;
    } finally {
        if (btn) btn.disabled = false;
    }
}

function previewPhoto(input) {
    const file = input.files && input.files[0];
    const img = $('phPreview');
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
    return localStorage.getItem('saaf_gemini_key') || '';
}

function saveGeminiKey() {
    const input = $('gemKey');
    const key = input ? input.value.trim() : '';
    if (!key) return toast('Please paste your Gemini API key');
    localStorage.setItem('saaf_gemini_key', key);
    toast('Gemini key saved in your browser');
    scanRecyclables();
}

function clearGeminiKey() {
    localStorage.removeItem('saaf_gemini_key');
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
    if (!lastAiText || !$('det')) return;
    const cur = $('det').value.trim();
    $('det').value = cur ? `${cur}\n\n${lastAiText}` : lastAiText;
    toast('Recycling scan added to details');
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
                <p class="muted">Enter your Gemini API key to spot recyclables in this photo. It stays saved only in your browser (localStorage).</p>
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
                    <button class="sm mint" onclick="addAiToDetails()">Add to report details</button>
                    <button class="sm" onclick="clearGeminiKey()">Remove key</button>
                </div>
            </div>
        `;
    } catch (e) {
        box.innerHTML = `
            <div class="ai-box">
                <b>⚠️ Gemini Scan Error</b>
                <p class="muted">${esc(e.message)}</p>
                <button class="sm" onclick="clearGeminiKey()">Change / remove key</button>
            </div>
        `;
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function upload(file) {
    const parts = file.name.split('.');
    const rawExt = parts.length > 1 ? parts.pop() : (file.type.split('/')[1] || 'jpg');
    const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const path = `${me.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error } = await db.storage.from('photos').upload(path, file);

    if (error) {
        toast(error.message);
        return null;
    }

    return db.storage.from('photos').getPublicUrl(path).data.publicUrl;
}

const after = ({ error }, msg) => {
    if (error) {
        toast(error.message);
    } else {
        toast(msg);
        load();
    }
};

async function report() {
    const details = $('det').value.trim();
    const file = $('ph').files[0];

    if (!details || !file) {
        return toast('Please add details and a photo');
    }

    $('send').disabled = true;

    try {
        const photo_url = await upload(file);

        if (!photo_url) {
            $('send').disabled = false;
            return;
        }

        const res = await db.from('complaints').insert({
            type: $('type').value,
            area: $('area').value,
            details,
            photo_url,
            lat: pos ? pos.latitude : null,
            lng: pos ? pos.longitude : null
        });

        if (res.error) {
            $('send').disabled = false;
        } else {
            pos = null;
        }

        after(res, 'Report sent');
    } catch (e) {
        if ($('send')) $('send').disabled = false;
        toast(e.message || 'Failed to send report');
    }
}

async function vote(id) {
    const r = await db.from('votes').insert({
        complaint_id: id
    });

    r.error?.code === '23505'
        ? toast('You already voted')
        : after(r, 'Vote added');
}

async function assign(id, w) {
    if (w) {
        after(
            await db.from('complaints')
                .update({ worker_id: w, status: 'assigned' })
                .eq('id', id),
            'Worker assigned'
        );
    }
}

async function claim(id, btn) {
    if (btn) btn.disabled = true;
    try {
        const res = await db.from('complaints')
            .update({ worker_id: me.id, status: 'assigned' })
            .eq('id', id);
        if (res.error && btn) btn.disabled = false;
        after(res, 'Clean-up claimed!');
    } catch (e) {
        if (btn) btn.disabled = false;
        toast(e.message || 'Could not claim clean-up');
    }
}

async function del(id) {
    after(
        await db.from('complaints').delete().eq('id', id),
        'Report deleted'
    );
}

async function setRole(id, role) {
    after(
        await db.from('profiles').update({ role }).eq('id', id),
        'Role updated'
    );
}

async function work(id, status, btn) {
    let url = null;

    if (btn) btn.disabled = true;

    try {
        if (status === 'done') {
            const f = $('a' + id)?.files[0];

            if (!f) {
                if (btn) btn.disabled = false;
                return toast('Please add an after photo');
            }

            if (!(url = await upload(f))) {
                if (btn) btn.disabled = false;
                return;
            }
        }

        const res = await db.rpc('worker_update', {
            cid: id,
            new_status: status,
            after: url
        });

        if (res.error && btn) btn.disabled = false;
        after(res, 'Status updated');
    } catch (e) {
        if (btn) btn.disabled = false;
        toast(e.message || 'Failed to update status');
    }
}

load();
