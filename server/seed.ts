import { db } from './db.ts';
import type {
  ForumTopicType,
  IssueCategory,
  IssuePriority,
  IssueStatus,
} from '../src/types/qalafix.ts';

interface SeedIssue {
  title: string;
  description: string;
  category: IssueCategory;
  status: IssueStatus;
  priority: IssuePriority;
  city: string;
  district: string;
  address: string;
  latitude: number;
  longitude: number;
  image_url: string;
  daysAgo: number;
  confirmations: number;
  historySteps: { status: IssueStatus; comment: string; offsetDays: number }[];
}

const PHOTOS = {
  // Roads (7)
  roadPothole: '/src/assets/images/issue_damaged_road_1795336765961.jpg',
  roadTrench: '/src/assets/images/road_sunken_asphalt_patch_1795339392062.jpg',
  roadRut: '/src/assets/images/road_rutting_bus_lane_1795339173955.jpg',
  roadBridge: '/src/assets/images/road_cracked_bridge_joint_1795339390994.jpg',
  roadFlood: '/src/assets/images/road_flooded_puddle_1795339174183.jpg',
  roadSpeedbump: '/src/assets/images/road_speedbump_cracked_1795339174125.jpg',
  roadGravel: '/src/assets/images/road_unpaved_gravel_1795339173870.jpg',

  // Lighting (6)
  lightFlicker: '/src/assets/images/issue_broken_streetlight_1795336765476.jpg',
  lightBoulevard: '/src/assets/images/light_park_lamps_off_1795339173948.jpg',
  lightAlley: '/src/assets/images/light_dark_alley_1795339173080.jpg',
  lightUnderpass: '/src/assets/images/light_underpass_dark_1795339174117.jpg',
  lightLeaning: '/src/assets/images/light_leaning_pole_1795339173230.jpg',
  lightArch: '/src/assets/images/light_dark_courtyard_arch_1795339393992.jpg',

  // Sidewalks (5)
  sidewalkRamp: '/src/assets/images/sidewalk_broken_ramp_1795339194411.jpg',
  sidewalkRoots: '/src/assets/images/sidewalk_tree_roots_1795339363024.jpg',
  sidewalkPavers: '/src/assets/images/issue_damaged_sidewalk_1795336765639.jpg',
  sidewalkTactile: '/src/assets/images/sidewalk_tactile_damaged_1795339364971.jpg',
  sidewalkMud: '/src/assets/images/sidewalk_muddy_path_1795339194793.jpg',

  // Cleanliness (6)
  cleanDumpster: '/src/assets/images/issue_overflowing_trash_1795336764977.jpg',
  cleanDebris: '/src/assets/images/clean_construction_debris_1795339194785.jpg',
  cleanLitter: '/src/assets/images/clean_park_litter_1795339195070.jpg',
  cleanYard: '/src/assets/images/clean_yard_waste_pile_1795339392347.jpg',
  cleanAryk: '/src/assets/images/clean_clogged_aryk_1795339194212.jpg',
  cleanBranches: '/src/assets/images/clean_fallen_branches_1795339362844.jpg',

  // Safety (5)
  safetyBarrier: '/src/assets/images/safety_damaged_barrier_1795339392043.jpg',
  safetySign: '/src/assets/images/safety_broken_sign_1795339363572.jpg',
  safetyManhole: '/src/assets/images/safety_open_manhole_1795339363042.jpg',
  safetyLight: '/src/assets/images/safety_traffic_light_off_1795339363932.jpg',
  safetyHazard: '/src/assets/images/issue_safety_hazard_1795336765997.jpg',

  // Public spaces (3)
  parkPlayground: '/src/assets/images/park_broken_playground_1795339362526.jpg',
  parkBench: '/src/assets/images/issue_park_bench_1795336765527.jpg',
  parkFountain: '/src/assets/images/park_dry_fountain_1795339363759.jpg',
};

const DEMO_ISSUES: SeedIssue[] = [
  // === 1. АЛМАЛИНСКИЙ РАЙОН ===
  {
    title: 'Глубокая выбоина на проспекте Абая',
    description: 'На крайней правой полосе проспекта Абая образовалась крупная выбоина асфальта диаметром около 1 метра. В час пик водители вынуждены резко перестраиваться.',
    category: 'roads',
    status: 'in_progress',
    priority: 'high',
    city: 'Алматы',
    district: 'Алмалинский',
    address: 'Проспект Абая, 85 (район ул. Манаса)',
    latitude: 43.2401,
    longitude: 76.9068,
    image_url: PHOTOS.roadPothole,
    daysAgo: 6,
    confirmations: 19,
    historySteps: [
      { status: 'detected', comment: 'Демонстрационная фиксация проблемы на участке', offsetDays: 6 },
      { status: 'under_review', comment: 'Тестовая проверка геопозиции и фотографии', offsetDays: 5 },
      { status: 'accepted', comment: 'Тестовое назначение в дорожный участок', offsetDays: 3 },
      { status: 'in_progress', comment: 'Подготовка асфальтобетонной смеси (демо-статус)', offsetDays: 1 },
    ],
  },
  {
    title: 'Деформированное пешеходное ограждение у перекрестка',
    description: 'Металлическое ограждение погнуто и наклонено к проезжей части, рядом просела ливневая решетка.',
    category: 'safety',
    status: 'detected',
    priority: 'critical',
    city: 'Алматы',
    district: 'Алмалинский',
    address: 'Проспект Абая — ул. Байтурсынова',
    latitude: 43.2403,
    longitude: 76.9278,
    image_url: PHOTOS.safetyBarrier,
    daysAgo: 1,
    confirmations: 16,
    historySteps: [
      { status: 'detected', comment: 'Обнаружено на перекрестке (демо-запись)', offsetDays: 1 },
    ],
  },
  {
    title: 'Переполненные мусорные контейнеры во дворе',
    description: 'Контейнерная площадка переполнена, пакеты с отходами складируются вокруг баков второй день.',
    category: 'cleanliness',
    status: 'resolved',
    priority: 'medium',
    city: 'Алматы',
    district: 'Алмалинский',
    address: 'Улица Толе би, 142',
    latitude: 43.2528,
    longitude: 76.9154,
    image_url: PHOTOS.cleanDumpster,
    daysAgo: 9,
    confirmations: 8,
    historySteps: [
      { status: 'detected', comment: 'Зафиксировано скопление ТБО (демо)', offsetDays: 9 },
      { status: 'under_review', comment: 'Подтверждено по фото (демо)', offsetDays: 8 },
      { status: 'accepted', comment: 'Включено в маршрут вывоза (демо)', offsetDays: 7 },
      { status: 'in_progress', comment: 'Направлен спецавтотранспорт (демо)', offsetDays: 6 },
      { status: 'resolved', comment: 'Контейнеры очищены, площадка убрана (тестовый статус)', offsetDays: 5 },
    ],
  },
  {
    title: 'Поврежденный съезд с тротуара у поликлиники',
    description: 'Бордюрный камень смещен, асфальтовый пандус частично разрушен.',
    category: 'sidewalks',
    status: 'resolved',
    priority: 'high',
    city: 'Алматы',
    district: 'Алмалинский',
    address: 'Улица Толе би, 74',
    latitude: 43.2533,
    longitude: 76.9348,
    image_url: PHOTOS.sidewalkRamp,
    daysAgo: 14,
    confirmations: 21,
    historySteps: [
      { status: 'detected', comment: 'Регистрация барьера для пешеходов (демо)', offsetDays: 14 },
      { status: 'under_review', comment: 'Приоритетный осмотр (демо)', offsetDays: 13 },
      { status: 'accepted', comment: 'Принято в работу (демо)', offsetDays: 11 },
      { status: 'in_progress', comment: 'Установка нового бордюра (демо)', offsetDays: 8 },
      { status: 'resolved', comment: 'Пандус и плитка восстановлены (тестовый статус)', offsetDays: 6 },
    ],
  },
  {
    title: 'Мерцающий светильник на Арбате',
    description: 'Фонарный столб возле пересечения с улицей Панфилова постоянно мигает и гаснет ночью.',
    category: 'lighting',
    status: 'resolved',
    priority: 'low',
    city: 'Алматы',
    district: 'Алмалинский',
    address: 'Улица Жибек Жолы, 98',
    latitude: 43.2618,
    longitude: 76.9412,
    image_url: PHOTOS.lightFlicker,
    daysAgo: 12,
    confirmations: 7,
    historySteps: [
      { status: 'detected', comment: 'Заявка на диагностику светильника (демо)', offsetDays: 12 },
      { status: 'under_review', comment: 'Принято на проверку (демо)', offsetDays: 11 },
      { status: 'accepted', comment: 'Передано в обслуживание (демо)', offsetDays: 9 },
      { status: 'in_progress', comment: 'Замена блока питания LED (демо)', offsetDays: 8 },
      { status: 'resolved', comment: 'Освещение восстановлено (тестовый статус)', offsetDays: 7 },
    ],
  },
  {
    title: 'Разрушенный асфальт на велодорожке по Абая',
    description: 'Корни деревьев приподняли покрытие велодорожки на участке протяженностью 15 метров.',
    category: 'sidewalks',
    status: 'in_progress',
    priority: 'medium',
    city: 'Алматы',
    district: 'Алмалинский',
    address: 'Проспект Абая, 52 (у ул. Желтоксан)',
    latitude: 43.2406,
    longitude: 76.9395,
    image_url: PHOTOS.sidewalkRoots,
    daysAgo: 8,
    confirmations: 15,
    historySteps: [
      { status: 'detected', comment: 'Зафиксировано велосипедистами (демо)', offsetDays: 8 },
      { status: 'under_review', comment: 'Проверка участка (демо)', offsetDays: 7 },
      { status: 'accepted', comment: 'Утверждено выравнивание покрытия (демо)', offsetDays: 5 },
      { status: 'in_progress', comment: 'Демонтаж деформированного слоя (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Поврежденный дорожный знак у школы',
    description: 'Знак «Пешеходный переход» развернут на 90 градусов и плохо читается со стороны потока машин.',
    category: 'safety',
    status: 'accepted',
    priority: 'high',
    city: 'Алматы',
    district: 'Алмалинский',
    address: 'Улица Толе би, 189',
    latitude: 43.2519,
    longitude: 76.8988,
    image_url: PHOTOS.safetySign,
    daysAgo: 4,
    confirmations: 18,
    historySteps: [
      { status: 'detected', comment: 'Сигнал о небезопасном переходе (демо)', offsetDays: 4 },
      { status: 'under_review', comment: 'Оценка критичности (демо)', offsetDays: 3 },
      { status: 'accepted', comment: 'Принято к выправлению стойки (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Яма на проспекте Сейфуллина у ул. Макатаева',
    description: 'Глубокая трещина и провал асфальта на перекрестке в правом ряду.',
    category: 'roads',
    status: 'under_review',
    priority: 'high',
    city: 'Алматы',
    district: 'Алмалинский',
    address: 'Проспект Сейфуллина, 458',
    latitude: 43.2654,
    longitude: 76.9334,
    image_url: PHOTOS.roadTrench,
    daysAgo: 3,
    confirmations: 11,
    historySteps: [
      { status: 'detected', comment: 'Регистрация дефекта дороги (демо)', offsetDays: 3 },
      { status: 'under_review', comment: 'Проверка фотоматериалов (демо)', offsetDays: 1 },
    ],
  },

  // === 2. БОСТАНДЫКСКИЙ РАЙОН ===
  {
    title: 'Не работает уличное освещение у пешеходного перехода',
    description: 'Три опоры уличного освещения вдоль пешеходной зоны отключены уже четвертый вечер подряд.',
    category: 'lighting',
    status: 'accepted',
    priority: 'high',
    city: 'Алматы',
    district: 'Бостандыкский',
    address: 'Улица Сатпаева, 30А',
    latitude: 43.2356,
    longitude: 76.9125,
    image_url: PHOTOS.lightBoulevard,
    daysAgo: 4,
    confirmations: 14,
    historySteps: [
      { status: 'detected', comment: 'Первичная регистрация (демо)', offsetDays: 4 },
      { status: 'under_review', comment: 'Проверка категории (демо)', offsetDays: 3 },
      { status: 'accepted', comment: 'Принято к диагностике линии (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Трещины и просадка асфальта возле Атакента',
    description: 'Образовалась колейность и проседание покрытия в зоне торможения общественного транспорта.',
    category: 'roads',
    status: 'under_review',
    priority: 'high',
    city: 'Алматы',
    district: 'Бостандыкский',
    address: 'Улица Тимирязева, 42 (Атакент)',
    latitude: 43.2264,
    longitude: 76.9061,
    image_url: PHOTOS.roadRut,
    daysAgo: 3,
    confirmations: 13,
    historySteps: [
      { status: 'detected', comment: 'Отмечено на карте (демо)', offsetDays: 3 },
      { status: 'under_review', comment: 'Оценка масштаба участка (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Отсутствует освещение на аллее вдоль Абая',
    description: 'На участке от ул. Ауэзова до ул. Гагарина вечером не горит ряд фонарей на тротуаре.',
    category: 'lighting',
    status: 'in_progress',
    priority: 'medium',
    city: 'Алматы',
    district: 'Бостандыкский',
    address: 'Проспект Абая, 115',
    latitude: 43.2398,
    longitude: 76.8982,
    image_url: PHOTOS.lightAlley,
    daysAgo: 7,
    confirmations: 15,
    historySteps: [
      { status: 'detected', comment: 'Сообщение о неисправности фонарей (демо)', offsetDays: 7 },
      { status: 'under_review', comment: 'Проверено на дубликаты (демо)', offsetDays: 6 },
      { status: 'accepted', comment: 'Назначена бригада (демо)', offsetDays: 4 },
      { status: 'in_progress', comment: 'Замена кабельного участка (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Разбитое покрытие детской площадки в Орбите',
    description: 'Резиновое покрытие в зоне качелей отслоилось и задирается, создавая риск падения детей.',
    category: 'public_spaces',
    status: 'under_review',
    priority: 'high',
    city: 'Алматы',
    district: 'Бостандыкский',
    address: 'Микрорайон Орбита-3, 18',
    latitude: 43.2014,
    longitude: 76.8855,
    image_url: PHOTOS.parkPlayground,
    daysAgo: 3,
    confirmations: 12,
    historySteps: [
      { status: 'detected', comment: 'Обращение жителей двора (демо)', offsetDays: 3 },
      { status: 'under_review', comment: 'Проверка фотографии (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Разрушение брусчатки на Розыбакиева',
    description: 'Часть брусчатки просела и шатается после подмыва водой у входа в сквер.',
    category: 'sidewalks',
    status: 'accepted',
    priority: 'medium',
    city: 'Алматы',
    district: 'Бостандыкский',
    address: 'Улица Розыбакиева, 247',
    latitude: 43.2082,
    longitude: 76.8924,
    image_url: PHOTOS.sidewalkPavers,
    daysAgo: 5,
    confirmations: 9,
    historySteps: [
      { status: 'detected', comment: 'Зафиксировано жителем (демо)', offsetDays: 5 },
      { status: 'under_review', comment: 'Подтверждено по фото (демо)', offsetDays: 4 },
      { status: 'accepted', comment: 'Поставлено в очередь ремонта (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Сломанная скамейка на набережной Есентай',
    description: 'На набережной реки Есентай повреждена металлическая урна и расшатаны крепления скамейки.',
    category: 'public_spaces',
    status: 'resolved',
    priority: 'low',
    city: 'Алматы',
    district: 'Бостандыкский',
    address: 'Набережная р. Есентай, ул. Сатпаева',
    latitude: 43.2361,
    longitude: 76.9195,
    image_url: PHOTOS.parkBench,
    daysAgo: 15,
    confirmations: 10,
    historySteps: [
      { status: 'detected', comment: 'Зафиксировано на прогулочной зоне (демо)', offsetDays: 15 },
      { status: 'under_review', comment: 'Проверка (демо)', offsetDays: 14 },
      { status: 'accepted', comment: 'Принято к восстановлению (демо)', offsetDays: 12 },
      { status: 'in_progress', comment: 'Ремонт креплений (демо)', offsetDays: 10 },
      { status: 'resolved', comment: 'Малые формы отремонтированы (тестовый статус)', offsetDays: 8 },
    ],
  },
  {
    title: 'Прорыв поливной трубы у проспекта Аль-Фараби',
    description: 'Размыта кромка пешеходного тротуара вдоль развязки с улицей Навои.',
    category: 'sidewalks',
    status: 'detected',
    priority: 'medium',
    city: 'Алматы',
    district: 'Бостандыкский',
    address: 'Проспект Аль-Фараби — ул. Навои',
    latitude: 43.2065,
    longitude: 76.8768,
    image_url: PHOTOS.sidewalkMud,
    daysAgo: 2,
    confirmations: 9,
    historySteps: [
      { status: 'detected', comment: 'Новое обращение (демо)', offsetDays: 2 },
    ],
  },

  // === 3. МЕДЕУСКИЙ РАЙОН ===
  {
    title: 'Разрушение тротуарной плитки на Назарбаева',
    description: 'Пешеходная дорожка просела после осадков, плитка расколота. Затруднен проход с колясками.',
    category: 'sidewalks',
    status: 'under_review',
    priority: 'medium',
    city: 'Алматы',
    district: 'Медеуский',
    address: 'Проспект Назарбаева, 130',
    latitude: 43.2498,
    longitude: 76.9465,
    image_url: PHOTOS.sidewalkTactile,
    daysAgo: 2,
    confirmations: 11,
    historySteps: [
      { status: 'detected', comment: 'Зафиксировано жителем (демо-запись)', offsetDays: 2 },
      { status: 'under_review', comment: 'На проверке модератором (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Сломана деревянная скамейка в сквере на Достык',
    description: 'В сквере у центральной аллеи повреждены деревянные рейки скамейки.',
    category: 'public_spaces',
    status: 'accepted',
    priority: 'low',
    city: 'Алматы',
    district: 'Медеуский',
    address: 'Проспект Достык, 91',
    latitude: 43.2419,
    longitude: 76.9562,
    image_url: PHOTOS.parkBench,
    daysAgo: 5,
    confirmations: 6,
    historySteps: [
      { status: 'detected', comment: 'Заявка создана (демо)', offsetDays: 5 },
      { status: 'under_review', comment: 'Проверка геоданных (демо)', offsetDays: 4 },
      { status: 'accepted', comment: 'Передано в план благоустройства (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Просевшая решетка ливневой канализации',
    description: 'Металлическая решетка ливневого приемника провалилась на 8 см ниже уровня дороги.',
    category: 'safety',
    status: 'in_progress',
    priority: 'critical',
    city: 'Алматы',
    district: 'Медеуский',
    address: 'Проспект Назарбаева, 187',
    latitude: 43.2368,
    longitude: 76.9472,
    image_url: PHOTOS.safetyManhole,
    daysAgo: 4,
    confirmations: 24,
    historySteps: [
      { status: 'detected', comment: 'Аварийный участок (демо)', offsetDays: 4 },
      { status: 'under_review', comment: 'Подтверждено по координатам (демо)', offsetDays: 4 },
      { status: 'accepted', comment: 'Срочное ограждение участка (демо)', offsetDays: 3 },
      { status: 'in_progress', comment: 'Укрепление горловины колодца (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Неисправный полив и сухой фонтан в мкр. Самал-2',
    description: 'Система капельного орошения повреждена вдоль пешеходной дорожки и чаши фонтана.',
    category: 'public_spaces',
    status: 'detected',
    priority: 'low',
    city: 'Алматы',
    district: 'Медеуский',
    address: 'Микрорайон Самал-2, 58',
    latitude: 43.2292,
    longitude: 76.9541,
    image_url: PHOTOS.parkFountain,
    daysAgo: 1,
    confirmations: 4,
    historySteps: [
      { status: 'detected', comment: 'Зарегистрировано на карте (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Повреждение асфальта в районе ВОАД — Толе би',
    description: 'Выбоины на съезде к развязке Восточной объездной автодороги.',
    category: 'roads',
    status: 'accepted',
    priority: 'high',
    city: 'Алматы',
    district: 'Медеуский',
    address: 'ВОАД — ул. Толе би',
    latitude: 43.2554,
    longitude: 76.9765,
    image_url: PHOTOS.roadBridge,
    daysAgo: 5,
    confirmations: 13,
    historySteps: [
      { status: 'detected', comment: 'Заявка водителей (демо)', offsetDays: 5 },
      { status: 'under_review', comment: 'Проверка координат (демо)', offsetDays: 4 },
      { status: 'accepted', comment: 'Включено в ремонтный план (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Темный пешеходный переход в мкр. Думан',
    description: 'Вечернее освещение вдоль пешеходного тоннеля и остановки отключено.',
    category: 'lighting',
    status: 'under_review',
    priority: 'high',
    city: 'Алматы',
    district: 'Медеуский',
    address: 'Мкр. Думан, ул. Хан-Тенгри, 12',
    latitude: 43.2588,
    longitude: 76.9964,
    image_url: PHOTOS.lightUnderpass,
    daysAgo: 3,
    confirmations: 8,
    historySteps: [
      { status: 'detected', comment: 'Обращение жителей мкр. Думан (демо)', offsetDays: 3 },
      { status: 'under_review', comment: 'Проверка участка (демо)', offsetDays: 1 },
    ],
  },

  // === 4. АУЭЗОВСКИЙ РАЙОН ===
  {
    title: 'Загрязнение прибордюрной полосы в Тастаке',
    description: 'Остатки строительного мусора и грунта вдоль проезжей части препятствуют стоку воды.',
    category: 'cleanliness',
    status: 'detected',
    priority: 'medium',
    city: 'Алматы',
    district: 'Ауэзовский',
    address: 'Проспект Абая, 155 (мкр. Тастак)',
    latitude: 43.2392,
    longitude: 76.8735,
    image_url: PHOTOS.cleanDebris,
    daysAgo: 2,
    confirmations: 5,
    historySteps: [
      { status: 'detected', comment: 'Зафиксировано пользователем (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Поврежденная контейнерная площадка на Жандосова',
    description: 'Сетчатый контейнер и урны переполнены, мусор разносит ветром.',
    category: 'cleanliness',
    status: 'under_review',
    priority: 'medium',
    city: 'Алматы',
    district: 'Ауэзовский',
    address: 'Улица Жандосова, 58',
    latitude: 43.2221,
    longitude: 76.8835,
    image_url: PHOTOS.cleanLitter,
    daysAgo: 3,
    confirmations: 10,
    historySteps: [
      { status: 'detected', comment: 'Отмечено на карте (демо)', offsetDays: 3 },
      { status: 'under_review', comment: 'Проверка адреса площадки (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Яма на пересечении проспекта Абая и ул. Саина',
    description: 'Разрушение верхнего слоя асфальта на съезде с развязки в сторону мкр. Аксай.',
    category: 'roads',
    status: 'in_progress',
    priority: 'high',
    city: 'Алматы',
    district: 'Ауэзовский',
    address: 'Проспект Абая — ул. Саина',
    latitude: 43.2345,
    longitude: 76.8492,
    image_url: PHOTOS.roadSpeedbump,
    daysAgo: 6,
    confirmations: 22,
    historySteps: [
      { status: 'detected', comment: 'Фиксация на развязке (демо)', offsetDays: 6 },
      { status: 'under_review', comment: 'Проверка фото (демо)', offsetDays: 5 },
      { status: 'accepted', comment: 'Принято к ремонту (демо)', offsetDays: 3 },
      { status: 'in_progress', comment: 'Вырезка карты асфальта (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Не горят фонари в парке Family',
    description: 'Центральная аллея парка со стороны улицы Улугбека остается без вечернего освещения.',
    category: 'lighting',
    status: 'accepted',
    priority: 'medium',
    city: 'Алматы',
    district: 'Ауэзовский',
    address: 'Улица Улугбека — пр. Алтынсарина (Family Park)',
    latitude: 43.2286,
    longitude: 76.8612,
    image_url: PHOTOS.lightArch,
    daysAgo: 4,
    confirmations: 14,
    historySteps: [
      { status: 'detected', comment: 'Обращение посетителей парка (демо)', offsetDays: 4 },
      { status: 'under_review', comment: 'Проверка линии (демо)', offsetDays: 3 },
      { status: 'accepted', comment: 'Назначена проверка шкафа освещения (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Разбитый тротуар в мкр. Мамыр-4',
    description: 'Плиты пешеходной дорожки у школы сместились и образуют ступеньки.',
    category: 'sidewalks',
    status: 'detected',
    priority: 'medium',
    city: 'Алматы',
    district: 'Ауэзовский',
    address: 'Мкр. Мамыр-4, ул. Шаляпина, 28',
    latitude: 43.2189,
    longitude: 76.8358,
    image_url: PHOTOS.sidewalkRoots,
    daysAgo: 2,
    confirmations: 9,
    historySteps: [
      { status: 'detected', comment: 'Регистрация участка у школы (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Сломанные лавочки в мкр. Аксай-2',
    description: 'Во дворе многоквартирных домов сломаны качели и повреждено покрытие детской зоны.',
    category: 'public_spaces',
    status: 'resolved',
    priority: 'low',
    city: 'Алматы',
    district: 'Ауэзовский',
    address: 'Мкр. Аксай-2, дом 19',
    latitude: 43.2298,
    longitude: 76.8384,
    image_url: PHOTOS.parkPlayground,
    daysAgo: 11,
    confirmations: 7,
    historySteps: [
      { status: 'detected', comment: 'Обращение жителей (демо)', offsetDays: 11 },
      { status: 'under_review', comment: 'Проверка (демо)', offsetDays: 10 },
      { status: 'accepted', comment: 'Взято в работу (демо)', offsetDays: 8 },
      { status: 'in_progress', comment: 'Замена брусков (демо)', offsetDays: 6 },
      { status: 'resolved', comment: 'Площадка восстановлена (тестовый статус)', offsetDays: 4 },
    ],
  },

  // === 5. ЖЕТЫСУСКИЙ РАЙОН ===
  {
    title: 'Выбоина на съезде с проспекта Райымбека',
    description: 'Глубокая яма в районе заезда на боковую полосу движения, скрывается под лужей.',
    category: 'roads',
    status: 'detected',
    priority: 'high',
    city: 'Алматы',
    district: 'Жетысуский',
    address: 'Проспект Райымбека, 212',
    latitude: 43.2712,
    longitude: 76.9122,
    image_url: PHOTOS.roadFlood,
    daysAgo: 2,
    confirmations: 14,
    historySteps: [
      { status: 'detected', comment: 'Первичное сообщение (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Поврежденный пешеходный переход на Рыскулова',
    description: 'Погнуто ограждение безопасности и стерта разметка на подходе к переходу.',
    category: 'safety',
    status: 'under_review',
    priority: 'critical',
    city: 'Алматы',
    district: 'Жетысуский',
    address: 'Проспект Рыскулова, 72',
    latitude: 43.2835,
    longitude: 76.9218,
    image_url: PHOTOS.safetyHazard,
    daysAgo: 3,
    confirmations: 17,
    historySteps: [
      { status: 'detected', comment: 'Сигнал о повреждении ограждения (демо)', offsetDays: 3 },
      { status: 'under_review', comment: 'Приоритетная проверка (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Засоренный арык и скопление мусора в Айнабулаке',
    description: 'Арычный лоток забит пластиком и сухими листьями возле жилого дома 45.',
    category: 'cleanliness',
    status: 'in_progress',
    priority: 'medium',
    city: 'Алматы',
    district: 'Жетысуский',
    address: 'Мкр. Айнабулак-2, 45',
    latitude: 43.3012,
    longitude: 76.9165,
    image_url: PHOTOS.cleanAryk,
    daysAgo: 5,
    confirmations: 11,
    historySteps: [
      { status: 'detected', comment: 'Зафиксировано жителями (демо)', offsetDays: 5 },
      { status: 'under_review', comment: 'Проверка фото (демо)', offsetDays: 4 },
      { status: 'accepted', comment: 'Включено в график очистки (демо)', offsetDays: 2 },
      { status: 'in_progress', comment: 'Прочистка арыка (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Наклоненная опора освещения на ул. Жансугурова',
    description: 'Металлическая опора уличного фонаря наклонилась у кромки тротуара.',
    category: 'lighting',
    status: 'accepted',
    priority: 'high',
    city: 'Алматы',
    district: 'Жетысуский',
    address: 'Улица Жансугурова, 176',
    latitude: 43.2914,
    longitude: 76.9352,
    image_url: PHOTOS.lightLeaning,
    daysAgo: 4,
    confirmations: 12,
    historySteps: [
      { status: 'detected', comment: 'Заявка об аварийной опоре (демо)', offsetDays: 4 },
      { status: 'under_review', comment: 'Проверка (демо)', offsetDays: 3 },
      { status: 'accepted', comment: 'Направлен электромонтер (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Разрушенный тротуар у мкр. Кулагер',
    description: 'Пешеходная дорожка вдоль канала требует замены плит и бордюра.',
    category: 'sidewalks',
    status: 'resolved',
    priority: 'medium',
    city: 'Алматы',
    district: 'Жетысуский',
    address: 'Мкр. Кулагер, ул. Серикова, 24',
    latitude: 43.2965,
    longitude: 76.9012,
    image_url: PHOTOS.sidewalkRamp,
    daysAgo: 13,
    confirmations: 9,
    historySteps: [
      { status: 'detected', comment: 'Первичная фиксация (демо)', offsetDays: 13 },
      { status: 'under_review', comment: 'Проверка (демо)', offsetDays: 12 },
      { status: 'accepted', comment: 'Принято (демо)', offsetDays: 10 },
      { status: 'in_progress', comment: 'Укладка нового покрытия (демо)', offsetDays: 8 },
      { status: 'resolved', comment: 'Тротуар выровнен (тестовый статус)', offsetDays: 6 },
    ],
  },

  // === 6. АЛАТАУСКИЙ РАЙОН ===
  {
    title: 'Проседание асфальта у комплекса Алматы Арена',
    description: 'На подъездной дороге со стороны ул. Момышулы образовалась глубокая волна и трещины асфальта.',
    category: 'roads',
    status: 'under_review',
    priority: 'high',
    city: 'Алматы',
    district: 'Алатауский',
    address: 'Мкр. Нуркент, 7 (Алматы Арена)',
    latitude: 43.2662,
    longitude: 76.8142,
    image_url: PHOTOS.roadTrench,
    daysAgo: 3,
    confirmations: 18,
    historySteps: [
      { status: 'detected', comment: 'Зафиксировано возле Алматы Арены (демо)', offsetDays: 3 },
      { status: 'under_review', comment: 'Оценка дорожного полотна (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Отсутствует освещение вдоль ул. Момышулы (север)',
    description: 'Вечером не горят фонари на участке от проспекта Рыскулова до мкр. Саялы.',
    category: 'lighting',
    status: 'detected',
    priority: 'high',
    city: 'Алматы',
    district: 'Алатауский',
    address: 'Улица Момышулы, мкр. Саялы',
    latitude: 43.2748,
    longitude: 76.8295,
    image_url: PHOTOS.lightBoulevard,
    daysAgo: 2,
    confirmations: 15,
    historySteps: [
      { status: 'detected', comment: 'Обращение жителей мкр. Саялы (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Разбитый тротуар в мкр. Акбулак',
    description: 'Пешеходный участок возле поликлиники размыт после дождей, отсутствует бордюр.',
    category: 'sidewalks',
    status: 'accepted',
    priority: 'medium',
    city: 'Алматы',
    district: 'Алатауский',
    address: 'Мкр. Акбулак, ул. Шуланова, 14',
    latitude: 43.2598,
    longitude: 76.8421,
    image_url: PHOTOS.sidewalkMud,
    daysAgo: 5,
    confirmations: 11,
    historySteps: [
      { status: 'detected', comment: 'Зафиксировано жителем (демо)', offsetDays: 5 },
      { status: 'under_review', comment: 'Проверка координат (демо)', offsetDays: 4 },
      { status: 'accepted', comment: 'Включено в план ремонта (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Скопление бытовых отходов в мкр. Шанырак-2',
    description: 'Пакеты и деревянные ящики складируются возле дворовой стены на краю улицы.',
    category: 'cleanliness',
    status: 'in_progress',
    priority: 'medium',
    city: 'Алматы',
    district: 'Алатауский',
    address: 'Мкр. Шанырак-2, ул. Жанкожа батыра',
    latitude: 43.2962,
    longitude: 76.8485,
    image_url: PHOTOS.cleanYard,
    daysAgo: 4,
    confirmations: 9,
    historySteps: [
      { status: 'detected', comment: 'Сигнал о скоплении ТБО (демо)', offsetDays: 4 },
      { status: 'under_review', comment: 'Проверка (демо)', offsetDays: 3 },
      { status: 'accepted', comment: 'Передано на вывоз (демо)', offsetDays: 2 },
      { status: 'in_progress', comment: 'Вывоз спецтехникой (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Поврежденное ограждение у школы в мкр. Дархан',
    description: 'Секция металлического пешеходного барьера погнута у нерегулируемого перехода.',
    category: 'safety',
    status: 'detected',
    priority: 'critical',
    city: 'Алматы',
    district: 'Алатауский',
    address: 'Мкр. Дархан, ул. Сабденова, 22',
    latitude: 43.2856,
    longitude: 76.8194,
    image_url: PHOTOS.safetyBarrier,
    daysAgo: 1,
    confirmations: 13,
    historySteps: [
      { status: 'detected', comment: 'Срочное сообщение у школы (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Поврежденные элементы сквера в мкр. Зердели',
    description: 'Требуется обновление фонтана и покраска малых архитектурных форм.',
    category: 'public_spaces',
    status: 'resolved',
    priority: 'low',
    city: 'Алматы',
    district: 'Алатауский',
    address: 'Мкр. Зердели, 1/12',
    latitude: 43.2812,
    longitude: 76.8375,
    image_url: PHOTOS.parkFountain,
    daysAgo: 10,
    confirmations: 6,
    historySteps: [
      { status: 'detected', comment: 'Заявка (демо)', offsetDays: 10 },
      { status: 'under_review', comment: 'Проверка (демо)', offsetDays: 9 },
      { status: 'accepted', comment: 'Принято (демо)', offsetDays: 8 },
      { status: 'in_progress', comment: 'Ремонт (демо)', offsetDays: 6 },
      { status: 'resolved', comment: 'Сквер обновлен (тестовый статус)', offsetDays: 4 },
    ],
  },

  // === 7. НАУРЫЗБАЙСКИЙ РАЙОН ===
  {
    title: 'Размытая грунтовая дорога в мкр. Шугыла',
    description: 'На подъезде к частному сектору образовались глубокие колеи и лужи после дождя.',
    category: 'roads',
    status: 'in_progress',
    priority: 'high',
    city: 'Алматы',
    district: 'Наурызбайский',
    address: 'Мкр. Шугыла, проспект Алатау, 15',
    latitude: 43.2042,
    longitude: 76.8095,
    image_url: PHOTOS.roadGravel,
    daysAgo: 5,
    confirmations: 16,
    historySteps: [
      { status: 'detected', comment: 'Зафиксировано жителями Шугылы (демо)', offsetDays: 5 },
      { status: 'under_review', comment: 'Проверка (демо)', offsetDays: 4 },
      { status: 'accepted', comment: 'Включено в ремонт (демо)', offsetDays: 2 },
      { status: 'in_progress', comment: 'Подсыпка и грейдирование (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Нет освещения на остановке мкр. Калкаман-2',
    description: 'Уличный фонарь во дворе и на подходе к остановке не включается более недели.',
    category: 'lighting',
    status: 'under_review',
    priority: 'high',
    city: 'Алматы',
    district: 'Наурызбайский',
    address: 'Мкр. Калкаман-2, ул. Ашимова, 82',
    latitude: 43.2175,
    longitude: 76.8178,
    image_url: PHOTOS.lightAlley,
    daysAgo: 3,
    confirmations: 11,
    historySteps: [
      { status: 'detected', comment: 'Регистрация темной остановки (демо)', offsetDays: 3 },
      { status: 'under_review', comment: 'Проверка заявки (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Разрушение тактильной плитки у больницы №1 в Калкамане',
    description: 'Желтая тактильная плитка и бордюры раскрошились вдоль подхода к переходу.',
    category: 'sidewalks',
    status: 'accepted',
    priority: 'high',
    city: 'Алматы',
    district: 'Наурызбайский',
    address: 'Мкр. Калкаман, ул. Ашимова, 2',
    latitude: 43.2248,
    longitude: 76.8142,
    image_url: PHOTOS.sidewalkTactile,
    daysAgo: 6,
    confirmations: 14,
    historySteps: [
      { status: 'detected', comment: 'Обращение пациентов и жителей (демо)', offsetDays: 6 },
      { status: 'under_review', comment: 'Проверка фото (демо)', offsetDays: 5 },
      { status: 'accepted', comment: 'Принято к ремонту (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Упавшие ветки после ветра в мкр. Таусамалы',
    description: 'Обломанные ветви перекрывают часть пешеходного прохода и парковочного кармана.',
    category: 'cleanliness',
    status: 'detected',
    priority: 'medium',
    city: 'Алматы',
    district: 'Наурызбайский',
    address: 'Мкр. Таусамалы, ул. Кунаева, 44',
    latitude: 43.1868,
    longitude: 76.8124,
    image_url: PHOTOS.cleanBranches,
    daysAgo: 1,
    confirmations: 6,
    historySteps: [
      { status: 'detected', comment: 'Новая запись (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Открытый колодец в мкр. Акжар',
    description: 'Повреждена бетонная крышка смотрового колодца возле проезжей части.',
    category: 'safety',
    status: 'under_review',
    priority: 'critical',
    city: 'Алматы',
    district: 'Наурызбайский',
    address: 'Мкр. Акжар, ул. Даулеткерея, 18',
    latitude: 43.1945,
    longitude: 76.8265,
    image_url: PHOTOS.safetyManhole,
    daysAgo: 2,
    confirmations: 15,
    historySteps: [
      { status: 'detected', comment: 'Сигнал об опасном участке (демо)', offsetDays: 2 },
      { status: 'under_review', comment: 'На проверке (демо)', offsetDays: 1 },
    ],
  },

  // === 8. ТУРКСИБСКИЙ РАЙОН ===
  {
    title: 'Колейность и ямы на проспекте Суюнбая в районе ВАЗа',
    description: 'Разрушение правой автобусной полосы затрудняет движение пассажирского транспорта.',
    category: 'roads',
    status: 'accepted',
    priority: 'high',
    city: 'Алматы',
    district: 'Турксибский',
    address: 'Проспект Суюнбая, 265',
    latitude: 43.3145,
    longitude: 76.9612,
    image_url: PHOTOS.roadRut,
    daysAgo: 5,
    confirmations: 17,
    historySteps: [
      { status: 'detected', comment: 'Фиксация на магистрали (демо)', offsetDays: 5 },
      { status: 'under_review', comment: 'Проверка координат (демо)', offsetDays: 4 },
      { status: 'accepted', comment: 'Передано дорожной службе (демо)', offsetDays: 2 },
    ],
  },
  {
    title: 'Повреждена опора освещения по ул. Майлина к аэропорту',
    description: 'Стойка уличного фонаря наклонилась и требует срочного укрепления основания.',
    category: 'lighting',
    status: 'in_progress',
    priority: 'high',
    city: 'Алматы',
    district: 'Турксибский',
    address: 'Улица Майлина, 79',
    latitude: 43.3368,
    longitude: 76.9942,
    image_url: PHOTOS.lightLeaning,
    daysAgo: 6,
    confirmations: 14,
    historySteps: [
      { status: 'detected', comment: 'Сообщение об опоре освещения (демо)', offsetDays: 6 },
      { status: 'under_review', comment: 'Проверка (демо)', offsetDays: 5 },
      { status: 'accepted', comment: 'Принято (демо)', offsetDays: 3 },
      { status: 'in_progress', comment: 'Монтажные работы (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Поврежденный тротуар у вокзала Алматы-1',
    description: 'Потрескавшаяся плитка и просевшие бордюры на подходе к привокзальной площади.',
    category: 'sidewalks',
    status: 'under_review',
    priority: 'medium',
    city: 'Алматы',
    district: 'Турксибский',
    address: 'Улица Станкевича, 2 (Алматы-1)',
    latitude: 43.3412,
    longitude: 76.9498,
    image_url: PHOTOS.sidewalkPavers,
    daysAgo: 3,
    confirmations: 12,
    historySteps: [
      { status: 'detected', comment: 'Зафиксировано пассажирами (демо)', offsetDays: 3 },
      { status: 'under_review', comment: 'Проверка фото (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Стихийный мусор в мкр. Жулдыз-1',
    description: 'Контейнеры переполнены, рядом скопился крупногабаритный бытовой мусор.',
    category: 'cleanliness',
    status: 'resolved',
    priority: 'medium',
    city: 'Алматы',
    district: 'Турксибский',
    address: 'Мкр. Жулдыз-1, 14',
    latitude: 43.3292,
    longitude: 76.9825,
    image_url: PHOTOS.cleanDumpster,
    daysAgo: 9,
    confirmations: 8,
    historySteps: [
      { status: 'detected', comment: 'Обращение жителей (демо)', offsetDays: 9 },
      { status: 'under_review', comment: 'Проверка (демо)', offsetDays: 8 },
      { status: 'accepted', comment: 'Поставлено в маршрут (демо)', offsetDays: 7 },
      { status: 'in_progress', comment: 'Уборка (демо)', offsetDays: 6 },
      { status: 'resolved', comment: 'Площадка очищена (тестовый статус)', offsetDays: 5 },
    ],
  },
  {
    title: 'Не работает светофор на ул. Шолохова — Сейфуллина',
    description: 'Секция светофора обесточена и повреждена проводка на перекрестке.',
    category: 'safety',
    status: 'detected',
    priority: 'critical',
    city: 'Алматы',
    district: 'Турксибский',
    address: 'Улица Шолохова — ул. Сейфуллина',
    latitude: 43.3254,
    longitude: 76.9482,
    image_url: PHOTOS.safetyLight,
    daysAgo: 1,
    confirmations: 15,
    historySteps: [
      { status: 'detected', comment: 'Срочный сигнал (демо)', offsetDays: 1 },
    ],
  },
  {
    title: 'Поврежденная скамейка в роще Баума',
    description: 'На входной аллее со стороны ул. Сейфуллина сломана деревянная скамейка.',
    category: 'public_spaces',
    status: 'accepted',
    priority: 'low',
    city: 'Алматы',
    district: 'Турксибский',
    address: 'Роща Баума, вход со стороны пр. Сейфуллина',
    latitude: 43.3088,
    longitude: 76.9458,
    image_url: PHOTOS.parkBench,
    daysAgo: 4,
    confirmations: 7,
    historySteps: [
      { status: 'detected', comment: 'Запись от посетителей парка (демо)', offsetDays: 4 },
      { status: 'under_review', comment: 'Проверка (демо)', offsetDays: 3 },
      { status: 'accepted', comment: 'Взято в план ремонта (демо)', offsetDays: 1 },
    ],
  },
];

function formatSqliteDateOffset(daysAgo: number): string {
  const date = new Date(Date.now() - daysAgo * 86400 * 1000);
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export function seedDemoDataIfEmpty(): void {
  const demoCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM issues WHERE demo_flag = 1')
    .get() as { cnt: number };

  const distinctImagesRow = db
    .prepare(
      `SELECT COUNT(DISTINCT ii.image_url) as cnt
       FROM issue_images ii
       JOIN issues i ON i.id = ii.issue_id
       WHERE i.demo_flag = 1`
    )
    .get() as { cnt: number };

  // Upgrade earlier seed versions when issue count or photo diversity increases while preserving real user records
  if (demoCountRow.cnt >= DEMO_ISSUES.length && distinctImagesRow.cnt >= 25) return;

  const insertDemoAuthor = db.prepare(`
    INSERT OR IGNORE INTO users (name, email, password_hash, role, created_at)
    VALUES (?, ?, ?, 'citizen', datetime('now', '-30 days'))
  `);
  insertDemoAuthor.run('Айгерим (Демо-житель)', 'demo-author@qalafix.local', 'DISABLED_DEMO_ACCOUNT');

  const demoUser = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get('demo-author@qalafix.local') as { id: number };

  const insertSecondDemoAuthor = db.prepare(`
    INSERT OR IGNORE INTO users (name, email, password_hash, role, created_at)
    VALUES (?, ?, ?, 'citizen', datetime('now', '-25 days'))
  `);
  insertSecondDemoAuthor.run('Данияр К. (Демо)', 'daniyar-demo@qalafix.local', 'DISABLED_DEMO_ACCOUNT');
  const secondDemoUser = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get('daniyar-demo@qalafix.local') as { id: number };

  const insertIssue = db.prepare(`
    INSERT INTO issues (
      title, description, category, status, priority, city, district, address,
      latitude, longitude, user_id, source_type, demo_flag, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo', 1, ?, ?)
  `);

  const insertImage = db.prepare(`
    INSERT INTO issue_images (issue_id, image_url, image_type, created_at)
    VALUES (?, ?, 'initial', ?)
  `);

  const insertHistory = db.prepare(`
    INSERT INTO issue_status_history (issue_id, previous_status, new_status, comment, changed_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertConfirmation = db.prepare(`
    INSERT OR IGNORE INTO issue_confirmations (issue_id, user_id, created_at)
    VALUES (?, ?, ?)
  `);

  const insertComment = db.prepare(`
    INSERT INTO comments (issue_id, user_id, text, created_at)
    VALUES (?, ?, ?, ?)
  `);

  const seedTx = db.transaction(() => {
    // Clear only old demo rows if upgrading from previous seed count
    if (demoCountRow.cnt > 0) {
      db.prepare('DELETE FROM issues WHERE demo_flag = 1').run();
    }

    DEMO_ISSUES.forEach((item, index) => {
      const createdAt = formatSqliteDateOffset(item.daysAgo);
      const lastStep = item.historySteps[item.historySteps.length - 1];
      const updatedAt = formatSqliteDateOffset(lastStep ? lastStep.offsetDays : item.daysAgo);
      const authorId = index % 2 === 0 ? demoUser.id : secondDemoUser.id;

      const res = insertIssue.run(
        item.title,
        item.description,
        item.category,
        item.status,
        item.priority,
        item.city,
        item.district,
        item.address,
        item.latitude,
        item.longitude,
        authorId,
        createdAt,
        updatedAt
      );
      const issueId = Number(res.lastInsertRowid);

      insertImage.run(issueId, item.image_url, createdAt);

      let prevStatus: string | null = null;
      for (const step of item.historySteps) {
        insertHistory.run(
          issueId,
          prevStatus,
          step.status,
          step.comment,
          authorId,
          formatSqliteDateOffset(step.offsetDays)
        );
        prevStatus = step.status;
      }

      if (item.confirmations > 0) {
        insertConfirmation.run(issueId, demoUser.id, createdAt);
        if (item.confirmations > 5) {
          insertConfirmation.run(issueId, secondDemoUser.id, createdAt);
        }
      }

      if (index < 8) {
        insertComment.run(
          issueId,
          secondDemoUser.id,
          'Подтверждаю актуальность участка — проблема заметна на месте.',
          updatedAt
        );
      }
    });
  });

  seedTx();
}

interface SeedForumPost {
  title: string;
  content: string;
  topic_type: ForumTopicType;
  district: string;
  authorIndex: number;
  daysAgo: number;
  pinned?: boolean;
  matchIssueKeyword?: string;
  likesCount: number;
  replies: { authorIndex: number; content: string; hoursAfterPost: number }[];
}

const DEMO_FORUM_POSTS: SeedForumPost[] = [
  {
    title: 'Постоянные провалы асфальта после ремонта теплосетей на Абая и Сатпаева',
    content:
      'Каждый год одно и то же: осенью вскрывают участок дороги, засыпают щебнем, а к весне заплатка проседает на 10–15 сантиметров. Машины объезжают ямы, создаются аварийные ситуации и пробки. Кто-нибудь знает, можно ли требовать гарантийный ремонт от подрядчиков, а не просто ждать нового тендера?',
    topic_type: 'complaint',
    district: 'Алмалинский',
    authorIndex: 0,
    daysAgo: 1,
    pinned: true,
    matchIssueKeyword: 'Абая',
    likesCount: 4,
    replies: [
      {
        authorIndex: 1,
        content:
          'Полностью поддерживаю! На пересечении Абая и Манаса правый ряд уже месяц объезжают все автобусы. Если приложить фото с фиксацией проседания и датой, статус быстрее переводят в работу.',
        hoursAfterPost: 3,
      },
      {
        authorIndex: 2,
        content:
          'По правилам благоустройства у подрядчика после земляных работ должна быть гарантия минимум 2 года. Главное — привязывать жалобу прямо к карточке на карте, чтобы были массовые подтверждения.',
        hoursAfterPost: 7,
      },
      {
        authorIndex: 3,
        content:
          'Вчера тоже там проезжал — колесо чуть не оставил в люке, который теперь торчит над просевшим асфальтом. Поддержал тему.',
        hoursAfterPost: 11,
      },
    ],
  },
  {
    title: 'Вечером во дворах Орбиты-3 и вдоль Мустафина совсем не горят фонари',
    content:
      'Уже вторую неделю возвращаюсь с работы после 19:00, и весь проход от остановки до дворов в полной темноте. Дети идут со второй смены из школы с фонариками на телефонах. Куда лучше писать кроме 109, чтобы быстрее заменили светильники?',
    topic_type: 'complaint',
    district: 'Бостандыкский',
    authorIndex: 2,
    daysAgo: 2,
    matchIssueKeyword: 'Орбит',
    likesCount: 4,
    replies: [
      {
        authorIndex: 4,
        content:
          'В Орбите-2 была та же история в прошлом месяце. Мы с соседями отметили 3 точки на карте и подали коллективное обращение в акимат Бостандыкского района — за 5 дней заменили кабель.',
        hoursAfterPost: 4,
      },
      {
        authorIndex: 0,
        content:
          'Обязательно сфотографируйте опору при дневном свете или вечером, если на столбе есть инвентарный номер — электрикам намного проще найти нужную линию.',
        hoursAfterPost: 9,
      },
    ],
  },
  {
    title: 'Предлагаю сделать единую карту опасных переходов возле школ перед зимой',
    content:
      'Скоро гололед, а у многих школ стерта разметка, нет нормальных лежачих полицейских и не работают фонари прямо над зеброй. Давайте соберем в этой теме конкретные адреса по всем 8 районам Алматы, где детям реально страшно переходить дорогу.',
    topic_type: 'proposal',
    district: 'Весь Алматы',
    authorIndex: 3,
    daysAgo: 3,
    pinned: true,
    likesCount: 5,
    replies: [
      {
        authorIndex: 1,
        content:
          'Отличная идея! Добавляю в список: переход возле школы на ул. Шаляпина (Мамыр-4) — там машины летят с Саина, а освещение над зеброй тусклое.',
        hoursAfterPost: 5,
      },
      {
        authorIndex: 4,
        content:
          'По Жетысускому району: ул. Серикова в Кулагере и выезд с Айнабулака-2. Там еще и арык переливается на пешеходную дорожку в дождь.',
        hoursAfterPost: 12,
      },
      {
        authorIndex: 2,
        content:
          'В Медеуском районе на пересечении Казыбек би и Зенкова тоже нужна яркая подсветка знака перехода, ветки деревьев закрывают обзор водителям.',
        hoursAfterPost: 18,
      },
    ],
  },
  {
    title: 'Что происходит с вывозом мусора и арыками в частном секторе Алатауского района?',
    content:
      'В мкр. Шанырак и Саялы контейнеры вывозят с перебоями, а после сильного дождя весь пластик смывает прямо в арыки. Кто сталкивался в последние дни — у вас уже наладили график или тоже задержка на 2–3 дня?',
    topic_type: 'question',
    district: 'Алатауский',
    authorIndex: 4,
    daysAgo: 4,
    likesCount: 3,
    replies: [
      {
        authorIndex: 1,
        content:
          'У нас на улице Момышулы вывезли вчера утром, но баков явно не хватает на количество домов. Нужна еще одна контейнерная площадка.',
        hoursAfterPost: 6,
      },
      {
        authorIndex: 3,
        content:
          'Заметил, что когда жители прикладывают фото переполненного бака с точным временем, подрядчик приезжает в тот же вечер.',
        hoursAfterPost: 14,
      },
    ],
  },
  {
    title: 'Обсудим качество новых пандусов и тактильной плитки на Достык и Назарбаева',
    content:
      'Заметил, что на многих обновленных перекрестках в центре тактильную плитку уложили слишком близко к бордюру или она откололась за один сезон. С детской коляской тоже проехать стало сложнее из-за высокого перепада. Как вы оцениваете удобство тротуаров в вашем районе?',
    topic_type: 'discussion',
    district: 'Медеуский',
    authorIndex: 1,
    daysAgo: 5,
    matchIssueKeyword: 'Назарбаева',
    likesCount: 4,
    replies: [
      {
        authorIndex: 0,
        content:
          'На Толе би и Панфилова сделали хорошо — плавный спуск в ноль с асфальтом. А вот чуть выше, ближе к Тимирязева, бордюр оставили 6–7 см, коляска упирается.',
        hoursAfterPost: 8,
      },
      {
        authorIndex: 2,
        content:
          'Согласна! Хорошо бы принимать работы с участием мам с колясками и людей с ограниченной мобильностью до подписания акта.',
        hoursAfterPost: 15,
      },
    ],
  },
  {
    title: 'Грязь и отсутствие тротуара вдоль новых ЖК в Наурызбайском районе',
    content:
      'Дома в мкр. Шугыла и вдоль проспекта Алатау заселили, а нормальных пешеходных дорожек до остановки до сих пор нет. Люди идут по обочине проезжей части или по раскисшей глине. Накипело — сколько можно обещать благоустройство только на рендерах?',
    topic_type: 'complaint',
    district: 'Наурызбайский',
    authorIndex: 4,
    daysAgo: 2,
    matchIssueKeyword: 'Шугыла',
    likesCount: 5,
    replies: [
      {
        authorIndex: 2,
        content:
          'В Калкамане аналогичная ситуация — к поликлинике и остановке не пройти в чистой обуви после дождя. Очень нужен хотя бы временный асфальтированный тротуар.',
        hoursAfterPost: 4,
      },
    ],
  },
  {
    title: 'Положительный пример: за 4 дня восстановили детскую площадку и скамейки в Аксае',
    content:
      'Хочется поделиться не только жалобой, но и хорошим результатом. На прошлой неделе отметили сломанные качели и скамейки во дворе Аксай-2 — соседи подтвердили заявку, статус быстро перешел в работу, и бригада заменила крепления и доски. Значит, когда жители активны, все реально работает!',
    topic_type: 'discussion',
    district: 'Ауэзовский',
    authorIndex: 3,
    daysAgo: 6,
    matchIssueKeyword: 'Аксай',
    likesCount: 5,
    replies: [
      {
        authorIndex: 0,
        content:
          'Круто видеть реальные решенные кейсы! Это мотивирует не проходить мимо, а фиксировать проблемы во дворе.',
        hoursAfterPost: 5,
      },
    ],
  },
  {
    title: 'Сильный шум и пыль от ночных дорожных работ на проспекте Суюнбая',
    content:
      'С одной стороны хорошо, что дорогу наконец чинят, но фреза работает в 2 часа ночи прямо под окнами жилых домов. Может кто подскажет, в какое время по нормативам разрешены такие работы в Турксибском районе?',
    topic_type: 'question',
    district: 'Турксибский',
    authorIndex: 1,
    daysAgo: 3,
    likesCount: 3,
    replies: [
      {
        authorIndex: 4,
        content:
          'По закону о тишине шумные работы в жилой зоне запрещены с 22:00 до 09:00, кроме аварийных ситуаций (прорыв труб и т.п.). При плановом ремонте можно фиксировать видео и отправлять жалобу.',
        hoursAfterPost: 3,
      },
    ],
  },
];

export function seedForumIfEmpty(): void {
  const existingCount = db
    .prepare('SELECT COUNT(*) as cnt FROM forum_posts')
    .get() as { cnt: number };

  if (existingCount.cnt > 0) return;

  const insertAuthor = db.prepare(`
    INSERT OR IGNORE INTO users (name, email, password_hash, role, created_at)
    VALUES (?, ?, ?, 'citizen', datetime('now', '-20 days'))
  `);

  const demoResidents = [
    { name: 'Айгерим (Алмалы)', email: 'demo-author@qalafix.local' },
    { name: 'Данияр К. (Бостандык)', email: 'daniyar-demo@qalafix.local' },
    { name: 'Мадина С. (Орбита)', email: 'madina-demo@qalafix.local' },
    { name: 'Тимур Б. (Медеу)', email: 'timur-demo@qalafix.local' },
    { name: 'Ерлан А. (Аксай)', email: 'erlan-demo@qalafix.local' },
  ];

  const userIds: number[] = [];
  for (const res of demoResidents) {
    insertAuthor.run(res.name, res.email, 'DISABLED_DEMO_ACCOUNT');
    const row = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(res.email) as { id: number };
    userIds.push(row.id);
  }

  const findIssueStmt = db.prepare(
    'SELECT id FROM issues WHERE address LIKE ? OR title LIKE ? LIMIT 1'
  );
  const insertPost = db.prepare(`
    INSERT INTO forum_posts (
      title, content, topic_type, district, related_issue_id,
      user_id, demo_flag, pinned, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);
  const insertReply = db.prepare(`
    INSERT INTO forum_replies (post_id, user_id, content, created_at)
    VALUES (?, ?, ?, ?)
  `);
  const insertLike = db.prepare(`
    INSERT OR IGNORE INTO forum_likes (post_id, user_id, created_at)
    VALUES (?, ?, ?)
  `);

  const forumTx = db.transaction(() => {
    for (const post of DEMO_FORUM_POSTS) {
      let relatedIssueId: number | null = null;
      if (post.matchIssueKeyword) {
        const found = findIssueStmt.get(
          `%${post.matchIssueKeyword}%`,
          `%${post.matchIssueKeyword}%`
        ) as { id: number } | undefined;
        if (found) relatedIssueId = found.id;
      }

      const createdAt = formatSqliteDateOffset(post.daysAgo);
      const lastReplyHours =
        post.replies.length > 0
          ? post.replies[post.replies.length - 1].hoursAfterPost
          : 0;
      const updatedDate = new Date(
        Date.now() - post.daysAgo * 86400 * 1000 + lastReplyHours * 3600 * 1000
      );
      const updatedAt = updatedDate.toISOString().slice(0, 19).replace('T', ' ');

      const authorId = userIds[post.authorIndex % userIds.length];
      const res = insertPost.run(
        post.title,
        post.content,
        post.topic_type,
        post.district,
        relatedIssueId,
        authorId,
        post.pinned ? 1 : 0,
        createdAt,
        updatedAt
      );
      const postId = Number(res.lastInsertRowid);

      for (const reply of post.replies) {
        const replyDate = new Date(
          Date.now() - post.daysAgo * 86400 * 1000 + reply.hoursAfterPost * 3600 * 1000
        );
        const replyAt = replyDate.toISOString().slice(0, 19).replace('T', ' ');
        const replyUserId = userIds[reply.authorIndex % userIds.length];
        insertReply.run(postId, replyUserId, reply.content, replyAt);
      }

      const maxLikes = Math.min(post.likesCount, userIds.length);
      for (let i = 0; i < maxLikes; i++) {
        insertLike.run(postId, userIds[i], createdAt);
      }
    }
  });

  forumTx();
}
