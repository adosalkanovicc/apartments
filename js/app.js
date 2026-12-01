// ------------------------------------------------------------
// PAGE LOGIC (frontend only, no backend)
// ------------------------------------------------------------

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: PROJECT.currency, maximumFractionDigits: 0 });
const fmtPrice = (n) => money.format(n);
const byId = (id) => APARTMENTS.find((a) => a.id === id);

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const freeText = (n) => (n === 0 ? 'No apartments available' : `${plural(n, 'apartment', 'apartments')} available`);

const floorStats = (floor) => {
  const list = APARTMENTS.filter((a) => a.floor === floor);
  const free = list.filter((a) => a.status === 'free');
  const minPrice = free.length ? Math.min(...free.map((a) => a.price)) : null;
  return { total: list.length, free: free.length, minPrice };
};

// ---------------- HERO STATS ----------------
const freeApts = APARTMENTS.filter((a) => a.status === 'free');
$('#statFree').textContent = freeApts.length;
$('#statTotal').textContent = APARTMENTS.length;
$('#statFrom').textContent = fmtPrice(Math.min(...freeApts.map((a) => a.price)));

// ---------------- BUILDINGS ----------------
$('#heroBuilding').innerHTML = buildingSVG({ uid: 'h' });
$('#selBuilding').innerHTML = buildingSVG({ uid: 's' });
$('#map').innerHTML = mapSVG();

const tooltip = $('#tooltip');
function showTip(e, html) {
  tooltip.innerHTML = html;
  tooltip.classList.add('show');
  moveTip(e);
}
function moveTip(e) {
  const pad = 16;
  let x = e.clientX + pad, y = e.clientY + pad;
  const r = tooltip.getBoundingClientRect();
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - pad;
  if (y + r.height > innerHeight - 8) y = e.clientY - r.height - pad;
  tooltip.style.transform = `translate(${x}px, ${y}px)`;
}
const hideTip = () => tooltip.classList.remove('show');
const canHover = matchMedia('(hover: hover)').matches;

$$('.floor-hit').forEach((el) => {
  const floor = +el.dataset.floor;
  const st = floorStats(floor);
  if (st.free === 0) el.classList.add('is-full');

  if (canHover) {
    el.addEventListener('mouseenter', (e) =>
      showTip(e, `<b>Floor ${floor}</b><span class="${st.free ? 'ok' : 'no'}">${freeText(st.free)}</span>${st.minPrice ? `<small>from ${fmtPrice(st.minPrice)}</small>` : ''}`)
    );
    el.addEventListener('mousemove', moveTip);
    el.addEventListener('mouseleave', hideTip);
  }

  const go = () => {
    hideTip();
    selectFloor(floor);
    if (el.closest('#heroBuilding')) $('#select').scrollIntoView({ behavior: 'smooth' });
  };
  el.addEventListener('click', go);
  el.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), go()));
});

// ---------------- FLOOR SELECTION ----------------
let currentFloor = 3;

function selectFloor(floor) {
  currentFloor = Math.max(1, Math.min(PROJECT.floors, floor));
  $$('.floor-hit').forEach((el) => el.classList.toggle('active', +el.dataset.floor === currentFloor));

  const st = floorStats(currentFloor);
  $('#floorTitle').textContent = currentFloor;
  $('#floorMeta').innerHTML = `<span class="${st.free ? 'ok' : 'no'}">${freeText(st.free)}</span>${st.minPrice ? `<small>from ${fmtPrice(st.minPrice)}</small>` : ''}`;
  $('#floorDown').disabled = currentFloor === 1;
  $('#floorUp').disabled = currentFloor === PROJECT.floors;

  const plan = $('#floorPlan');
  plan.classList.remove('fade');
  void plan.offsetWidth; // restart the animation
  plan.classList.add('fade');
  plan.innerHTML = floorPlanSVG(currentFloor);

  plan.querySelectorAll('.apt').forEach((g) => {
    const a = byId(g.dataset.id);
    if (canHover) {
      g.addEventListener('mouseenter', (e) =>
        showTip(e, `<b>Apartment ${a.id}</b><span>${a.typeLabel} · ${a.m2} m²</span><small class="st-${a.status}">${a.status === 'sold' ? 'Sold' : fmtPrice(a.price)}</small>`)
      );
      g.addEventListener('mousemove', moveTip);
      g.addEventListener('mouseleave', hideTip);
    }
    g.addEventListener('click', () => { hideTip(); openApt(a.id); });
    g.addEventListener('keydown', (e) => e.key === 'Enter' && openApt(a.id));
  });

  // cards below the floor plan
  $('#aptCards').innerHTML = APARTMENTS.filter((a) => a.floor === currentFloor)
    .map((a) => `
      <button class="apt-card st-${a.status}" data-id="${a.id}">
        <span class="ac-id">${a.id}</span>
        <span class="ac-type">${a.typeLabel}<br><small>${a.m2} m²</small></span>
        <span class="ac-price">${a.status === 'sold' ? '—' : fmtPrice(a.price)}</span>
        <span class="badge ${a.status}">${a.statusLabel}</span>
      </button>`).join('');
  $$('#aptCards .apt-card').forEach((b) => b.addEventListener('click', () => openApt(b.dataset.id)));
}

$('#floorDown').addEventListener('click', () => selectFloor(currentFloor - 1));
$('#floorUp').addEventListener('click', () => selectFloor(currentFloor + 1));
selectFloor(currentFloor);

// ---------------- APARTMENT MODAL ----------------
const modal = $('#aptModal');

function openApt(id) {
  const a = byId(id);
  const t = APT_TYPES[a.type];
  const canInquire = a.status !== 'sold';

  const has3D = Apt3D.supported();
  $('#modalBody').innerHTML = `
    <div class="m-plan">
      <div class="viewer">
        <div class="viewer-tabs" role="tablist">
          ${has3D ? '<button class="vt active" data-v="3d">3D view</button>' : ''}
          <button class="vt ${has3D ? '' : 'active'}" data-v="2d">Floor plan</button>
        </div>
        <div class="v3d" id="v3d" ${has3D ? '' : 'hidden'}>
          <div class="v3d-tools">
            <button data-cam="angle" title="Bird's-eye view">Perspective</button>
            <button data-cam="top" title="View from above">Top</button>
            <button data-labels title="Show/hide room names">Labels</button>
          </div>
          <p class="v3d-hint">Drag to rotate · scroll / pinch to zoom</p>
        </div>
        <div class="v2d" ${has3D ? 'hidden' : ''}>${aptPlanSVG(a.type)}</div>
      </div>
      <ul class="rooms">
        ${t.plan.map((r) => `<li><span>${r[4]}</span><b>${r[5].toFixed(1)} m²</b></li>`).join('')}
        <li class="total"><span>Total</span><b>${a.m2} m²</b></li>
      </ul>
    </div>
    <div class="m-info">
      <span class="badge ${a.status}">${a.statusLabel}</span>
      <h3>Apartment ${a.id}</h3>
      <p class="m-sub">${a.typeLabel} · Floor ${a.floor}</p>
      <div class="m-price">
        ${a.status === 'sold'
          ? '<strong>Sold</strong><small>See similar apartments below</small>'
          : `<strong>${fmtPrice(a.price)}</strong><small>${fmtPrice(a.pricePerM2)}/m² · VAT included</small>`}
      </div>
      <dl class="m-specs">
        <div><dt>Area</dt><dd>${a.m2} m²</dd></div>
        <div><dt>Rooms</dt><dd>${a.rooms === 0 ? 'Studio' : a.rooms}</dd></div>
        <div><dt>Floor</dt><dd>${a.floor} of ${PROJECT.floors}</dd></div>
        <div><dt>Orientation</dt><dd>${a.orient}</dd></div>
      </dl>
      ${a.status === 'reserved' ? '<p class="m-note">This apartment is currently reserved. Send an inquiry and we will let you know if it becomes available.</p>' : ''}
      <div class="m-actions">
        ${canInquire ? `<button class="btn btn-full" id="mInquire">Inquire about this apartment</button>` : ''}
        <button class="btn btn-ghost btn-full" id="mPdf">Download floor plan (PDF)</button>
      </div>
      ${similar(a)}
    </div>`;

  $('#mInquire')?.addEventListener('click', () => {
    modal.close();
    $('#formApt').value = a.id;
    $('#contact').scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => $('#contactForm [name=name]').focus({ preventScroll: true }), 600);
  });
  $('#mPdf').addEventListener('click', (e) => {
    e.currentTarget.textContent = 'PDF is not available in the demo';
    e.currentTarget.disabled = true;
  });
  modal.querySelectorAll('.sim').forEach((b) => b.addEventListener('click', () => openApt(b.dataset.id)));

  if (!modal.open) modal.showModal();
  modal.querySelector('.modal-body').scrollTop = 0;

  // 3D / 2D switch
  const v3d = $('#v3d'), v2d = modal.querySelector('.v2d');
  modal.querySelectorAll('.vt').forEach((b) => b.addEventListener('click', () => {
    modal.querySelectorAll('.vt').forEach((x) => x.classList.toggle('active', x === b));
    const is3d = b.dataset.v === '3d';
    v3d.hidden = !is3d;
    v2d.hidden = is3d;
    is3d ? Apt3D.show(v3d, a.type) : Apt3D.stop();
  }));
  modal.querySelectorAll('[data-cam]').forEach((b) => b.addEventListener('click', () => Apt3D.view(b.dataset.cam)));
  modal.querySelector('[data-labels]')?.addEventListener('click', (e) => e.currentTarget.classList.toggle('off', !Apt3D.toggleLabels()));
  if (has3D) Apt3D.show(v3d, a.type);
}

modal.addEventListener('close', () => Apt3D.stop());

function similar(a) {
  const list = APARTMENTS.filter((x) => x.type === a.type && x.id !== a.id && x.status === 'free')
    .sort((x, y) => Math.abs(x.floor - a.floor) - Math.abs(y.floor - a.floor)).slice(0, 3);
  if (!list.length) return '';
  return `<div class="similar"><p class="eyebrow">Similar available apartments</p>
    ${list.map((x) => `<button class="sim" data-id="${x.id}"><b>Apartment ${x.id}</b><span>Floor ${x.floor}</span><span>${fmtPrice(x.price)}</span></button>`).join('')}
  </div>`;
}

$('#modalClose').addEventListener('click', () => modal.close());
modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });

// ---------------- TABLE + FILTERS ----------------
const fFloor = $('#fFloor'), fType = $('#fType'), fPrice = $('#fPrice'), fFree = $('#fFree');
for (let i = 1; i <= PROJECT.floors; i++) fFloor.add(new Option(`Floor ${i}`, i));
Object.entries(APT_TYPES).forEach(([k, t]) => fType.add(new Option(t.label, k)));

const maxPrice = Math.max(...APARTMENTS.map((a) => a.price));
const minPrice = Math.min(...APARTMENTS.map((a) => a.price));
fPrice.min = Math.floor(minPrice / 10000) * 10000;
fPrice.max = Math.ceil(maxPrice / 10000) * 10000;
fPrice.step = 2500;
fPrice.value = fPrice.max;

let sort = { key: 'id', dir: 1 };
const statusOrder = { free: 0, reserved: 1, sold: 2 };

function renderTable() {
  $('#fPriceOut').textContent = fmtPrice(+fPrice.value);
  const list = APARTMENTS.filter((a) =>
    (!fFloor.value || a.floor === +fFloor.value) &&
    (!fType.value || a.type === fType.value) &&
    a.price <= +fPrice.value &&
    (!fFree.checked || a.status === 'free')
  );

  const val = (a) => sort.key === 'id' ? a.floor * 10 + a.pos : sort.key === 'status' ? statusOrder[a.status] : a[sort.key];
  list.sort((x, y) => (val(x) - val(y)) * sort.dir);

  $('#fCount').textContent = plural(list.length, 'apartment', 'apartments');
  $$('.apt-table th[data-sort]').forEach((th) => {
    th.classList.toggle('sorted', th.dataset.sort === sort.key);
    th.classList.toggle('desc', th.dataset.sort === sort.key && sort.dir === -1);
  });

  $('#aptTable').innerHTML = list.length
    ? list.map((a) => `
      <tr class="st-${a.status}" data-id="${a.id}">
        <td data-l="Apartment"><b>${a.id}</b></td>
        <td data-l="Floor">${a.floor}</td>
        <td data-l="Type">${a.typeLabel}</td>
        <td data-l="Area">${a.m2} m²</td>
        <td data-l="Orientation">${a.orient}</td>
        <td data-l="Price" class="price">${a.status === 'sold' ? '—' : fmtPrice(a.price)}</td>
        <td data-l="Status"><span class="badge ${a.status}">${a.statusLabel}</span></td>
        <td><button class="link-btn">Details →</button></td>
      </tr>`).join('')
    : `<tr class="empty"><td colspan="8">No apartments match the selected filters.</td></tr>`;

  $$('#aptTable tr[data-id]').forEach((tr) => tr.addEventListener('click', () => openApt(tr.dataset.id)));
}

[fFloor, fType, fFree].forEach((el) => el.addEventListener('change', renderTable));
fPrice.addEventListener('input', renderTable);
$$('.apt-table th[data-sort]').forEach((th) =>
  th.addEventListener('click', () => {
    sort = sort.key === th.dataset.sort ? { key: sort.key, dir: -sort.dir } : { key: th.dataset.sort, dir: 1 };
    renderTable();
  })
);
renderTable();

// ---------------- CONTACT FORM ----------------
APARTMENTS.filter((a) => a.status !== 'sold').forEach((a) =>
  $('#formApt').add(new Option(`Apartment ${a.id} · ${a.typeLabel}, ${a.m2} m² · ${fmtPrice(a.price)}`, a.id))
);

$('#contactForm').addEventListener('submit', (e) => {
  e.preventDefault();
  // Later this will send the inquiry to the backend / the sales agent's email.
  const btn = e.target.querySelector('button[type=submit]');
  btn.disabled = true;
  btn.textContent = 'Sending...';
  setTimeout(() => {
    $('#formSuccess').hidden = false;
    e.target.reset();
    btn.disabled = false;
    btn.textContent = 'Send inquiry';
  }, 700);
});

// Direct link to an apartment: index.html#apt-3.2
const m = location.hash.match(/^#apt-(\d\.\d)$/);
if (m && byId(m[1])) { selectFloor(byId(m[1]).floor); openApt(m[1]); }

// ---------------- NAVIGATION ----------------
const nav = $('#nav');
addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 40), { passive: true });
$('#navToggle').addEventListener('click', () => nav.classList.toggle('open'));
$$('#navLinks a').forEach((a) => a.addEventListener('click', () => nav.classList.remove('open')));
