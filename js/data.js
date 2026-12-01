// ------------------------------------------------------------
// PROJECT DATA (fictional, for the demo)
// For a real developer only this file changes
// (later this will come from the database / admin panel).
// ------------------------------------------------------------

const PROJECT = {
  name: 'Lipa Residence',
  floors: 8,
  currency: 'EUR',
  basePricePerM2: 1650, // EUR/m² on the 1st floor
  floorPremium: 40,     // + EUR/m² for each floor higher
  // Building photo/render + y-coordinates of the floor slabs on the image (in image pixels).
  // floorY[0] = bottom of the 1st floor, floorY[n] = top of floor n.
  image: { src: 'img/building.jpg', w: 1600, h: 1600, x1: 505, x2: 1092 },
  floorY: [1280, 1150, 1022, 895, 767, 638, 510, 382, 268],
};

// Apartment types + room layout for the apartment plan
// plan:  [x, y, width, height, name, m², balcony?]
// doors: [x, y, length, 'h' | 'v', glass?]  ('h' = door on a horizontal wall)
const APT_TYPES = {
  studio: {
    label: 'Studio', rooms: 0, m2: 32, w: 400, h: 280,
    plan: [
      [0, 0, 250, 190, 'Living + kitchen', 20.6],
      [250, 0, 150, 90, 'Bathroom', 3.9],
      [250, 90, 150, 190, 'Hallway', 3.4],
      [0, 190, 250, 90, 'Balcony', 4.1, true],
    ],
    doors: [
      [290, 90, 45, 'h'],
      [250, 115, 50, 'v'],
      [60, 190, 130, 'h', true],
      [300, 280, 50, 'h'],
    ],
  },
  room1: {
    label: '1-Room', rooms: 1, m2: 42, w: 440, h: 300,
    plan: [
      [0, 0, 250, 200, 'Room', 19.0],
      [250, 0, 190, 120, 'Kitchen', 9.0],
      [250, 120, 80, 180, 'Hallway', 4.7],
      [330, 120, 110, 180, 'Bathroom', 4.8],
      [0, 200, 250, 100, 'Balcony', 4.5, true],
    ],
    doors: [
      [250, 140, 45, 'v'],
      [265, 120, 45, 'h'],
      [330, 200, 45, 'v'],
      [50, 200, 140, 'h', true],
      [265, 300, 50, 'h'],
    ],
  },
  room2: {
    label: '2-Room', rooms: 2, m2: 61, w: 500, h: 320,
    plan: [
      [0, 0, 280, 200, 'Living + kitchen', 26.4],
      [280, 0, 220, 200, 'Bedroom', 13.6],
      [0, 200, 180, 120, 'Balcony', 7.5, true],
      [180, 200, 140, 120, 'Hallway', 6.3],
      [320, 200, 110, 120, 'Bathroom', 5.2],
      [430, 200, 70, 120, 'Storage', 2.0],
    ],
    doors: [
      [195, 200, 70, 'h'],
      [280, 130, 45, 'v'],
      [320, 245, 45, 'v'],
      [445, 200, 40, 'h'],
      [25, 200, 130, 'h', true],
      [225, 320, 50, 'h'],
    ],
  },
  room3: {
    label: '3-Room', rooms: 3, m2: 84, w: 560, h: 340,
    plan: [
      [0, 0, 300, 210, 'Living + kitchen', 27.8],
      [300, 0, 140, 210, 'Bedroom 1', 13.0],
      [440, 0, 120, 210, 'Bedroom 2', 11.1],
      [0, 210, 200, 130, 'Loggia', 11.5, true],
      [200, 210, 360, 60, 'Hallway', 9.5],
      [200, 270, 130, 70, 'Walk-in closet', 4.0],
      [330, 270, 130, 70, 'Bathroom', 4.0],
      [460, 270, 100, 70, 'WC', 3.1],
    ],
    doors: [
      [215, 210, 70, 'h'],
      [335, 210, 42, 'h'],
      [478, 210, 42, 'h'],
      [245, 270, 40, 'h'],
      [375, 270, 40, 'h'],
      [492, 270, 38, 'h'],
      [25, 210, 150, 'h', true],
      [560, 218, 46, 'v'],
    ],
  },
};

// Layout of the 6 apartments on every floor (position on the floor plan)
const FLOOR_LAYOUT = [
  { pos: 1, type: 'room3',  orient: 'North-west', rect: [0, 0, 260, 180] },
  { pos: 2, type: 'studio', orient: 'North',      rect: [380, 0, 160, 180] },
  { pos: 3, type: 'room2',  orient: 'North-east', rect: [540, 0, 260, 180] },
  { pos: 4, type: 'room1',  orient: 'South-west', rect: [0, 230, 250, 190] },
  { pos: 5, type: 'room3',  orient: 'South',      rect: [250, 230, 290, 190] },
  { pos: 6, type: 'room2',  orient: 'South-east', rect: [540, 230, 260, 190] },
];

// Status per floor: A = available, R = reserved, S = sold
// (the developer will change this in the admin panel)
const STATUS_MAP = {
  1: 'SASARA',
  2: 'ASAASR',
  3: 'SAARAA',
  4: 'AASAAS',
  5: 'RAASAA',
  6: 'ASASRA',
  7: 'AARASA',
  8: 'SSASRS',
};

const STATUS = {
  A: { key: 'free', label: 'Available' },
  R: { key: 'reserved', label: 'Reserved' },
  S: { key: 'sold', label: 'Sold' },
};

// Build the list of all apartments
const APARTMENTS = [];
for (let floor = 1; floor <= PROJECT.floors; floor++) {
  FLOOR_LAYOUT.forEach((slot, i) => {
    const t = APT_TYPES[slot.type];
    const ppm = PROJECT.basePricePerM2 + (floor - 1) * PROJECT.floorPremium;
    const s = STATUS[STATUS_MAP[floor][i]];
    APARTMENTS.push({
      id: `${floor}.${slot.pos}`,
      floor,
      pos: slot.pos,
      type: slot.type,
      typeLabel: t.label,
      rooms: t.rooms,
      m2: t.m2,
      orient: slot.orient,
      rect: slot.rect,
      pricePerM2: ppm,
      price: Math.round((t.m2 * ppm) / 100) * 100,
      status: s.key,
      statusLabel: s.label,
    });
  });
}
