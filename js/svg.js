// ------------------------------------------------------------
// SVG: building (photo + clickable floors), floor plan,
// apartment plan, map
// ------------------------------------------------------------

// Building photo/render with floor polygons drawn over it.
// For a new developer: replace the image and fill in PROJECT.floorY.
function buildingSVG({ uid }) {
  const { src, w, h, x1, x2 } = PROJECT.image;
  const Y = PROJECT.floorY;
  // the part of the image we show (building + a bit of surroundings)
  const vb = '360 190 900 1340';

  let s = `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid slice" class="building" xmlns="http://www.w3.org/2000/svg">
    <image href="${src}" x="0" y="0" width="${w}" height="${h}"/>
    <g class="floor-hits">`;
  for (let n = 1; n <= PROJECT.floors; n++) {
    const bottom = Y[n - 1], top = Y[n];
    const mid = (top + bottom) / 2;
    s += `<g class="floor-hit" data-floor="${n}" tabindex="0" role="button" aria-label="Floor ${n}">
      <polygon points="${x1},${top} ${x2},${top} ${x2},${bottom} ${x1},${bottom}"/>
      <g class="floor-tag" transform="translate(${x2 + 18} ${mid - 24})">
        <rect width="132" height="48" rx="24"/>
        <text x="66" y="32" text-anchor="middle">Floor ${n}</text>
      </g>
    </g>`;
  }
  s += `</g></svg>`;
  return s;
}

function floorPlanSVG(floor) {
  const apts = APARTMENTS.filter((a) => a.floor === floor);
  let s = `<svg viewBox="-24 -30 848 480" class="plan" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="8" height="8" fill="#f3efe7"/><line x1="0" y1="0" x2="0" y2="8" stroke="#cfc6b6" stroke-width="2"/>
    </pattern>
  </defs>`;

  // balconies (outer edge)
  apts.forEach((a) => {
    const [x, y, w, h] = a.rect;
    const by = y === 0 ? -16 : y + h;
    s += `<rect x="${x + 24}" y="${by}" width="${w - 48}" height="16" fill="url(#hatch)" stroke="#b9b0a0" stroke-width="1.5"/>`;
  });

  // corridor
  s += `<rect x="0" y="180" width="800" height="50" fill="#ebe5da"/>
        <text x="130" y="210" class="plan-label">CORRIDOR</text>
        <text x="670" y="210" class="plan-label">CORRIDOR</text>`;

  // core: stairs + elevator
  s += `<rect x="260" y="0" width="120" height="180" fill="#e4ddd0"/>`;
  for (let y = 16; y <= 164; y += 12) s += `<line x1="272" x2="322" y1="${y}" y2="${y}" stroke="#bfb5a3" stroke-width="2"/>`;
  s += `<line x1="297" x2="297" y1="16" y2="164" stroke="#bfb5a3" stroke-width="2"/>
        <rect x="334" y="22" width="34" height="40" fill="none" stroke="#a99f8d" stroke-width="2"/>
        <path d="M334 22 368 62M368 22 334 62" stroke="#a99f8d" stroke-width="1.5"/>
        <text x="351" y="82" class="plan-label">LIFT</text>`;

  // apartments
  apts.forEach((a) => {
    const [x, y, w, h] = a.rect;
    const cx = x + w / 2, cy = y + h / 2;
    s += `<g class="apt apt-${a.status}" data-id="${a.id}" tabindex="0" role="button" aria-label="Apartment ${a.id}, ${a.typeLabel}, ${a.statusLabel}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}"/>
      <text x="${cx}" y="${cy - 4}" class="apt-id">${a.id}</text>
      <text x="${cx}" y="${cy + 20}" class="apt-sub">${a.typeLabel} · ${a.m2} m²</text>
      <text x="${cx}" y="${cy + 40}" class="apt-state">${a.statusLabel.toUpperCase()}</text>
    </g>`;
  });

  // outer wall
  s += `<rect x="0" y="0" width="800" height="420" fill="none" stroke="#1f2622" stroke-width="6"/>`;
  // compass (north)
  s += `<g transform="translate(800 -14)" class="compass"><path d="M0 -10 5 4 0 1 -5 4z"/><text x="0" y="18" text-anchor="middle">N</text></g>`;
  s += `</svg>`;
  return s;
}

function aptPlanSVG(type) {
  const t = APT_TYPES[type];
  let s = `<svg viewBox="-14 -14 ${t.w + 28} ${t.h + 28}" class="apt-plan" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <pattern id="hatch2" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="8" height="8" fill="#f3efe7"/><line x1="0" y1="0" x2="0" y2="8" stroke="#d3cabb" stroke-width="2"/>
    </pattern>
  </defs>`;
  t.plan.forEach(([x, y, w, h, name, m2, balcony]) => {
    const small = w < 100 || name.length * 8 > w;
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${balcony ? 'url(#hatch2)' : '#fbf9f5'}" stroke="#1f2622" stroke-width="${balcony ? 2 : 4}"/>
      <text x="${x + w / 2}" y="${y + h / 2 - 2}" class="room-name" ${small ? 'font-size="11"' : ''}>${name}</text>
      <text x="${x + w / 2}" y="${y + h / 2 + 18}" class="room-m2">${m2.toFixed(1)} m²</text>`;
  });
  s += `<rect x="0" y="0" width="${t.w}" height="${t.h}" fill="none" stroke="#1f2622" stroke-width="7"/></svg>`;
  return s;
}

function mapSVG() {
  return `<svg viewBox="0 0 520 420" xmlns="http://www.w3.org/2000/svg" class="map-svg">
    <rect width="520" height="420" fill="#25302b"/>
    <g fill="#2d3a34">
      <rect x="20" y="20" width="140" height="90" rx="6"/><rect x="180" y="20" width="120" height="90" rx="6"/>
      <rect x="320" y="20" width="180" height="90" rx="6"/><rect x="20" y="130" width="140" height="120" rx="6"/>
      <rect x="320" y="130" width="180" height="120" rx="6"/><rect x="20" y="270" width="200" height="130" rx="6"/>
      <rect x="380" y="270" width="120" height="130" rx="6"/>
    </g>
    <rect x="180" y="130" width="120" height="120" rx="10" fill="#3f5a47"/>
    <circle cx="210" cy="160" r="10" fill="#4d6b55"/><circle cx="265" cy="215" r="14" fill="#4d6b55"/><circle cx="235" cy="200" r="8" fill="#4d6b55"/>
    <path d="M-10 330 C 120 300, 200 360, 300 330 S 460 290, 540 320" stroke="#4f7186" stroke-width="16" fill="none" opacity=".8"/>
    <g stroke="#3a4842" stroke-width="10" fill="none">
      <path d="M0 120 H520"/><path d="M0 260 H520"/><path d="M170 0 V420"/><path d="M310 0 V420"/>
    </g>
    <path d="M0 120 H520" stroke="#c9a36a" stroke-width="2" stroke-dasharray="8 6" fill="none" opacity=".7"/>
    <text x="240" y="196" text-anchor="middle" class="map-label">Lipa Park</text>
    <text x="440" y="114" text-anchor="middle" class="map-label small">TRAM</text>
    <text x="90" y="350" text-anchor="middle" class="map-label small">MILJACKA</text>
    <g class="map-poi" transform="translate(410 190)"><circle r="5"/><text x="10" y="4">School</text></g>
    <g class="map-poi" transform="translate(90 190)"><circle r="5"/><text x="10" y="4">Shopping mall</text></g>
    <g class="map-poi" transform="translate(440 120)"><circle r="5"/></g>
    <g transform="translate(340 250)">
      <circle r="28" class="pin-pulse"/>
      <path d="M0 0 C -14 -16 -14 -36 0 -36 C 14 -36 14 -16 0 0z" fill="#c9a36a"/>
      <circle cy="-24" r="5" fill="#25302b"/>
      <rect x="14" y="-52" width="132" height="26" rx="13" fill="#f6f3ee"/>
      <text x="80" y="-34" text-anchor="middle" class="map-label dark">Lipa Residence</text>
    </g>
  </svg>`;
}
