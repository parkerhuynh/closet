// The vocabulary: what kinds of clothes exist, what they are for, and which colors go together.

export const OCCASIONS = {
  Casual: { target: 1.4 },
  Work: { target: 3 },
  'Night out': { target: 2.6 },
  Formal: { target: 4.4 },
  Athletic: { target: 0 },
  Outdoors: { target: 0.9 },
  Lounge: { target: 0.4 },
};

// type: [slot, formality 0-5, warmth, default uses, flags]
// `solo` layers can be worn with nothing under them; `wet` marks rain-ready pieces.
const C = 'Casual', W = 'Work', N = 'Night out', F = 'Formal', A = 'Athletic', O = 'Outdoors', L = 'Lounge';
const T = {
  'T-shirt': ['top', 1, 1, [C, L, O]],
  'Long-sleeve tee': ['top', 1, 2, [C, L, O]],
  'Tank top': ['top', 0.5, 0.5, [C, A, L]],
  Polo: ['top', 2, 1, [C, W]],
  'Casual shirt': ['top', 2, 1.5, [C, W, N]],
  'Dress shirt': ['top', 4, 1.5, [W, F, N]],
  Blouse: ['top', 3, 1, [W, N, F]],
  Turtleneck: ['top', 3, 3, [C, W, N]],
  'Athletic top': ['top', 0, 1, [A]],
  Sweater: ['layer', 2.4, 3, [C, W, N], 'solo'],
  Cardigan: ['layer', 2.2, 2.5, [C, W]],
  Hoodie: ['layer', 0.8, 3, [C, L, O], 'solo'],
  Sweatshirt: ['layer', 0.9, 3, [C, L, O], 'solo'],
  Fleece: ['layer', 0.8, 3.5, [C, O], 'solo'],
  'Athletic layer': ['layer', 0, 2.5, [A, O], 'solo'],
  Waistcoat: ['layer', 4, 1, [F, W]],
  Blazer: ['layer', 3.5, 2, [W, N, F]],
  'Suit jacket': ['layer', 4.6, 2, [F, W]],
  'Light jacket': ['outer', 1.4, 3, [C, O, N]],
  'Denim jacket': ['outer', 1.3, 2.5, [C, N]],
  'Leather jacket': ['outer', 2, 3, [C, N]],
  'Rain jacket': ['outer', 1.2, 2.5, [C, W, O, A], 'wet'],
  Puffer: ['outer', 1, 6, [C, O]],
  Parka: ['outer', 1.4, 6, [C, W, O], 'wet'],
  Overcoat: ['outer', 3.8, 5, [C, W, N, F]],
  Jeans: ['bottom', 1.6, 2, [C, N]],
  Chinos: ['bottom', 2.6, 1.5, [C, W, N]],
  'Dress pants': ['bottom', 4, 1.5, [W, F, N]],
  'Suit pants': ['bottom', 4.6, 1.5, [F, W]],
  'Cargo pants': ['bottom', 1, 2, [C, O]],
  Joggers: ['bottom', 0.6, 2, [C, L, A]],
  Sweatpants: ['bottom', 0.3, 2.5, [L, C]],
  Leggings: ['bottom', 0.2, 1.5, [A, L]],
  Shorts: ['bottom', 0.9, 0, [C, O]],
  'Athletic shorts': ['bottom', 0, 0, [A, L]],
  Skirt: ['bottom', 2.6, 0.5, [C, W, N]],
  Dress: ['full', 3, 2, [C, W, N, F]],
  Gown: ['full', 5, 2, [F]],
  Jumpsuit: ['full', 2.5, 2.5, [C, N]],
  Sneakers: ['shoes', 1.4, 0, [C, N, L]],
  'Running shoes': ['shoes', 0.2, 0, [A]],
  Boots: ['shoes', 2.2, 0.5, [C, W, N, O], 'wet'],
  'Hiking boots': ['shoes', 0.7, 0.5, [O], 'wet'],
  Loafers: ['shoes', 3, 0, [C, W, N]],
  'Dress shoes': ['shoes', 4.5, 0, [W, F, N]],
  Heels: ['shoes', 4, 0, [N, F, W]],
  Flats: ['shoes', 3, 0, [C, W, N, F]],
  Sandals: ['shoes', 0.8, 0, [C, O]],
  Slides: ['shoes', 0.2, 0, [L]],
  Cap: ['accessory', 0.8, 0, [C, O, A]],
  Beanie: ['accessory', 1, 0.5, [C, O, A]],
  Scarf: ['accessory', 2.5, 0.5, [C, W, N, F]],
  Gloves: ['accessory', 2, 0.5, [C, W, N, F, O]],
  Belt: ['accessory', 3, 0, [C, W, N, F]],
  Tie: ['accessory', 4.5, 0, [W, F]],
  Watch: ['accessory', 2.8, 0, [C, W, N, F]],
  Sunglasses: ['accessory', 1.5, 0, [C, O]],
  Bag: ['accessory', 2, 0, [C, W, N]],
  Jewelry: ['accessory', 3, 0, [C, N, F]],
  Socks: ['accessory', 1.5, 0, [C, W]],
  Cologne: ['accessory', 2.5, 0, [C, W, N, F]],
};
export const TYPES = Object.fromEntries(Object.entries(T).map(([name, [slot, formality, warmth, uses, flag]]) =>
  [name, { slot, formality, warmth, uses, solo: flag === 'solo', wet: flag === 'wet' }]));

export const CATEGORIES = {
  top: 'Tops', layer: 'Layers', outer: 'Outerwear', bottom: 'Bottoms', full: 'Dresses', shoes: 'Shoes', accessory: 'Accessories',
};

// hue is null for neutrals. `family` groups shades that read as one color (navy with light blue).
export const COLORS = {
  Black: { hex: '#161616', family: 'black', hue: null },
  Gray: { hex: '#8b8d90', family: 'gray', hue: null },
  White: { hex: '#f7f7f5', family: 'white', hue: null },
  Cream: { hex: '#efe5cf', family: 'white', hue: null },
  Beige: { hex: '#cbb491', family: 'brown', hue: null },
  Brown: { hex: '#6b4529', family: 'brown', hue: null },
  Navy: { hex: '#1f2a48', family: 'blue', hue: null },
  Blue: { hex: '#2f62b5', family: 'blue', hue: 215 },
  'Light blue': { hex: '#a5c4e4', family: 'blue', hue: 210 },
  Teal: { hex: '#1f7f80', family: 'teal', hue: 180 },
  Green: { hex: '#2f7d43', family: 'green', hue: 135 },
  Olive: { hex: '#62653a', family: 'green', hue: null },
  Yellow: { hex: '#eec93b', family: 'yellow', hue: 50 },
  Orange: { hex: '#df7527', family: 'orange', hue: 25 },
  Red: { hex: '#c22a2c', family: 'red', hue: 0 },
  Burgundy: { hex: '#641f2f', family: 'red', hue: 345 },
  Pink: { hex: '#eaaebd', family: 'pink', hue: 340 },
  Purple: { hex: '#6a4391', family: 'purple', hue: 275 },
};

export const PATTERNS = ['Solid', 'Striped', 'Checked', 'Floral', 'Graphic', 'Dotted', 'Camo', 'Other pattern'];
export const FITS = ['Slim', 'Regular', 'Relaxed', 'Oversized'];
export const MATERIALS = ['Cotton', 'Denim', 'Wool', 'Cashmere', 'Linen', 'Silk', 'Leather', 'Suede', 'Fleece', 'Down',
  'Polyester', 'Nylon', 'Viscose', 'Elastane', 'Acrylic', 'Canvas', 'Corduroy'];

// lean: 1 suits heat, -1 suits cold, 0 goes either way.
export const SCENTS = { Citrus: 1, Fresh: 1, Aquatic: 1, Floral: 0, Woody: -0.5, Spicy: -1, Sweet: -1, Leather: -1 };

export const typeOf = item => TYPES[item.type] ?? { slot: 'other', formality: 1.5, warmth: 1, uses: [] };
