import { removeVietnameseTones } from '../utils/textUtils';

export const BAR_TO_PSI = 14.5038;

export function barToPsi(bar) {
  return Math.round(bar * BAR_TO_PSI);
}

export function roundBar(val) {
  return Math.round(val * 20) / 20; // Làm tròn bước 0.05 bar
}

// ==========================================
// 1. BẢNG CHUẨN ÁP SUẤT LỐP THEO PHÂN KHÚC / TRỌNG LƯỢNG
// ==========================================
export const TIRE_PROFILES = {
  // Xe máy
  moto_underbone: {
    id: 'moto_underbone',
    vehicleType: 'Motorcycle',
    label: 'Xe số phổ thông',
    weightRange: '95 – 112 kg',
    defaultWeightKg: 100,
    examples: 'Wave, Sirius, Future, Blade, Dream, Jupiter, PG-1',
    loads: {
      solo: { front: 2.0, rear: 2.25 },
      two: { front: 2.0, rear: 2.5 },
      heavy: { front: 2.1, rear: 2.75 }
    }
  },
  moto_scooter_compact: {
    id: 'moto_scooter_compact',
    vehicleType: 'Motorcycle',
    label: 'Xe tay ga nhỏ / trung',
    weightRange: '96 – 122 kg',
    defaultWeightKg: 110,
    examples: 'Vision, Air Blade, Lead, Grande, Janus, Vario, Vespa Sprint',
    loads: {
      solo: { front: 2.0, rear: 2.25 },
      two: { front: 2.0, rear: 2.5 },
      heavy: { front: 2.1, rear: 2.65 }
    }
  },
  moto_scooter_large: {
    id: 'moto_scooter_large',
    vehicleType: 'Motorcycle',
    label: 'Xe tay ga lớn / Touring',
    weightRange: '125 – 175 kg',
    defaultWeightKg: 138,
    examples: 'SH 125/150/160/350, PCX, ADV, NVX, Vespa GTS, Medley',
    loads: {
      solo: { front: 2.0, rear: 2.25 },
      two: { front: 2.0, rear: 2.5 },
      heavy: { front: 2.15, rear: 2.75 }
    }
  },
  moto_sport: {
    id: 'moto_sport',
    vehicleType: 'Motorcycle',
    label: 'Xe côn tay / Mô tô',
    weightRange: '115 – 160 kg',
    defaultWeightKg: 125,
    examples: 'Winner X, Exciter, Raider, Satria, R15, CBR150R, MT-15',
    loads: {
      solo: { front: 2.0, rear: 2.25 },
      two: { front: 2.0, rear: 2.5 },
      heavy: { front: 2.15, rear: 2.65 }
    }
  },

  // Ô tô
  car_compact: {
    id: 'car_compact',
    vehicleType: 'Car',
    label: 'Hatchback / Sedan A–B',
    weightRange: '900 – 1.200 kg',
    defaultWeightKg: 1080,
    examples: 'Vios, City, Accent, Morning, i10, Wigo, Fadil, Raize',
    loads: {
      light: { front: 2.2, rear: 2.2 },
      standard: { front: 2.3, rear: 2.3 },
      full: { front: 2.4, rear: 2.5 }
    }
  },
  car_sedan_mid: {
    id: 'car_sedan_mid',
    vehicleType: 'Car',
    label: 'Sedan hạng C–D',
    weightRange: '1.250 – 1.650 kg',
    defaultWeightKg: 1400,
    examples: 'Mazda 3, Civic, Altis, Camry, K3, Elantra, C-Class, BMW 3',
    loads: {
      light: { front: 2.3, rear: 2.3 },
      standard: { front: 2.35, rear: 2.35 },
      full: { front: 2.45, rear: 2.6 }
    }
  },
  car_cuv_suv: {
    id: 'car_cuv_suv',
    vehicleType: 'Car',
    label: 'CUV / SUV 5 chỗ',
    weightRange: '1.200 – 1.650 kg',
    defaultWeightKg: 1450,
    examples: 'Xforce, CX-5, Corolla Cross, CR-V, HR-V, Seltos, Creta, Tucson',
    loads: {
      light: { front: 2.3, rear: 2.3 },
      standard: { front: 2.35, rear: 2.4 },
      full: { front: 2.45, rear: 2.65 }
    }
  },
  car_mpv: {
    id: 'car_mpv',
    vehicleType: 'Car',
    label: 'MPV 7 chỗ gia đình',
    weightRange: '1.250 – 1.900 kg',
    defaultWeightKg: 1350,
    examples: 'Xpander, Veloz, Innova, BR-V, XL7, Stargazer, Carnival',
    loads: {
      light: { front: 2.3, rear: 2.4 },
      standard: { front: 2.35, rear: 2.55 },
      full: { front: 2.45, rear: 2.8 }
    }
  },
  car_heavy_suv_pickup: {
    id: 'car_heavy_suv_pickup',
    vehicleType: 'Car',
    label: 'SUV 7 chỗ lớn / Bán tải',
    weightRange: '1.900 – 2.400 kg',
    defaultWeightKg: 2100,
    examples: 'Fortuner, Everest, Pajero Sport, Santa Fe, Ranger, Hilux, Triton',
    loads: {
      light: { front: 2.3, rear: 2.4 },
      standard: { front: 2.4, rear: 2.6 },
      full: { front: 2.55, rear: 2.9 }
    }
  }
};

export const LOAD_OPTIONS = {
  Motorcycle: [
    { id: 'solo', label: '1 người', sub: 'Tải nhẹ' },
    { id: 'two', label: '2 người', sub: 'Tiêu chuẩn' },
    { id: 'heavy', label: '2 người + đồ', sub: 'Chở nặng' }
  ],
  Car: [
    { id: 'light', label: '1–2 người', sub: 'Ít hành lý' },
    { id: 'standard', label: '3–5 người', sub: 'Tiêu chuẩn' },
    { id: 'full', label: 'Đủ tải + đồ', sub: 'Full tải' }
  ]
};

export const USAGE_OPTIONS = [
  { id: 'city', label: 'Đi phố êm ái', deltaFront: -0.05, deltaRear: -0.05, note: 'Giảm nhẹ ~0.05 bar để êm hơn qua gờ giảm tốc.' },
  { id: 'standard', label: 'Tiêu chuẩn', deltaFront: 0, deltaRear: 0, note: 'Cân bằng độ bám đường, êm ái và tiết kiệm nhiên liệu.' },
  { id: 'highway', label: 'Đi xa / Cao tốc', deltaFront: 0.15, deltaRear: 0.15, note: 'Tăng nhẹ ~0.15 bar giúp lốp ít sinh nhiệt và tiết kiệm xăng.' }
];

// Suy luận phân khúc xe máy (xe ga / xe số / côn tay) và profile áp suất lốp từ tên xe
export function detectVehicleProfile(vehicle) {
  const type = vehicle?.type === 'Car' ? 'Car' : 'Motorcycle';
  const cleanName = removeVietnameseTones(vehicle?.name || '');

  if (type === 'Motorcycle') {
    if (/(winner|exciter|raider|satria|cbr|r15|mt-?15|gsx|cb150|cb300|fz150|tfx|xs155|bandit)/.test(cleanName)) {
      return { profileId: 'moto_sport', motoSubtype: 'manual_clutch' };
    }
    if (/(sh\s*350|sh\s*300|sh\s*125|sh\s*150|sh\s*160|\bsh\b|pcx|adv|nvx|gts|medley|burgman)/.test(cleanName)) {
      return { profileId: 'moto_scooter_large', motoSubtype: 'scooter' };
    }
    if (/(wave|sirius|future|blade|dream|cub|jupiter|finn|viva|axelo|pg-?1|elegant)/.test(cleanName)) {
      return { profileId: 'moto_underbone', motoSubtype: 'underbone' };
    }
    return { profileId: 'moto_scooter_compact', motoSubtype: 'scooter' };
  }

  // Ô tô
  if (/(fortuner|everest|pajero|prado|land cruiser|ranger|raptor|hilux|triton|d-?max|navara|bt-?50|mu-?x|terra|palisade|explorer|santa fe|santafe|sorento|cx-?8|lux sa|transit|solati)/.test(cleanName)) {
    return { profileId: 'car_heavy_suv_pickup', motoSubtype: null };
  }
  if (/(xpander|veloz|avanza|innova|br-?v|stargazer|custin|carnival|sedona|carens|xl7|ertiga|carry)/.test(cleanName)) {
    return { profileId: 'car_mpv', motoSubtype: null };
  }
  if (/(xforce|cx-?5|cx-?3|cx-?30|yaris cross|corolla cross|creta|venue|tucson|seltos|sonet|sportage|territory|ecosport|cr-?v|hr-?v|outlander|forester|kicks|x-?trail|2008|3008|5008|jimny|glc|rx)/.test(cleanName)) {
    return { profileId: 'car_cuv_suv', motoSubtype: null };
  }
  if (/(civic|altis|camry|elantra|accord|mazda\s*3|mazda\s*6|k3|cerato|k5|optima|lux a|c-?class|c200|c300|e-?class|e200|e300|bmw\s*3|bmw\s*5|320i|330i|520i|530i)/.test(cleanName)) {
    return { profileId: 'car_sedan_mid', motoSubtype: null };
  }
  return { profileId: 'car_compact', motoSubtype: null };
}

export function calculateTirePressure({ profileId, loadId, usageId, customWeightKg }) {
  const profile = TIRE_PROFILES[profileId] || TIRE_PROFILES.moto_scooter_compact;
  const fallbackLoad = profile.vehicleType === 'Car' ? 'standard' : 'solo';
  const base = profile.loads[loadId] || profile.loads[fallbackLoad];
  const usage = USAGE_OPTIONS.find((u) => u.id === usageId) || USAGE_OPTIONS[1];

  // Tinh chỉnh nhẹ nếu người dùng nhập trọng lượng không tải thực tế khác nhiều so với mặc định phân khúc
  let weightDelta = 0;
  const parsedWeight = Number(customWeightKg);
  if (Number.isFinite(parsedWeight) && parsedWeight > 0) {
    const diff = parsedWeight - profile.defaultWeightKg;
    if (profile.vehicleType === 'Motorcycle') {
      // Mỗi +25kg xe máy tăng ~0.05 bar (giới hạn ±0.15 bar)
      weightDelta = Math.max(-0.1, Math.min(0.15, Math.round(diff / 25) * 0.05));
    } else {
      // Mỗi +250kg ô tô tăng ~0.05 bar (giới hạn ±0.2 bar)
      weightDelta = Math.max(-0.15, Math.min(0.2, Math.round(diff / 250) * 0.05));
    }
  }

  const minSafe = profile.vehicleType === 'Car' ? 2.0 : 1.85;
  const maxSafe = profile.vehicleType === 'Car' ? 3.2 : 2.9;

  const frontBar = roundBar(Math.max(minSafe, Math.min(maxSafe, base.front + usage.deltaFront + weightDelta)));
  const rearBar = roundBar(Math.max(minSafe, Math.min(maxSafe, base.rear + usage.deltaRear + weightDelta)));

  return {
    profile,
    frontBar,
    rearBar,
    frontPsi: barToPsi(frontBar),
    rearPsi: barToPsi(rearBar),
    usageNote: usage.note,
    weightAdjusted: weightDelta !== 0
  };
}

// ==========================================
// 2. DANH MỤC & CHU KỲ BẢO DƯỠNG CHUẨN
// ==========================================
export const MAINTENANCE_CATALOG = [
  {
    id: 'engine_oil',
    label: 'Thay nhớt động cơ',
    shortLabel: 'Nhớt máy',
    appliesTo: ['Motorcycle', 'Car'],
    intervals: { Motorcycle: 2000, Car: 5000 },
    motoIntervals: { underbone: 2000, scooter: 2500, manual_clutch: 2500 },
    presets: { Motorcycle: [1500, 2000, 2500, 3000], Car: [5000, 7500, 10000] },
    keywords: ['nhot may', 'dau may', 'nhot dong co', 'dau dong co', 'thay nhot', 'thay dau', 'motul', 'castrol', 'shell', 'mobil', 'idemat', 'liquimoly', 'liqui moly', 'repsol', 'nhot'],
    tip: 'Nhớt bán tổng hợp: 1.500–2.000 km; nhớt tổng hợp toàn phần (Repsol Racing, Motul 7100/300V...) hoặc xe ga đời mới: 2.500–3.000 km.'
  },
  {
    id: 'gear_oil',
    label: 'Thay nhớt láp (hộp số tay ga)',
    shortLabel: 'Nhớt láp',
    appliesTo: ['Motorcycle'],
    motoSubtypes: ['scooter'],
    intervals: { Motorcycle: 5000 },
    presets: { Motorcycle: [4000, 5000, 6000] },
    keywords: ['nhot lap', 'dau lap', 'hop so lap', 'lap'],
    tip: 'Nên thay mỗi 2 lần thay nhớt máy (~5.000 km) để bộ truyền động êm.'
  },
  {
    id: 'oil_filter',
    label: 'Thay lọc dầu động cơ',
    shortLabel: 'Lọc dầu',
    appliesTo: ['Car'],
    intervals: { Car: 10000 },
    keywords: ['loc dau', 'loc nhot', 'oil filter'],
    tip: 'Thường thay sau mỗi 2 lần thay dầu động cơ (10.000 km).'
  },
  {
    id: 'air_filter',
    label: 'Vệ sinh / thay lọc gió động cơ',
    shortLabel: 'Lọc gió',
    appliesTo: ['Motorcycle', 'Car'],
    intervals: { Motorcycle: 10000, Car: 20000 },
    keywords: ['loc gio', 'air filter', 'tam loc gio'],
    tip: 'Lọc gió sạch giúp xe bốc hơn và giảm tiêu hao nhiên liệu.'
  },
  {
    id: 'cabin_filter',
    label: 'Thay lọc gió điều hòa',
    shortLabel: 'Lọc gió ĐH',
    appliesTo: ['Car'],
    intervals: { Car: 20000 },
    keywords: ['loc gio dieu hoa', 'loc dieu hoa', 'loc may lanh', 'cabin filter'],
    tip: 'Giữ không khí trong khoang lái sạch và làm lạnh nhanh.'
  },
  {
    id: 'spark_plug',
    label: 'Kiểm tra / thay bugi',
    shortLabel: 'Bugi',
    appliesTo: ['Motorcycle', 'Car'],
    intervals: { Motorcycle: 12000, Car: 40000 },
    presets: { Motorcycle: [10000, 12000, 16000, 24000], Car: [30000, 40000, 60000] },
    keywords: ['bugi', 'bu gi', 'spark plug', 'ngk', 'denso', 'iridium'],
    tip: 'Bugi hãng khuyến nghị 10.000–16.000 km; bugi Iridium có thể chạy 20.000–25.000 km.'
  },
  {
    id: 'belt_cvt',
    label: 'Vệ sinh nồi / kiểm tra dây curoa',
    shortLabel: 'Nồi & Curoa',
    appliesTo: ['Motorcycle'],
    motoSubtypes: ['scooter'],
    intervals: { Motorcycle: 10000 },
    keywords: ['day curoa', 'curoa', 've sinh noi', 'lam noi', 'bi noi', 'bo ba cang'],
    tip: 'Vệ sinh nồi mỗi 8–10.000 km giúp hết rung đầu; thay dây curoa ở mốc ~20.000 km.'
  },
  {
    id: 'chain_sprocket',
    label: 'Bảo dưỡng / thay nhông sên dĩa',
    shortLabel: 'Nhông sên dĩa',
    appliesTo: ['Motorcycle'],
    motoSubtypes: ['underbone', 'manual_clutch'],
    intervals: { Motorcycle: 15000 },
    keywords: ['nhong sen', 'sen dia', 'xich', 'tang sen', 'bo nhong', 'nsd'],
    tip: 'Nên vệ sinh & tra dầu sên mỗi 500–1.000 km; thay cả bộ sau ~15.000 km.'
  },
  {
    id: 'tire_rotation',
    label: 'Đảo lốp & cân bằng động',
    shortLabel: 'Đảo lốp',
    appliesTo: ['Car'],
    intervals: { Car: 10000 },
    keywords: ['dao lop', 'can bang dong', 'can chinh thuoc lai', 'thuoc lai'],
    tip: 'Giúp 4 lốp mòn đều, tăng tuổi thọ lốp và giữ vô lăng ổn định.'
  },
  {
    id: 'brake_service',
    label: 'Kiểm tra má phanh & dầu phanh',
    shortLabel: 'Phanh / Thắng',
    appliesTo: ['Motorcycle', 'Car'],
    intervals: { Motorcycle: 10000, Car: 20000 },
    keywords: ['ma phanh', 'bo thang', 'dau phanh', 'dau thang', 'phanh', 'thang dia'],
    tip: 'Đảm bảo quãng đường phanh an toàn; thay dầu phanh mỗi 2 năm.'
  },
  {
    id: 'coolant',
    label: 'Thay nước làm mát',
    shortLabel: 'Nước làm mát',
    appliesTo: ['Motorcycle', 'Car'],
    intervals: { Motorcycle: 18000, Car: 40000 },
    keywords: ['nuoc lam mat', 'nuoc mat', 'ket nuoc', 'coolant'],
    tip: 'Ngăn quá nhiệt động cơ và chống ăn mòn két nước.'
  },
  {
    id: 'transmission_fluid',
    label: 'Thay dầu hộp số',
    shortLabel: 'Dầu hộp số',
    appliesTo: ['Car'],
    intervals: { Car: 40000 },
    keywords: ['dau hop so', 'nhot hop so', 'atf', 'cvt fluid'],
    tip: 'Giúp sang số mượt mà và kéo dài tuổi thọ hộp số.'
  },
  {
    id: 'tires',
    label: 'Kiểm tra / thay lốp xe',
    shortLabel: 'Lốp xe',
    appliesTo: ['Motorcycle', 'Car'],
    intervals: { Motorcycle: 18000, Car: 50000 },
    keywords: ['thay lop', 'thay vo', 'lop truoc', 'lop sau', 'vo xe', 'michelin', 'bridgestone', 'dunlop', 'irc'],
    tip: 'Kiểm tra độ sâu gai lốp và vết nứt hông lốp trước các chuyến đi dài.'
  },
  {
    id: 'battery',
    label: 'Kiểm tra / thay ắc quy',
    shortLabel: 'Ắc quy',
    appliesTo: ['Motorcycle', 'Car'],
    intervals: { Motorcycle: 20000, Car: 40000 },
    keywords: ['ac quy', 'acquy', 'binh dien', 'binh ac quy', 'thay binh', 'battery', 'gs gts', 'gs gtz'],
    tip: 'Tuổi thọ trung bình 2–3 năm, kiểm tra điện áp nếu đề máy yếu.'
  },
  {
    id: 'fuel_injector',
    label: 'Vệ sinh kim phun / buồng đốt',
    shortLabel: 'Kim phun & Buồng đốt',
    appliesTo: ['Motorcycle', 'Car'],
    intervals: { Motorcycle: 12000, Car: 20000 },
    presets: { Motorcycle: [8000, 10000, 12000, 15000], Car: [15000, 20000, 30000] },
    keywords: ['kim phun', 'buong dot', 'fuel cleaner', 'phu gia xang', 've sinh hong ga', 'hong ga', 'carbon cleaner', 'dialzter'],
    tip: 'Vệ sinh kim phun, họng ga & buồng đốt định kỳ giúp xe bốc, ổn định ga và tiết kiệm xăng.'
  },
  {
    id: 'clutch_service',
    label: 'Kiểm tra / thay bố nồi & lò xo nồi',
    shortLabel: 'Bộ côn / Bố nồi',
    appliesTo: ['Motorcycle'],
    motoSubtypes: ['underbone', 'manual_clutch'],
    intervals: { Motorcycle: 25000 },
    presets: { Motorcycle: [20000, 25000, 30000, 40000] },
    keywords: ['bo noi', 'lo xo noi', 'la bo', 'bo con', 'la con', 'la sat', 'thay con'],
    tip: 'Bố nồi & lò xo nồi tốt giúp bắt côn chắc, không trượt nồi khi tăng tốc.'
  },
  {
    id: 'bearing_steering',
    label: 'Kiểm tra vòng bi bánh & cổ phốt',
    shortLabel: 'Vòng bi & Cổ xe',
    appliesTo: ['Motorcycle', 'Car'],
    intervals: { Motorcycle: 15000, Car: 40000 },
    presets: { Motorcycle: [12000, 15000, 20000], Car: [30000, 40000, 50000] },
    keywords: ['vong bi', 'bac dan', 'co phốt', 'co phot', 'chen co', 'co xe', 'bi banh'],
    tip: 'Kiểm tra & bôi trơn vòng bi bánh, chén cổ giúp tay lái nhẹ, không đảo bánh hay khựng cổ.'
  },
  {
    id: 'suspension',
    label: 'Bảo dưỡng phuộc / giảm xóc',
    shortLabel: 'Phuộc / Giảm xóc',
    appliesTo: ['Motorcycle', 'Car'],
    intervals: { Motorcycle: 20000, Car: 50000 },
    presets: { Motorcycle: [15000, 20000, 30000], Car: [40000, 50000, 60000] },
    keywords: ['phuoc', 'giam xoc', 'dau phuoc', 'phot phuoc', 'ty phuoc'],
    tip: 'Kiểm tra xì dầu phốt phuộc và thay dầu phuộc giúp xe đầm chắc khi qua ổ gà.'
  }
];

export const ALLOWED_MAINTENANCE_IDS = MAINTENANCE_CATALOG.map((item) => item.id);

// ==========================================
// 3. DANH MỤC SỬA CHỮA / THAY THẾ / NÂNG CẤP (KHÔNG NHẮC KỲ ODO)
// ==========================================
export const REPAIR_CATALOG = [
  {
    id: 'electrical_ignition',
    label: 'Điện / Đánh lửa / Smartkey / Đèn',
    shortLabel: 'Điện & Smartkey',
    keywords: ['smartkey', 'fastlock', 'khoa thong minh', 'mobin', 'mo bin', 'ic ', 'sac ', 'den led', 'bong den', 'coi xe', 'day dien', 'cuon lua', 'role']
  },
  {
    id: 'fuel_system_repair',
    label: 'Bình xăng / Bơm xăng / Hệ thống nhiên liệu',
    shortLabel: 'Bình & Bơm xăng',
    keywords: ['binh xang', 'bom xang', 'loc xang', 'day xang', 'phao xang', 'nap binh xang']
  },
  {
    id: 'drivetrain_engine_repair',
    label: 'Sửa chữa Động cơ / Truyền động / Phốt',
    shortLabel: 'Động cơ & Phốt',
    keywords: ['phot lap', 'cot ben', 'bi con', 'cao su bo noi', 'truyen dong', 'lam may', 'supap', 'xupap', 'sen cam', 'tang cam', 'gioang', 'ron may']
  },
  {
    id: 'body_accessories',
    label: 'Dàn áo / Khung sườn / Phụ kiện khác',
    shortLabel: 'Dàn áo & Phụ kiện',
    keywords: ['dan ao', 'guong', 'kinh chieu hau', 'yen xe', 'baga', 'chong do', 'chan bun', 'tem xe', 'son xe', 'tay thang', 'bao tay']
  }
];

export const ALLOWED_REPAIR_IDS = REPAIR_CATALOG.map((item) => item.id);

// Các nhóm tổng hợp cho Sổ Bảo Dưỡng & Sửa Chữa (gom 100% chi phí Bảo dưỡng & Sửa chữa)
export const SERVICE_LEDGER_GROUPS = [
  {
    id: 'fluids',
    label: 'Nhớt, Lọc & Chất lỏng',
    itemIds: ['engine_oil', 'gear_oil', 'oil_filter', 'air_filter', 'cabin_filter', 'coolant', 'transmission_fluid']
  },
  {
    id: 'fuel_ignition',
    label: 'Kim phun, Bugi & Hệ thống xăng',
    itemIds: ['fuel_injector', 'spark_plug', 'fuel_system_repair']
  },
  {
    id: 'drivetrain',
    label: 'Truyền động, NSD, Côn & Động cơ',
    itemIds: ['chain_sprocket', 'belt_cvt', 'clutch_service', 'drivetrain_engine_repair']
  },
  {
    id: 'brakes_tires_chassis',
    label: 'Phanh, Lốp, Vòng bi & Phuộc',
    itemIds: ['brake_service', 'tires', 'tire_rotation', 'bearing_steering', 'suspension']
  },
  {
    id: 'electrical',
    label: 'Điện, Ắc quy & Smartkey',
    itemIds: ['battery', 'electrical_ignition']
  },
  {
    id: 'body_other',
    label: 'Dàn áo, Phụ kiện & Hạng mục khác',
    itemIds: ['body_accessories']
  }
];

export function getMaintenanceCatalogForVehicle(vehicle) {
  const type = vehicle?.type === 'Car' ? 'Car' : 'Motorcycle';
  const { motoSubtype } = detectVehicleProfile(vehicle);

  return MAINTENANCE_CATALOG.filter((item) => {
    if (!item.appliesTo.includes(type)) return false;
    if (type === 'Motorcycle' && item.motoSubtypes && motoSubtype) {
      return item.motoSubtypes.includes(motoSubtype);
    }
    return true;
  });
}

// Suy luận hạng mục bảo dưỡng từ ghi chú cũ (tương thích ngược cho bản ghi chưa có maintenanceItems)
export function inferMaintenanceItemsFromText(notes = '', category = '') {
  const clean = removeVietnameseTones(`${category} ${notes}`);
  if (!clean) return [];

  const matched = [];
  for (const item of MAINTENANCE_CATALOG) {
    // Tránh bắt nhầm "nhớt láp" thành "nhớt máy" nếu chỉ ghi đúng "thay nhớt láp"
    if (item.id === 'engine_oil') {
      const withoutGearOil = clean.replace(/nhot lap|dau lap|dau hop so|nhot hop so|dau phanh|dau thang/g, '');
      if (item.keywords.some((kw) => withoutGearOil.includes(kw))) {
        matched.push(item.id);
      }
      continue;
    }

    if (item.keywords.some((kw) => clean.includes(kw))) {
      matched.push(item.id);
    }
  }
  return matched;
}

export function inferRepairCategoriesFromText(notes = '', category = '') {
  const clean = removeVietnameseTones(`${category} ${notes}`);
  if (!clean) return [];

  const matched = [];
  for (const item of REPAIR_CATALOG) {
    if (item.keywords.some((kw) => clean.includes(kw))) {
      matched.push(item.id);
    }
  }
  return matched;
}

/**
 * Tổng hợp 100% lịch sử Bảo dưỡng & Sửa chữa theo nhóm hệ thống (không bỏ sót bất kỳ mục nào)
 */
export function buildServiceLedger(expenses = []) {
  const serviceExpenses = expenses
    .filter((exp) => exp.category === 'Bảo dưỡng' || exp.category === 'Sửa chữa')
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (Number(b.odometer) || 0) - (Number(a.odometer) || 0));

  const groupBuckets = SERVICE_LEDGER_GROUPS.map((g) => ({
    ...g,
    records: [],
    totalAmount: 0,
    lastDate: null,
    lastOdo: null
  }));

  const bucketById = new Map(groupBuckets.map((g) => [g.id, g]));

  for (const exp of serviceExpenses) {
    const explicitMaint = Array.isArray(exp.maintenanceItems) ? exp.maintenanceItems : [];
    const inferredMaint = inferMaintenanceItemsFromText(exp.notes, exp.category);
    const allMaint = Array.from(new Set([...explicitMaint, ...inferredMaint]));

    const explicitRepair = Array.isArray(exp.repairCategories) ? exp.repairCategories : [];
    const inferredRepair = inferRepairCategoriesFromText(exp.notes, exp.category);
    const allRepair = Array.from(new Set([...explicitRepair, ...inferredRepair]));

    const allItemIds = [...allMaint, ...allRepair];
    const customTags = Array.isArray(exp.customTags) ? exp.customTags : [];

    // Xác định tất cả các nhóm liên quan tới bản ghi này
    const matchedGroupIds = new Set();
    for (const group of SERVICE_LEDGER_GROUPS) {
      if (allItemIds.some((id) => group.itemIds.includes(id))) {
        matchedGroupIds.add(group.id);
      }
    }

    // Nếu bản ghi chưa khớp nhóm nào -> luôn đưa vào nhóm "Dàn áo, Phụ kiện & Hạng mục khác" để không bao giờ bị sót
    if (matchedGroupIds.size === 0) {
      matchedGroupIds.add('body_other');
    }

    const enrichedRecord = {
      ...exp,
      resolvedMaintenanceItems: allMaint,
      resolvedRepairCategories: allRepair,
      resolvedCustomTags: customTags
    };

    for (const gId of matchedGroupIds) {
      const bucket = bucketById.get(gId);
      if (!bucket) continue;
      bucket.records.push(enrichedRecord);
      bucket.totalAmount += Number(exp.amount) || 0;
      if (!bucket.lastDate || (exp.date && exp.date > bucket.lastDate)) {
        bucket.lastDate = exp.date || bucket.lastDate;
      }
      if (Number(exp.odometer) > 0 && (!bucket.lastOdo || Number(exp.odometer) > bucket.lastOdo)) {
        bucket.lastOdo = Number(exp.odometer);
      }
    }
  }

  return {
    totalRecords: serviceExpenses.length,
    totalAmount: serviceExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    groups: groupBuckets.filter((g) => g.records.length > 0)
  };
}

/**
 * Đánh giá trạng thái từng mốc bảo dưỡng theo ODO hiện tại & lịch sử chi phí
 */
export function evaluateMaintenanceSchedule(vehicle, currentOdo, expenses = [], customIntervals = {}) {
  const catalog = getMaintenanceCatalogForVehicle(vehicle);
  const type = vehicle?.type === 'Car' ? 'Car' : 'Motorcycle';
  const { motoSubtype } = detectVehicleProfile(vehicle);
  const odo = Number(currentOdo) || 0;

  // Sắp xếp chi phí mới nhất lên trước (ưu tiên ODO cao nhất, sau đó đến ngày gần nhất)
  const sortedExpenses = [...expenses].sort((a, b) => {
    const odoDiff = (Number(b.odometer) || 0) - (Number(a.odometer) || 0);
    if (odoDiff !== 0) return odoDiff;
    return (b.date || '').localeCompare(a.date || '');
  });

  const soonThresholdMin = type === 'Car' ? 1000 : 300;

  const items = catalog.map((item) => {
    const defaultIntervalKm =
      (type === 'Motorcycle' && motoSubtype && item.motoIntervals?.[motoSubtype]) ||
      item.intervals[type] ||
      5000;
    const customVal = Number(customIntervals?.[item.id]);
    const isCustomInterval = Number.isFinite(customVal) && customVal >= 500 && customVal <= 200000;
    const intervalKm = isCustomInterval ? Math.round(customVal) : defaultIntervalKm;

    // Tìm lần thực hiện gần nhất trong lịch sử chi phí (kết hợp thẻ đã gắn + suy luận từ khóa cho dữ liệu cũ)
    let lastRecord = null;
    for (const exp of sortedExpenses) {
      const explicitIds = Array.isArray(exp.maintenanceItems) ? exp.maintenanceItems : [];
      const hasExplicit = explicitIds.includes(item.id);
      const hasInferred = inferMaintenanceItemsFromText(exp.notes, exp.category).includes(item.id);
      if (hasExplicit || hasInferred) {
        lastRecord = exp;
        break;
      }
    }

    let status = 'unrecorded'; // 'overdue' | 'due_soon' | 'ok' | 'unrecorded'
    let nextOdo = intervalKm;
    let remainingKm = null;
    let progressPercent = 0;

    if (lastRecord && Number(lastRecord.odometer) > 0) {
      const lastOdo = Number(lastRecord.odometer);
      nextOdo = lastOdo + intervalKm;
      if (odo > 0) {
        remainingKm = nextOdo - odo;
        const usedKm = Math.max(0, odo - lastOdo);
        progressPercent = Math.min(100, Math.round((usedKm / intervalKm) * 100));

        const soonThreshold = Math.max(soonThresholdMin, Math.round(intervalKm * 0.15));
        if (remainingKm <= 0) {
          status = 'overdue';
        } else if (remainingKm <= soonThreshold) {
          status = 'due_soon';
        } else {
          status = 'ok';
        }
      } else {
        status = 'ok';
      }
    } else if (odo > 0) {
      // Chưa có lịch sử -> gợi ý theo bội số chu kỳ ODO kế tiếp
      nextOdo = Math.ceil(odo / intervalKm) * intervalKm;
      if (nextOdo === odo) nextOdo += intervalKm;
      remainingKm = nextOdo - odo;
      const cycleUsed = odo % intervalKm;
      progressPercent = Math.min(100, Math.round((cycleUsed / intervalKm) * 100));
      const soonThreshold = Math.max(soonThresholdMin, Math.round(intervalKm * 0.12));
      if (remainingKm <= soonThreshold) {
        status = 'due_soon';
      } else {
        status = 'unrecorded';
      }
    }

    return {
      ...item,
      intervalKm,
      defaultIntervalKm,
      isCustomInterval,
      presets: item.presets?.[type] || null,
      lastOdo: lastRecord?.odometer ? Number(lastRecord.odometer) : null,
      lastDate: lastRecord?.date || null,
      lastNotes: lastRecord?.notes || null,
      nextOdo,
      remainingKm,
      progressPercent,
      status
    };
  });

  const order = { overdue: 0, due_soon: 1, unrecorded: 2, ok: 3 };
  items.sort((a, b) => {
    if (order[a.status] !== order[b.status]) {
      return order[a.status] - order[b.status];
    }
    return (a.remainingKm ?? 999999) - (b.remainingKm ?? 999999);
  });

  return items;
}
