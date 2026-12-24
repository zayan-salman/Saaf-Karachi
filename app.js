
const URL_ = 'https://airpfzflriputllmxgok.supabase.co';
const KEY = 'sb_publishable_uW9GHpkgPLvWOtL69DW3QA_3k7UeTNC';

const $ = id => document.getElementById(id);

const truck = '<svg viewBox="0 0 130 70" width="130"><use href="#truck"/><use class="wheel" href="#wheel" x="14" y="48" width="20" height="20"/><use class="wheel" href="#wheel" x="94" y="48" width="20" height="20"/></svg>';

$('mover').innerHTML = $('cruise').innerHTML = truck;

// Loading animation
const start = performance.now();

function loading(now) {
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

const toast = m => {
    $('toast').textContent = m;
    $('toast').style.display = 'block';
    setTimeout(() => $('toast').style.display = 'none', 3500);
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
    const { data: { user } } = await db.auth.getUser();

    if (!user) return auth();

    const [p, c, v, all] = await Promise.all([
        db.from('profiles').select('*').eq('id', user.id).single(),
        db.from('complaints').select('*').order('created_at', { ascending: false }),
        db.from('votes').select('*'),
        db.from('profiles').select('*').order('points', { ascending: false })
    ]);

    const err = p.error || c.error || v.error || all.error;

    if (err) return toast(err.message);

    me = p.data;
    list = c.data;
    votes = v.data;
    people = all.data;

    render();
}

function auth() {
    $('who').innerHTML = '';

    $('app').innerHTML = `
    <div class="box">
        <h2>Log in or sign up</h2>
        <input id="nm" placeholder="Name (for sign up only)">
        <input id="em" type="email" placeholder="Email">
        <input id="pw" type="password" placeholder="Password (6+ characters)">

        <button onclick="sign(0)">Log in</button>
        <button class="pink" onclick="sign(1)">Create account</button>
    </div>
    ` + guide;
}

async function sign(up) {
    const email = $('em').value;
    const password = $('pw').value;

    const { error } = up
        ? await db.auth.signUp({
            email,
            password,
            options: {
                data: {
                    name: $('nm').value || 'Citizen'
                }
            }
        })
        : await db.auth.signInWithPassword({
            email,
            password
        });

    error ? toast(error.message) : load();
}

async function logout() {
    await db.auth.signOut();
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
            ['Your points', me.points]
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

            <button onclick="locate()">📍 Use my location</button>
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
                        <li>${esc(p.name)}: ${p.points} points</li>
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

                    <button onclick="setRole('${p.id}','${p.role === 'worker' ? 'citizen' : 'worker'}')">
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
    const q = $('q').value.toLowerCase();
    const s = $('fs').value;

    const rows = list.filter(x =>
        (me.role !== 'worker' || x.worker_id === me.id) &&
        (!s || x.status === s) &&
        `#${x.id} ${x.area} ${x.type}`.toLowerCase().includes(q)
    );

    const workers = people.filter(p => p.role === 'worker');

    $('cards').innerHTML = rows.map(x => {
        const n = votes.filter(v => v.complaint_id === x.id).length;

        let act = '';

        if (me.role === 'citizen' && x.status !== 'done') {
            act = `
                <button onclick="vote(${x.id})">
                    👍 Me too (${n})
                </button>
            `;
        }

        if (me.role === 'admin') {
            act = `
                ${x.status !== 'done' ? `
                    <select onchange="assign(${x.id},this.value)">
                        <option value="">Assign a worker</option>
                        ${workers.map(w => `
                            <option value="${w.id}" ${w.id === x.worker_id ? 'selected' : ''}>
                                ${esc(w.name)}
                            </option>
                        `).join('')}
                    </select>
                ` : ''}

                <p>👍 ${n}</p>

                <button class="pink" onclick="del(${x.id})">
                    Delete
                </button>
            `;
        }

        if (me.role === 'worker' && x.status !== 'done') {
            act = `
                <button onclick="work(${x.id},'progress')">
                    Start work
                </button>

                <p>After photo:</p>

                <input type="file" accept="image/*" id="a${x.id}">

                <button class="pink" onclick="work(${x.id},'done')">
                    Mark cleaned
                </button>
            `;
        }

        return `
        <div class="box card">
            <h3>#${x.id} ${esc(x.type)}</h3>

            <span class="tag ${x.status}">
                ${LABEL[x.status]}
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
    if (map) map.remove();

    map = L.map('map').setView([24.8607, 67.0011], 11);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap'
    }).addTo(map);

    list.filter(x =>
        x.lat && (me.role !== 'worker' || x.worker_id === me.id)
    ).forEach(x =>
        L.circleMarker([x.lat, x.lng], {
            color: x.status === 'done' ? '#3ddc97' : '#ff5d8f',
            radius: 9
        })
        .addTo(map)
        .bindPopup(`#${x.id} ${esc(x.type)}, ${esc(x.area)}`)
    );
}

function locate() {
    navigator.geolocation.getCurrentPosition(
        p => {
            pos = p.coords;
            map.setView([pos.latitude, pos.longitude], 15);
            toast('Location added');
        },
        () => toast('Please allow location access')
    );
}

async function upload(file) {
    const path = `${me.id}/${Date.now()}.${file.name.split('.').pop()}`;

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

    const photo_url = await upload(file);

    if (!photo_url) {
        return $('send').disabled = false;
    }

    const res = await db.from('complaints').insert({
        type: $('type').value,
        area: $('area').value,
        details,
        photo_url,
        lat: pos?.latitude,
        lng: pos?.longitude
    });

    if (res.error) {
        $('send').disabled = false;
    } else {
        pos = null;
    }

    after(res, 'Report sent');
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

async function work(id, status) {
    let url = null;

    if (status === 'done') {
        const f = $('a' + id).files[0];

        if (!f) {
            return toast('Please add an after photo');
        }

        if (!(url = await upload(f))) return;
    }

    after(
        await db.rpc('worker_update', {
            cid: id,
            new_status: status,
            after: url
        }),
        'Status updated'
    );
}

load();
