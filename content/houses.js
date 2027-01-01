// House Vote listings.
// STANDING RULES (Kevin, 2026-12-31):
// 1. NO price tags — never show a price for a house, anywhere.
// 2. Exterior only — every photo is the house from an outsider's
//    perspective (front/outside view). No interior shots, ever.
// 3. The name must match the photo — style labels describe what is
//    actually pictured (audited visually 2026-12-31, contact sheets).
// Photos are royalty-free Unsplash exteriors loaded from stable
// images.unsplash.com URLs. Beds/baths/sqft are fictional but sized
// to match the pictured house.
const raw = [
  // [id, style, beds, baths, sqft, unsplash photo id]
  [1, "Woodland A-Frame Chalet", 3, 2, 1900, "1568605114967-8130f3a36994"],
  [2, "Poolside Colonial Estate", 5, 4, 4200, "1564013799919-ab600027ffc6"],
  [3, "Wraparound Porch Colonial", 4, 3, 3100, "1570129477492-45c003edd2be"],
  [4, "Modern Pool Villa", 4, 4, 3600, "1580587771525-78b9dba3b914"],
  [5, "White Modern Villa with Pool", 4, 4, 3400, "1600596542815-ffad4c1539a9"],
  [6, "Modern Glass House in the Trees", 4, 3, 3200, "1600585154340-be6161a56a0c"],
  [7, "Flat-Roof Modern Pool House", 3, 3, 2600, "1512917774080-9991f1c4c750"],
  [8, "Gray Farmhouse with Front Porch", 4, 3, 2800, "1583608205776-bfd35f0d9f83"],
  [9, "Suburban Starter Home", 3, 2, 1650, "1605146769289-440113cc3d00"],
  [10, "Snowy Lakeside Log Cabin", 2, 1, 1100, "1510798831971-661eb04b3739"],
  [11, "Tiny Red Hilltop House", 1, 1, 600, "1518780664697-55e3ad937233"],
  [12, "Brick Suburban House", 4, 3, 2700, "1592595896551-12b371d546d5"],
  [13, "Stone-and-Brick Suburban House", 4, 3, 2900, "1605276374104-dee2a0ed3cd6"],
  [14, "White Minimalist Cube House", 3, 2, 2100, "1523217582562-09d0def993a6"],
  [15, "White Picket-Fence Cottage", 3, 2, 1500, "1480074568708-e7b720bb3f09"],
  [16, "Log Cabin with Metal Roof", 3, 2, 1800, "1571055107559-3e67626fa8be"],
  [17, "Modern Narrow Townhouse", 3, 3, 2200, "1494526585095-c41746248156"],
  [18, "Dark Modern Townhouse", 3, 3, 2300, "1600585154526-990dced4db0d"],
  [19, "Brick Cottage in the Trees", 3, 2, 1700, "1449844908441-8829872d2607"],
  [20, "Modern Rust-Panel House", 4, 3, 3000, "1600047509807-ba8f99d2cdde"],
  [21, "Open-Air Modern Pool Villa", 5, 5, 4800, "1613490493576-7fde63acd811"],
  [22, "White Modern Pool House", 4, 4, 3800, "1613977257363-707ba9348227"],
  [23, "Red-Roof White Farmhouse", 4, 2, 2400, "1576941089067-2de3c901e126"],
  [24, "Wood-and-Glass Modern House", 4, 3, 3100, "1600566753190-17f0baa2a6c3"],
  [26, "Spanish-Style Pool Villa at Night", 5, 4, 4500, "1416331108676-a22ccb276e35"],
  [27, "Thatched Beach Bungalow", 2, 2, 1300, "1499793983690-e29da59ef1c2"],
  [29, "Modern Glass Hillside House", 4, 4, 3500, "1591474200742-8e512e6f98f8"],
  [30, "Brick Apartment Building", 2, 1, 950, "1574362848149-11496d93a7c7"],
  [31, "Brick Colonial on a Big Lawn", 5, 4, 3900, "1598228723793-52759bba239c"],
  [32, "Wooden Hilltop House at Sunset", 4, 3, 2900, "1558036117-15d82a90b9b1"],
];
module.exports = raw.map(([n, style, beds, baths, sqft, photoId]) => ({
  id: "house" + n,
  style,
  beds,
  baths,
  sqft,
  img: "https://images.unsplash.com/photo-" + photoId + "?auto=format&fit=crop&w=1200&q=80",
}));
