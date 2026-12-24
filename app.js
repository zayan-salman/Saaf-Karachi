
const URL_ = 'https://airpfzflriputllmxgok.supabase.co';
const KEY = 'sb_publishable_uW9GHpkgPLvWOtL69DW3QA_3k7UeTNC';

const $ = id => document.getElementById(id);

const truck = '<svg viewBox="0 0 130 70" width="130"><use href="#truck"/><use class="wheel" href="#wheel" x="14" y="48" width="20" height="20"/><use class="wheel" href="#wheel" x="94" y="48" width="20" height="20"/></svg>';

$('mover').innerHTML = $('cruise').innerHTML = truck;

// Loading animation
const start = performance.now();
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function loading(now) {
    if (reduceMotion) {
        $('loader').classList.add('gone');
        return;
    }

    const p = Math.max(0, Math.min((now - start) / 3500, 1));
    const lane = $('lane').clientWidth;
    const x = p * (lane + 130) - 130;

    $('mover').style.left = x + 'px';

    $('lane').querySelectorAll('span').forEach(s =>
        s.classList.toggle('picked', x + 115 > s.offsetLeft)
    );

    $('meter').style.width = p * 100 + '%';
    $('pct').textContent = Math.round(p * 100) + '%';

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

let me, list = [], votes = [], people = [], map, pos;

const guide = `
<div class="box">
    <h2>How it works</h2>
    <ol>
        <li>Create an account or log in.</li>
        <li>Choose your area, describe the problem, add a photo and location.</li>
        <li>The admin assigns a sanitation worker.</li>
        <li>The worker cleans it and uploads an after photo. You earn 10 points.</li>
    </ol>
    <p>For an official government complaint, call 1128.</p>
</div>
`;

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
    pos = null;
    $('who').innerHTML = '';
    $('litter').innerHTML = '';
    $('city').style.filter = '';

    $('app').innerHTML = `
    <div class="box">
        <h2>Log in or sign up</h2>
        <input id="nm" placeholder="Name (for sign up only)">
        <input id="em" type="email" placeholder="Email">
        <input id="pw" type="password" placeholder="Password (6+ characters)" onkeydown="if(event.key==='Enter')sign(0)">

        <button onclick="sign(0)">Log in</button>
        <button class="pink" onclick="sign(1)">Create account</button>
    </div>
    ` + guide;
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
        <button onclick="logout()">Log out (${esc(me.name)})</button>
    `;

    const done = list.filter(x => x.status === 'done').length;

    const dirt = list.length
        ? Math.ceil((1 - done / list.length) * 8)
        : 0;

    $('litter').innerHTML = Array.from(
        { length: dirt },
        (_, i) => `
            <span class="trash" style="position:absolute;top:245px;left:${i * 11 + 5}vw">
                ${['🗑️', '🥤', '🛍️', '🍌'][i % 4]}
            </span>
        `
    ).join('');

    $('city').style.filter = `saturate(${1 - dirt * .05})`;

    let h = `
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
        <div class="box">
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

            <input id="ph" type="file" accept="image/*">

            <button id="locBtn" onclick="locate()">📍 Use my location</button>
            <button class="pink" id="send" onclick="report()">Send report</button>
        </div>
        `;
    }

    h += `
    <div class="box">
        <h2>Karachi map</h2>
        <div id="map"></div>
    </div>

    <div class="box">
        <h2>${me.role === 'worker' ? 'My tasks' : 'Reports'}</h2>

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
}

function cards() {
    const q = $('q').value.trim().toLowerCase();
    const s = $('fs').value;

    const rows = list.filter(x =>
        (me.role !== 'worker' || x.worker_id === me.id) &&
        (!s || x.status === s) &&
        `#${x.id} ${x.area} ${x.type} ${x.details || ''}`.toLowerCase().includes(q)
    );

    const workers = people.filter(p => p.role === 'worker');

    $('cards').innerHTML = rows.map(x => {
        const n = votes.filter(v => v.complaint_id === x.id).length;

        let act = '';

        if (me.role === 'citizen' && x.status !== 'done') {
            act = `
                <button onclick="vote(${arg(x.id)})">
                    👍 Me too (${n})
                </button>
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

    if (typeof L === 'undefined') {
        $('map').innerHTML = '<p>Map could not be loaded.</p>';
        return;
    }

    map = L.map('map').setView([24.8607, 67.0011], 11);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap'
    }).addTo(map);

    list.filter(x =>
        Number.isFinite(Number(x.lat)) &&
        Number.isFinite(Number(x.lng)) &&
        x.lat !== null &&
        x.lng !== null &&
        (me.role !== 'worker' || x.worker_id === me.id)
    ).forEach(x =>
        L.circleMarker([Number(x.lat), Number(x.lng)], {
            color: x.status === 'done' ? '#3ddc97' : '#ff5d8f',
            radius: 9
        })
        .addTo(map)
        .bindPopup(`#${esc(x.id)} ${esc(x.type)}, ${esc(x.area)}`)
    );
}

function locate() {
    if (!navigator.geolocation) {
        return toast('Geolocation is not supported by your browser');
    }

    navigator.geolocation.getCurrentPosition(
        p => {
            pos = p.coords;
            if (map) map.setView([pos.latitude, pos.longitude], 15);
            if ($('locBtn')) $('locBtn').textContent = '📍 Location added';
            toast('Location added');
        },
        () => toast('Please allow location access')
    );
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
