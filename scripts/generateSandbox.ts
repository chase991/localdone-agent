import fs from "node:fs";
import path from "node:path";
import type {
  GeneratedSandboxReport,
  MockAvailability,
  MockCityMap,
  MockGuide,
  MockPOI,
  MockReview,
  MockRoad,
  MockRouteMatrixEntry,
  MockTrafficEvent,
  MockTransitLine,
  MockTransitStation,
  MockWeightedTopology,
  PoiTemplateSeed,
  ReviewRuleSeed,
  SandboxCrowdLevel,
  ScenarioSeed,
  SyntheticCityDistrict,
  TrafficRuleSeed
} from "../lib/types/sandbox";

const ROOT_DIR = process.cwd();
const SEEDS_DIR = path.join(ROOT_DIR, "data", "seeds");
const GENERATED_DIR = path.join(ROOT_DIR, "data", "generated");
const TAXONOMY_TEMPLATES_FILE = path.join(SEEDS_DIR, "localdone_complete_poi_taxonomy_templates.json");
const CITY_NAME = "Asteria City / 星港城";
const MAP_WIDTH = 1280;
const MAP_HEIGHT = 840;
const GRID_SIZE = 40;

const FORBIDDEN_NAMES = [
  "成都",
  "成华区",
  "东郊记忆",
  "二仙桥",
  "建设路",
  "猛追湾",
  "万象城",
  "双庆路",
  "熊猫基地",
  "北湖",
  "昭觉寺",
  "动物园",
  "驷马桥",
  "府青路",
  "蓉北",
  "龙潭寺",
  "东客站",
  "保和",
  "凯德",
  "MAO",
  "梦田",
  "浪美术馆",
  "董小姐和马丁",
  "SM 广场",
  "SM广场",
  "王府井",
  "泛悦",
  "卢米埃",
  "百老汇",
  "瑞幸",
  "乡村基"
];

const OUTPUT_FILES = {
  pois: path.join(GENERATED_DIR, "mock_pois.json"),
  reviews: path.join(GENERATED_DIR, "mock_reviews.json"),
  guides: path.join(GENERATED_DIR, "mock_guides.json"),
  availability: path.join(GENERATED_DIR, "mock_availability.json"),
  trafficEvents: path.join(GENERATED_DIR, "mock_traffic_events.json"),
  cityDistricts: path.join(GENERATED_DIR, "mock_city_districts.json"),
  transitLines: path.join(GENERATED_DIR, "mock_transit_lines.json"),
  transitStations: path.join(GENERATED_DIR, "mock_transit_stations.json"),
  roadNetwork: path.join(GENERATED_DIR, "mock_road_network.json"),
  weightedTopology: path.join(GENERATED_DIR, "mock_weighted_topology.json"),
  cityMap: path.join(GENERATED_DIR, "mock_city_map.json"),
  routeMatrix: path.join(GENERATED_DIR, "mock_route_matrix.json"),
  cityMapSvg: path.join(GENERATED_DIR, "city_map.svg"),
  citySandbox: path.join(GENERATED_DIR, "city_sandbox.json"),
  report: path.join(GENERATED_DIR, "sandbox_generation_report.json")
};

type DistrictArchetype = {
  sourceDistrict: string;
  id: string;
  name: string;
  englishName: string;
  role: string;
  vibe: string;
  centerPoint: { x: number; y: number };
  size: { width: number; height: number };
  adjacentDistricts: string[];
  mobilityProfile: string;
  trafficPressureProfile: string;
  recommendedTransitModes: string[];
  targetPoiCount: number;
  namePool: string[];
  tags: string[];
  scenarioTags?: string[];
  audienceTags?: string[];
  contextTags?: string[];
  suitableFor: string[];
  notSuitableFor: string[];
};

type CompletePoiTaxonomyFile = {
  schemaVersion?: string;
  poiTemplates?: CompletePoiTemplate[];
};

type CompletePoiTemplate = {
  id: string;
  name: string;
  category: string;
  subCategory?: string;
  playGroups?: string[];
  districtId?: string;
  avgCost?: number;
  durationMins?: number;
  suitableFor?: string[];
  riskTags?: string[];
  environmentTags?: string[];
  reservationRequired?: boolean;
  timeWindowFit?: string[] | string;
  weatherSensitive?: "low" | "medium" | "high";
  ageRange?: string[];
  equipmentRequired?: boolean;
  equipmentNotes?: string;
  noiseLevel?: "low" | "medium" | "high";
  energyLevel?: "low" | "medium" | "high";
  groupSizeFit?: string | { min?: number; max?: number };
  isMainActivity?: boolean;
  isSupportService?: boolean;
  outdoorExposure?: "low" | "medium" | "high";
  hasShade?: boolean;
  restroomNearby?: boolean;
  parkingFriendly?: boolean;
  seatingAvailable?: boolean;
  notesForAgent?: string[];
};

const DISTRICT_ARCHETYPES: DistrictArchetype[] = [
  {
    sourceDistrict: "东郊记忆—二仙桥",
    id: "foundry-quarter",
    name: "铸光区",
    englishName: "Foundry Quarter",
    role: "工业更新与文创夜生活中心",
    vibe: "艺术展览、现场演出、工业风咖啡与文创市集聚集。",
    centerPoint: { x: 340, y: 400 },
    size: { width: 240, height: 150 },
    adjacentDistricts: ["霓巷区", "北环区", "创研区", "环屿商圈"],
    mobilityProfile: "轨道和步行串联强，演出散场后需要错峰离开。",
    trafficPressureProfile: "展演和市集时段人流集中，晚间打车等待上升。",
    recommendedTransitModes: ["metro", "walking", "taxi"],
    targetPoiCount: 13,
    namePool: ["灰盒艺术空间", "红砖影像馆", "回声仓 Live Club", "旧厂房音乐站", "北门转角咖啡", "火花文创集", "铸光小酒馆"],
    tags: ["工业风", "展览", "演出", "夜生活", "朋友局"],
    suitableFor: ["朋友结伴", "喜欢拍照的人", "想要热闹的人"],
    notSuitableFor: ["讨厌排队的人", "必须安静聊天的人"]
  },
  {
    sourceDistrict: "猛追湾—建设路",
    id: "neon-lane",
    name: "霓巷区",
    englishName: "Neon Lane",
    role: "青年烟火与社交娱乐中心",
    vibe: "夜食、小吃、K 歌、密室、电玩和桌游组成高活力街区。",
    centerPoint: { x: 580, y: 400 },
    size: { width: 200, height: 150 },
    adjacentDistricts: ["铸光区", "环屿商圈", "北环区"],
    mobilityProfile: "短距离步行体验强，晚间出租车需求集中。",
    trafficPressureProfile: "饭点、夜场和周末下午容易排队。",
    recommendedTransitModes: ["metro", "walking"],
    targetPoiCount: 13,
    namePool: ["霓巷夜食档", "青年串串铺", "23点甜品社", "雾门密室局", "像素电玩站", "桌边计划", "夜风 K 歌房"],
    tags: ["小吃", "电玩", "桌游", "夜食", "朋友聚会"],
    suitableFor: ["朋友结伴", "不想冷场的人", "夜间出行"],
    notSuitableFor: ["怕吵的人", "严格控预算的人"]
  },
  {
    sourceDistrict: "万象城—双庆路",
    id: "halo-district",
    name: "环屿商圈",
    englishName: "Halo District",
    role: "主商业核心与三线换乘中心",
    vibe: "购物中心、影院、精品餐饮、亲子活动和雨天稳妥选择。",
    centerPoint: { x: 840, y: 420 },
    size: { width: 240, height: 170 },
    adjacentDistricts: ["霓巷区", "铸光区", "绿港区", "创研区", "东门枢纽", "静北区"],
    mobilityProfile: "轨道可达性最高，商业内部慢行网络成熟。",
    trafficPressureProfile: "周末商圈拥挤，地下停车和晚餐排队压力高。",
    recommendedTransitModes: ["metro", "walking", "taxi"],
    targetPoiCount: 12,
    namePool: ["环屿影城", "光庭食集", "云阶咖啡", "小岛亲子会所", "轻氧足疗社", "城市客厅", "白昼甜品廊"],
    tags: ["商圈", "影院", "精品餐饮", "雨天友好", "亲子"],
    suitableFor: ["朋友结伴", "亲子家庭", "轻松约会"],
    notSuitableFor: ["讨厌商场的人", "想要强户外的人"]
  },
  {
    sourceDistrict: "熊猫基地—北湖",
    id: "green-harbor",
    name: "绿港区",
    englishName: "Green Harbor",
    role: "东北生态休闲外圈",
    vibe: "湖畔公园、骑行、露营、自然课堂和家庭餐厅。",
    centerPoint: { x: 990, y: 205 },
    size: { width: 260, height: 170 },
    adjacentDistricts: ["静北区", "环屿商圈", "东门枢纽"],
    mobilityProfile: "生态目的地明确，雨天户外体验降权明显。",
    trafficPressureProfile: "周末亲子客流和停车压力上升，雨天慢行效率下降。",
    recommendedTransitModes: ["metro", "taxi", "cycling"],
    targetPoiCount: 11,
    namePool: ["湖风自然课堂", "林间探索营", "草坪会客厅", "绿港骑行驿站", "湖畔家庭餐厅", "露水营地", "风岸咖啡"],
    tags: ["湖畔", "自然教育", "骑行", "露营", "家庭"],
    suitableFor: ["亲子家庭", "想放松的人", "喜欢户外的人"],
    notSuitableFor: ["雨天怕折腾的人", "不想走路的人"]
  },
  {
    sourceDistrict: "昭觉寺—动物园",
    id: "quiet-north",
    name: "静北区",
    englishName: "Quiet North",
    role: "安静家庭与长辈友好生活区",
    vibe: "动物观察、传统文化、茶馆、素食和家庭轻出行。",
    centerPoint: { x: 670, y: 195 },
    size: { width: 220, height: 150 },
    adjacentDistricts: ["北环区", "绿港区", "环屿商圈"],
    mobilityProfile: "节奏慢，适合短步行和茶歇。",
    trafficPressureProfile: "家庭出行集中在周末上午和午后。",
    recommendedTransitModes: ["metro", "walking", "taxi"],
    targetPoiCount: 10,
    namePool: ["北庭动物观察站", "木阶童趣馆", "云檐茶事", "安坐茶铺", "松声素食馆", "老街家庭餐厅", "静北文化馆"],
    tags: ["动物观察", "茶馆", "传统文化", "长辈友好", "家庭"],
    suitableFor: ["亲子家庭", "长辈同行", "低能量放松"],
    notSuitableFor: ["想要夜生活的人", "追求强刺激的人"]
  },
  {
    sourceDistrict: "驷马桥—府青路—蓉北",
    id: "north-loop",
    name: "北环区",
    englishName: "North Loop",
    role: "北部社区生活与运动中心",
    vibe: "运动场馆、游泳馆、亲子娱乐、综合商场和日常聚会。",
    centerPoint: { x: 360, y: 195 },
    size: { width: 240, height: 150 },
    adjacentDistricts: ["铸光区", "霓巷区", "静北区"],
    mobilityProfile: "社区路网稳定，场馆预约对体验影响较大。",
    trafficPressureProfile: "晚高峰和周末运动场馆周边压力上升。",
    recommendedTransitModes: ["metro", "walking", "taxi"],
    targetPoiCount: 12,
    namePool: ["水动力运动馆", "北环羽毛球社", "蓝池游泳中心", "乐场亲子馆", "夜弦 K 歌房", "方桌棋牌所", "环线电玩局"],
    tags: ["运动", "游泳", "亲子", "社区聚会", "K 歌"],
    suitableFor: ["朋友结伴", "亲子家庭", "运动爱好者"],
    notSuitableFor: ["不想预约场馆的人", "讨厌社区型路线的人"]
  },
  {
    sourceDistrict: "龙潭寺—产业区",
    id: "forge-park",
    name: "创研区",
    englishName: "Forge Park",
    role: "西南产业与工作日配套中心",
    vibe: "咖啡、轻食、球馆、茶事和下班后放松，周末娱乐密度较低。",
    centerPoint: { x: 370, y: 650 },
    size: { width: 260, height: 160 },
    adjacentDistricts: ["铸光区", "环屿商圈", "东门枢纽"],
    mobilityProfile: "工作日可达性高，周末不适合作为热闹局主目的地。",
    trafficPressureProfile: "通勤时段明显，周末整体压力较低但吸引力也低。",
    recommendedTransitModes: ["metro", "taxi"],
    targetPoiCount: 9,
    namePool: ["Forge Coffee Lab", "午后轻食站", "创研羽球馆", "下班茶事", "慢坐棋牌屋", "园区能量餐厅", "白板咖啡"],
    tags: ["工作日咖啡", "轻食", "运动", "茶馆", "低娱乐密度"],
    suitableFor: ["下班放松", "轻运动", "工作日小聚"],
    notSuitableFor: ["周末专程找热闹的人", "想要强娱乐的人"]
  },
  {
    sourceDistrict: "东客站—保和",
    id: "east-gate-hub",
    name: "东门枢纽",
    englishName: "East Gate Hub",
    role: "东南门户与转乘衔接中心",
    vibe: "寄存、短住空间、快餐、临时休息和转乘衔接。",
    centerPoint: { x: 1110, y: 495 },
    size: { width: 220, height: 170 },
    adjacentDistricts: ["环屿商圈", "绿港区", "创研区"],
    mobilityProfile: "门户交通强但停留短，适合到达、离开和外地朋友衔接。",
    trafficPressureProfile: "节假日到达层和接驳区拥堵明显，地铁可靠性高于出租车。",
    recommendedTransitModes: ["metro", "taxi", "hub_shuttle"],
    targetPoiCount: 10,
    namePool: ["东门城市客厅", "旅人寄存点", "云上短住空间", "站前咖啡", "快行食堂", "转乘休息站", "行李友好餐厅"],
    tags: ["交通枢纽", "寄存", "短住", "快餐", "转乘"],
    suitableFor: ["外地朋友", "短暂停留", "转场衔接"],
    notSuitableFor: ["想深度游玩的人", "讨厌人流的人"]
  }
];

const CATEGORY_RULES = [
  { keywords: ["咖啡", "茶", "轻食", "餐", "甜品", "小吃", "酒"], category: "餐饮与休息" },
  { keywords: ["演出", "Live", "KTV", "密室", "电玩", "桌游", "棋牌"], category: "社交娱乐" },
  { keywords: ["亲子", "儿童", "家庭", "动物", "自然"], category: "家庭亲子" },
  { keywords: ["公园", "湖", "绿道", "骑行", "露营"], category: "户外放松" },
  { keywords: ["展", "艺术", "文化", "影像", "文创"], category: "文化体验" },
  { keywords: ["运动", "羽毛球", "游泳", "球"], category: "运动恢复" },
  { keywords: ["寄存", "酒店", "交通", "休息", "转乘"], category: "出行衔接" }
];

const URBAN_PLANNING_PROFILES: Record<string, NonNullable<SyntheticCityDistrict["urbanPlanningProfile"]>> = {
  "halo-district": {
    planningType: "Central TOD Hub / 核心 TOD 换乘商圈",
    spatialCharacteristics: "高密度、室内连廊、轨道接驳、商业综合体、雨天友好、转场阻尼低。",
    socialFunction: "承担高确定性消费、约会、家庭、雨天 Plan B 和集合功能。",
    mobilityRole: "三线换乘核心，适合地铁到达，不适合高峰自驾。",
    environmentalTags: ["雨天不踩雷", "立体换乘", "室内连通", "高确定性", "饭点排队"],
    agentReasoningHints: ["雨天优先加权", "怕踩雷用户加权", "低能量用户加权", "周末饭点需要排队风险提示"]
  },
  "foundry-quarter": {
    planningType: "Brownfield Regeneration / 工业更新文创区",
    spatialCharacteristics: "老厂房改造、街巷密集、展览演出密度高、夜间活跃、停车困难、噪声上限高。",
    socialFunction: "承担年轻人夜生活、展览、Livehouse、朋友局热场功能。",
    mobilityRole: "适合地铁 + 步行，不适合自驾停车。",
    environmentalTags: ["工业更新", "夜间活跃", "噪声过载", "停车困难", "演出散场打车难"],
    agentReasoningHints: ["朋友局加权", "想安静用户降权", "自驾用户降权", "演出后需要交通 buffer"]
  },
  "neon-lane": {
    planningType: "Youth Street Grid / 青年烟火街巷区",
    spatialCharacteristics: "小吃、电玩、桌游、密室密集，街区步行友好但高峰拥挤。",
    socialFunction: "承担低预算朋友局、不冷场社交、饭后续摊功能。",
    mobilityRole: "适合步行串联，晚间拥挤度高。",
    environmentalTags: ["烟火气", "低预算", "朋友局", "高峰拥挤", "排队明显"],
    agentReasoningHints: ["别冷场加权", "预算敏感加权", "怕吵用户降权", "周末夜间排队风险提示"]
  },
  "green-harbor": {
    planningType: "Waterfront Low-Energy Belt / 滨水慢行休闲带",
    spatialCharacteristics: "生态外圈、湖畔/绿地、慢行步道、户外活动强、天气敏感、转场阻尼大。",
    socialFunction: "承担亲子、散步、自然教育、低能量留白功能。",
    mobilityRole: "适合半日游，不适合频繁转场。",
    environmentalTags: ["户外", "慢行", "低能量", "亲子自然", "雨天降权", "转场时间长"],
    agentReasoningHints: ["晴天亲子加权", "雨天降权", "低能量用户可加权", "时间不足时降权"]
  },
  "quiet-north": {
    planningType: "Cultural Family Quarter / 安静家庭文化区",
    spatialCharacteristics: "低噪音、家庭友好、传统文化、茶馆、动物观察、长辈友好。",
    socialFunction: "承担亲子教育、长辈陪伴、低强度文化活动。",
    mobilityRole: "适合慢节奏半日，不适合追求刺激的年轻朋友局。",
    environmentalTags: ["长辈友好", "亲子友好", "安静", "文化感", "步行舒适"],
    agentReasoningHints: ["长辈/亲子加权", "朋友热闹局降权", "低体力用户加权"]
  },
  "north-loop": {
    planningType: "Community Sports Loop / 北部运动社区环",
    spatialCharacteristics: "运动、游泳、棋牌、KTV、社区商业混合，设施分散但功能齐全。",
    socialFunction: "承担社区聚会、运动释放、熟人局。",
    mobilityRole: "适合本地用户，不适合跨城专程打卡。",
    environmentalTags: ["运动", "社区聚会", "熟人局", "周末场馆紧张", "装备要求"],
    agentReasoningHints: ["运动需求加权", "熟人局加权", "临时出行注意预约", "穿搭不适合运动时降权"]
  },
  "forge-park": {
    planningType: "Tech Residential Valley / 科技居住与产业新城",
    spatialCharacteristics: "超级街区格网、道路宽、园区感、工作日强、周末弱、公共空间开阔。",
    socialFunction: "承担工作日午休、下班运动、轻食咖啡、低娱乐密度反推荐。",
    mobilityRole: "工作日通达性好，周末不适合专程玩。",
    environmentalTags: ["工作日友好", "园区轻食", "周末冷清", "道路宽", "低娱乐密度"],
    agentReasoningHints: ["工作日加权", "周末朋友局降权", "附近用户加权", "反推荐能力测试区"]
  },
  "east-gate-hub": {
    planningType: "Gateway Mobility Hub / 城市门户交通枢纽",
    spatialCharacteristics: "枢纽客流、寄存、短住、快餐、交通接驳、节假日拥堵。",
    socialFunction: "承担外地朋友衔接、到达/离开前短暂停留、行李友好服务。",
    mobilityRole: "高轨道可达性，高人流波动。",
    environmentalTags: ["交通门户", "行李友好", "短暂停留", "节假日拥堵", "快进快出"],
    agentReasoningHints: ["外地朋友加权", "带行李加权", "普通朋友局降权", "节假日预留 buffer"]
  }
};

const USER_TYPES = ["本地朋友", "亲子家庭", "轻松约会", "外地朋友", "同事小聚", "低能量玩家"];
const VISIT_TIME_TYPES = ["工作日下午", "工作日晚上", "周六下午", "周六晚上", "周日午后", "雨天傍晚"];

function readJson<T>(fileName: string): T {
  return JSON.parse(fs.readFileSync(path.join(SEEDS_DIR, fileName), "utf8")) as T;
}

function sanitizeString(value: string) {
  return FORBIDDEN_NAMES.reduce((text, name) => text.replaceAll(name, "片区"), value).trim();
}

function sanitizeGeneratedValue(value: unknown): unknown {
  if (typeof value === "string") return sanitizeString(value);
  if (Array.isArray(value)) return value.map((item) => sanitizeGeneratedValue(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitizeGeneratedValue(item)]));
  }
  return value;
}

function writeJson(filePath: string, data: unknown) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(filePath.endsWith("sandbox_generation_report.json") ? data : sanitizeGeneratedValue(data), null, 2)}\n`, "utf8");
}

function hashString(value: string) {
  let hash = 2166136261;
  for (const char of value) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function numberFromSeed(seed: string, min: number, max: number) {
  return Math.round(min + (hashString(seed) / 0xffffffff) * (max - min));
}

function pick<T>(items: T[], seed: string, fallback: T): T {
  return items.length ? items[hashString(seed) % items.length] : fallback;
}

function unique(values: string[], limit = 12) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean))).slice(0, limit);
}

function includesAny(text: string, keywords: string[]) {
  return keywords.some((keyword) => text.includes(keyword));
}

function readTaxonomyTemplates(): CompletePoiTemplate[] {
  if (!fs.existsSync(TAXONOMY_TEMPLATES_FILE)) return [];
  const taxonomy = JSON.parse(fs.readFileSync(TAXONOMY_TEMPLATES_FILE, "utf8")) as CompletePoiTaxonomyFile;
  return taxonomy.poiTemplates ?? [];
}

const TAXONOMY_DISTRICT_MAP: Record<string, string> = {
  dist_foundry_quarter: "foundry-quarter",
  dist_foundry: "foundry-quarter",
  dist_neon_lane: "neon-lane",
  dist_neon: "neon-lane",
  dist_halo_district: "halo-district",
  dist_halo: "halo-district",
  dist_green_harbor: "green-harbor",
  dist_green: "green-harbor",
  dist_quiet_north: "quiet-north",
  dist_quiet: "quiet-north",
  dist_north_loop: "north-loop",
  dist_loop: "north-loop",
  dist_forge_park: "forge-park",
  dist_forge: "forge-park",
  dist_east_gate_hub: "east-gate-hub",
  dist_east_gate: "east-gate-hub"
};

const TAXONOMY_CATEGORY_MAP: Record<string, string> = {
  social_entertainment: "社交娱乐",
  culture_entertainment: "文化体验",
  relax_healing: "放松疗愈",
  sports_active: "运动恢复",
  family_kids: "家庭亲子",
  outdoor_nature: "户外放松",
  mall_safe_choice: "商场稳妥",
  service_support: "服务支持",
  essential_life_service: "本地必要服务"
};

function resolveTaxonomyDistrict(districtId?: string, index = 0) {
  const normalized = (districtId ?? "").trim().toLowerCase().replaceAll("-", "_");
  const mappedId = TAXONOMY_DISTRICT_MAP[normalized] ?? normalized.replace(/^dist_/, "").replaceAll("_", "-");
  return DISTRICT_ARCHETYPES.find((district) => district.id === mappedId) ?? DISTRICT_ARCHETYPES[index % DISTRICT_ARCHETYPES.length];
}

function normalizeTimeWindowFit(value: CompletePoiTemplate["timeWindowFit"]) {
  if (!value) return ["morning", "afternoon", "evening"];
  if (Array.isArray(value)) return value;
  if (value === "any") return ["morning", "afternoon", "evening", "night"];
  return [value];
}

function indoorOutdoorFromTemplate(template: CompletePoiTemplate): MockPOI["indoorOutdoor"] {
  const envText = [...(template.environmentTags ?? []), template.outdoorExposure ?? ""].join(" ");
  if (template.category === "outdoor_nature" || template.outdoorExposure === "high" || envText.includes("户外")) return "outdoor";
  if (template.outdoorExposure === "medium") return "mixed";
  return "indoor";
}

function taxonomyCrowdLevel(template: CompletePoiTemplate): SandboxCrowdLevel {
  const text = [...(template.riskTags ?? []), template.subCategory ?? "", template.category].join(" ");
  if (includesAny(text, ["周末可能满场", "排队", "拥挤", "热门", "需要预约"])) return "high";
  if (template.reservationRequired) return "medium";
  return "low";
}


const TAXONOMY_PLAY_GROUPS = [
  "social_entertainment",
  "culture_entertainment",
  "relax_healing",
  "sports_active",
  "family_kids",
  "outdoor_nature",
  "mall_safe_choice",
  "service_support",
  "essential_life_service"
];

const GENERATED_CATEGORY_TO_TAXONOMY_GROUP: Record<string, string> = {
  社交娱乐: "social_entertainment",
  文化体验: "culture_entertainment",
  放松疗愈: "relax_healing",
  运动恢复: "sports_active",
  家庭亲子: "family_kids",
  户外放松: "outdoor_nature",
  商场稳妥: "mall_safe_choice",
  餐饮与休息: "mall_safe_choice",
  出行衔接: "service_support",
  服务支持: "service_support",
  城市生活: "mall_safe_choice",
  本地必要服务: "essential_life_service"
};

const TAXONOMY_GROUP_TO_CATEGORY: Record<string, string> = {
  social_entertainment: "社交娱乐",
  culture_entertainment: "文化体验",
  relax_healing: "放松疗愈",
  sports_active: "运动恢复",
  family_kids: "家庭亲子",
  outdoor_nature: "户外放松",
  mall_safe_choice: "商场稳妥",
  service_support: "服务支持"
};

const SCENARIO_LABELS_TO_MOVE = [
  "朋友局",
  "亲子局",
  "长辈局",
  "雨天局",
  "外地朋友局",
  "低能量放松局",
  "生日局"
];

const SUBCATEGORY_PRIMARY_GROUP: Record<string, string> = {
  牙科诊所: "essential_life_service",
  口腔诊所: "essential_life_service",
  药店: "essential_life_service",
  体检中心: "essential_life_service",
  普通诊所: "essential_life_service",
  理发店: "essential_life_service",
  美甲店: "essential_life_service",
  宠物医院: "essential_life_service",
  宠物洗护: "essential_life_service",
  宠物友好咖啡: "essential_life_service",
  KTV: "social_entertainment",
  网吧电竞: "social_entertainment",
  剧本杀: "social_entertainment",
  密室沉浸: "social_entertainment",
  桌游: "social_entertainment",
  "小酒馆/夜生活": "social_entertainment",
  商场娱乐项目: "social_entertainment",
  电影院: "culture_entertainment",
  展览: "culture_entertainment",
  小型剧场: "culture_entertainment",
  书店活动: "culture_entertainment",
  演出赛事: "culture_entertainment",
  文化艺术: "culture_entertainment",
  艺术快闪: "culture_entertainment",
  茶馆: "relax_healing",
  按摩足疗: "relax_healing",
  洗浴汗蒸: "relax_healing",
  萌宠互动: "relax_healing",
  "咖啡/甜品低强度休息": "relax_healing",
  商场轻逛: "relax_healing",
  健身中心: "sports_active",
  羽毛球馆: "sports_active",
  体育场馆: "sports_active",
  球类运动: "sports_active",
  "攀岩/飞盘/轻运动": "sports_active",
  户外运动: "sports_active",
  儿童乐园: "family_kids",
  亲子科学馆: "family_kids",
  亲子剧场: "family_kids",
  家庭餐厅: "family_kids",
  商场亲子活动: "family_kids",
  "文化艺术/DIY": "family_kids",
  "动物/自然观察": "family_kids",
  公园: "outdoor_nature",
  生态活动: "outdoor_nature",
  自然观察: "outdoor_nature",
  户外萌宠: "outdoor_nature",
  "轻徒步/散步路线": "outdoor_nature",
  户外体育项目: "outdoor_nature",
  公园草坪: "outdoor_nature",
  烧烤野餐: "outdoor_nature",
  湖边散步路线: "outdoor_nature",
  采摘园: "outdoor_nature",
  生态农场: "outdoor_nature",
  长辈户外休息点: "outdoor_nature",
  商场: "mall_safe_choice",
  商场餐饮: "mall_safe_choice",
  餐厅: "mall_safe_choice",
  火锅: "mall_safe_choice",
  轻餐: "mall_safe_choice",
  素食餐厅: "mall_safe_choice",
  甜品咖啡: "mall_safe_choice",
  亲子活动: "mall_safe_choice",
  轻购物: "mall_safe_choice",
  "室内展览/快闪": "mall_safe_choice",
  商场按摩足疗: "mall_safe_choice",
  "酒店/钟点房/休息点": "service_support",
  停车场: "service_support",
  寄存点: "service_support",
  打车上车点: "service_support",
  蛋糕店: "service_support",
  花店: "service_support",
  "便利店/雨具点": "service_support",
  亲子摄影: "service_support",
  "充电/储物服务": "service_support"
};

const SPORTS_ACTIVE_SUBCATEGORIES = ["健身中心", "羽毛球馆", "体育场馆", "球类运动", "攀岩/飞盘/轻运动", "户外运动"];

function cleanGeneralTags(values: string[] | undefined) {
  return unique((values ?? []).filter((value) => !SCENARIO_LABELS_TO_MOVE.includes(value)), 14);
}

function playGroupsForSubCategory(primaryGroup: string, subCategory: string, originalGroups: string[]) {
  const subCategoryPrimary = SUBCATEGORY_PRIMARY_GROUP[subCategory] ?? primaryGroup;
  const allowedGroups = new Set([subCategoryPrimary]);
  if (subCategoryPrimary === "family_kids") allowedGroups.add("mall_safe_choice");
  if (subCategoryPrimary === "culture_entertainment" && subCategory === "电影院") allowedGroups.add("mall_safe_choice");
  if (subCategoryPrimary === "relax_healing" && ["商场轻逛", "商场按摩足疗"].includes(subCategory)) allowedGroups.add("mall_safe_choice");
  if (!SPORTS_ACTIVE_SUBCATEGORIES.includes(subCategory)) allowedGroups.delete("sports_active");
  return unique([subCategoryPrimary, ...originalGroups.filter((group) => allowedGroups.has(group))], 8);
}

function taxonomyTextOf(poi: Partial<MockPOI>) {
  return [
    poi.name,
    poi.category,
    poi.subCategory,
    ...(poi.playGroups ?? []),
    ...(poi.tags ?? []),
    ...(poi.riskTags ?? []),
    ...(poi.environmentTags ?? [])
  ].filter(Boolean).join(" ");
}

function inferTaxonomyGroup(poi: MockPOI) {
  if (poi.subCategory && SUBCATEGORY_PRIMARY_GROUP[poi.subCategory]) return SUBCATEGORY_PRIMARY_GROUP[poi.subCategory];
  const existing = (poi.playGroups ?? []).find((group) => TAXONOMY_PLAY_GROUPS.includes(group));
  if (existing) return existing;
  const categoryGroup = GENERATED_CATEGORY_TO_TAXONOMY_GROUP[poi.category];
  if (categoryGroup) return categoryGroup;
  const text = taxonomyTextOf(poi);
  if (includesAny(text, ["儿童", "亲子", "家庭", "孩子", "自然课堂"])) return "family_kids";
  if (includesAny(text, ["公园", "湖畔", "骑行", "露营", "户外", "草坪", "自然观察"])) return "outdoor_nature";
  if (includesAny(text, ["羽毛球", "篮球", "游泳", "健身", "攀岩", "飞盘", "运动"])) return "sports_active";
  if (includesAny(text, ["足疗", "按摩", "汗蒸", "茶馆", "萌宠", "疗愈", "放松"])) return "relax_healing";
  if (includesAny(text, ["影院", "电影", "展览", "剧场", "书店", "艺术", "文化", "演出"])) return "culture_entertainment";
  if (includesAny(text, ["KTV", "电竞", "网吧", "剧本", "密室", "桌游", "小酒馆", "电玩", "社交"])) return "social_entertainment";
  if (includesAny(text, ["寄存", "停车", "打车", "充电", "储物", "便利", "休息点", "转乘", "接驳"])) return "service_support";
  return "mall_safe_choice";
}

function inferPoiSubCategory(poi: MockPOI, group: string) {
  if (poi.subCategory && poi.subCategory.trim()) return poi.subCategory.trim();
  const text = taxonomyTextOf(poi);
  const rules: Array<[string, string[]]> = [
    ["KTV", ["KTV", "K歌"]],
    ["网吧电竞", ["电竞", "网吧", "开黑"]],
    ["剧本杀", ["剧本"]],
    ["密室沉浸", ["密室", "沉浸"]],
    ["桌游", ["桌游", "方桌", "策略"]],
    ["小酒馆/夜生活", ["小酒馆", "夜生活", "酒社", "夜风"]],
    ["电影院", ["电影", "影院", "影城", "光幕"]],
    ["展览", ["展览", "快展", "展厅", "艺术空间", "影像空间"]],
    ["小型剧场", ["剧场", "黑匣子", "现场", "Live", "演出"]],
    ["书店活动", ["书店", "书屋", "沙龙"]],
    ["茶馆", ["茶", "茶事", "茶铺"]],
    ["按摩足疗", ["足疗", "按摩", "轻氧"]],
    ["洗浴汗蒸", ["洗浴", "汗蒸", "温汤", "云汤"]],
    ["萌宠互动", ["萌宠", "小动物", "动物"]],
    ["羽毛球馆", ["羽毛球", "羽球"]],
    ["健身中心", ["健身", "力量"]],
    ["球类运动", ["篮球", "乒乓", "球类", "半场"]],
    ["攀岩/飞盘/轻运动", ["攀岩", "抱石", "飞盘"]],
    ["儿童乐园", ["儿童乐园", "童趣", "孩子"]],
    ["亲子科学馆", ["科学", "自然课堂", "亲子科学"]],
    ["亲子剧场", ["亲子剧场"]],
    ["家庭餐厅", ["家庭餐厅", "家庭", "餐厅"]],
    ["烧烤野餐", ["烧烤", "野餐"]],
    ["湖边散步路线", ["湖边", "湖畔", "湖岸"]],
    ["公园草坪", ["公园草坪", "草坪"]],
    ["采摘园", ["采摘园", "采摘"]],
    ["生态农场", ["生态农场", "农场"]],
    ["长辈户外休息点", ["户外休息点", "长辈户外", "休息亭"]],
    ["公园", ["公园", "林间", "绿港"]],
    ["自然观察", ["自然观察", "动物观察", "观察"]],
    ["露营采摘", ["露营", "营地"]],
    ["商场", ["商场", "城市客厅", "商圈"]],
    ["商场餐饮", ["餐饮", "食集", "食堂", "轻食"]],
    ["甜品咖啡", ["咖啡", "甜品"]],
    ["寄存点", ["寄存", "行李"]],
    ["停车场", ["停车"]],
    ["打车上车点", ["打车", "上车"]],
    ["充电/储物服务", ["充电", "储物"]],
    ["便利店/雨具点", ["便利", "雨具"]]
  ];
  return rules.find(([, keywords]) => includesAny(text, keywords))?.[0] ?? ({
    social_entertainment: "轻社交娱乐",
    culture_entertainment: "文化艺术",
    relax_healing: "茶馆",
    sports_active: "体育场馆",
    family_kids: "儿童乐园",
    outdoor_nature: "公园",
    mall_safe_choice: "商场",
    service_support: "寄存点"
  }[group] ?? "城市生活");
}

const SCENARIO_TAG_MAP: Record<string, string[]> = {
  朋友局: ["朋友局"],
  生日局: ["生日局"],
  birthday_party: ["生日局"],
  雨天局: ["雨天局"],
  长辈局: ["长辈局"],
  elder_friendly: ["长辈局"],
  亲子局: ["亲子局"],
  parent_child: ["亲子局"],
  外地朋友局: ["外地朋友局"],
  低能量放松局: ["低能量放松局"],
  low_energy: ["低能量放松局"],
  city_landmark: ["外地朋友局"]
};

const AUDIENCE_TAG_MAP: Record<string, string[]> = {
  朋友局: ["friends"],
  birthday_party: ["friends"],
  生日局: ["friends"],
  长辈局: ["elder"],
  elder_friendly: ["elder"],
  亲子局: ["family", "kids"],
  parent_child: ["family", "kids"],
  外地朋友局: ["friends"],
  低能量放松局: ["solo", "couple", "friends"]
};

const CONTEXT_TAG_MAP: Record<string, string[]> = {
  雨天局: ["rainy_day"],
  低能量放松局: ["low_energy"],
  low_energy: ["low_energy"],
  birthday_party: ["birthday"],
  生日局: ["birthday"],
  elder_friendly: ["short_walk"],
  parent_child: ["short_walk"],
  city_landmark: ["landmark"]
};

function derivePoiTagBuckets(poi: MockPOI, primaryGroup: string, subCategory: string) {
  const rawLabels = unique([
    ...(poi.playGroups ?? []),
    ...(poi.tags ?? []),
    ...(poi.suitableFor ?? []),
    ...(poi.environmentTags ?? []),
    subCategory,
    primaryGroup
  ], 40);
  const scenarioTags: string[] = [];
  const audienceTags: string[] = [];
  const contextTags: string[] = [];

  rawLabels.forEach((label) => {
    scenarioTags.push(...(SCENARIO_TAG_MAP[label] ?? []));
    audienceTags.push(...(AUDIENCE_TAG_MAP[label] ?? []));
    contextTags.push(...(CONTEXT_TAG_MAP[label] ?? []));
  });

  if (primaryGroup === "social_entertainment") audienceTags.push("friends", "adult");
  if (primaryGroup === "culture_entertainment") audienceTags.push("friends", "couple", "solo");
  if (primaryGroup === "relax_healing") contextTags.push("low_energy");
  if (primaryGroup === "sports_active") contextTags.push("equipment_required");
  if (primaryGroup === "family_kids") audienceTags.push("family", "kids");
  if (primaryGroup === "outdoor_nature") contextTags.push("weather_sensitive", "outdoor_leisure");
  if (primaryGroup === "mall_safe_choice") contextTags.push("rainy_day");
  if (primaryGroup === "service_support") contextTags.push("reservation_needed");

  if (poi.reservationRequired) contextTags.push("reservation_needed");
  if (poi.equipmentRequired) contextTags.push("equipment_required");
  if (poi.weatherSensitive === "high") contextTags.push("weather_sensitive");
  if (poi.timeWindowFit?.includes("afternoon")) contextTags.push("afternoon");
  if (poi.timeWindowFit?.includes("night")) contextTags.push("night");
  if ((poi.walkMinutesToStation ?? 99) <= 8) contextTags.push("short_walk");

  if (["小酒馆/夜生活", "按摩足疗", "洗浴汗蒸"].includes(subCategory)) audienceTags.push("minor_sensitive", "adult");
  if (["儿童乐园", "亲子科学馆", "亲子剧场", "家庭餐厅", "商场亲子活动"].includes(subCategory)) audienceTags.push("family", "kids");
  if (["茶馆", "家庭餐厅", "自然观察", "公园", "公园草坪", "露营采摘", "烧烤野餐", "湖边散步路线", "采摘园", "生态农场", "轻徒步/散步路线", "长辈户外休息点"].includes(subCategory)) audienceTags.push("elder", "family");
  if (["公园", "公园草坪", "露营采摘", "烧烤野餐", "湖边散步路线", "采摘园", "生态农场", "生态活动", "自然观察", "轻徒步/散步路线", "长辈户外休息点"].includes(subCategory)) {
    scenarioTags.push("家庭", "长辈友好", "天气好", "轻户外");
    contextTags.push("outdoor_leisure", "low_intensity", "weather_sensitive");
  }
  if (["KTV", "桌游", "网吧电竞", "剧本杀", "密室沉浸"].includes(subCategory)) scenarioTags.push("朋友局", "不想冷场");
  if (["电影院", "展览", "书店活动", "小型剧场"].includes(subCategory)) scenarioTags.push("雨天局", "怕踩雷");
  if (["寄存点", "停车场", "打车上车点", "充电/储物服务", "便利店/雨具点"].includes(subCategory)) scenarioTags.push("临时安排");

  return {
    scenarioTags: unique([...(poi.scenarioTags ?? []), ...scenarioTags], 12),
    audienceTags: unique([...(poi.audienceTags ?? []), ...audienceTags], 12),
    contextTags: unique([...(poi.contextTags ?? []), ...contextTags], 14)
  };
}

function normalizePoiTaxonomyFields(pois: MockPOI[]): MockPOI[] {
  return pois.map((poi) => {
    const inferredPrimaryGroup = inferTaxonomyGroup(poi);
    const subCategory = inferPoiSubCategory(poi, inferredPrimaryGroup);
    const primaryGroup = SUBCATEGORY_PRIMARY_GROUP[subCategory] ?? inferredPrimaryGroup;
    const playGroups = playGroupsForSubCategory(primaryGroup, subCategory, (poi.playGroups ?? []).filter((group) => TAXONOMY_PLAY_GROUPS.includes(group)));
    const isSupportService = primaryGroup === "service_support" || poi.isSupportService === true;
    const buckets = derivePoiTagBuckets({ ...poi, playGroups, subCategory }, primaryGroup, subCategory);
    const harshLowEnergyFamilyOutdoor =
      playGroups.includes("family_kids") &&
      (poi.environmentalLimits?.stationWalkMeters ?? 0) > 1000 &&
      poi.environmentalLimits?.weatherSensitive === "high" &&
      poi.environmentalLimits?.queueExposure === "outdoor";
    const fallbackRatings = ratingProfile(poi.id, poi.category, poi.crowdLevelBase);
    return {
      ...poi,
      category: poi.category || TAXONOMY_GROUP_TO_CATEGORY[primaryGroup] || "城市生活",
      subCategory,
      subcategory: subCategory,
      type: subCategory,
      playGroups,
      tags: cleanGeneralTags(poi.tags),
      environmentTags: cleanGeneralTags(poi.environmentTags),
      scenarioTags: buckets.scenarioTags,
      audienceTags: buckets.audienceTags,
      contextTags: harshLowEnergyFamilyOutdoor ? unique([...buckets.contextTags, "weather_sensitive", "long_walk"], 14) : buckets.contextTags,
      agentOperationalRules: poi.agentOperationalRules
        ? {
            ...poi.agentOperationalRules,
            avoidWhen: unique([
              ...(poi.agentOperationalRules.avoidWhen ?? []),
              harshLowEnergyFamilyOutdoor ? "低体力亲子首站" : "",
              harshLowEnergyFamilyOutdoor ? "带小朋友且不想走太多" : ""
            ], 12),
            preferWhen: unique([
              ...(poi.agentOperationalRules.preferWhen ?? []),
              harshLowEnergyFamilyOutdoor ? "晴天自然教育备选" : ""
            ], 12)
          }
        : poi.agentOperationalRules,
      durationMins: poi.durationMins ?? poi.durationMinutes,
      reviewCount: poi.reviewCount ?? fallbackRatings.reviewCount,
      popularityScore: poi.popularityScore ?? fallbackRatings.popularityScore,
      qualityScore: poi.qualityScore ?? fallbackRatings.qualityScore,
      isSupportService,
      isMainActivity: isSupportService ? false : poi.isMainActivity !== false
    };
  });
}

function buildTaxonomyTemplatePois(
  templates: CompletePoiTemplate[],
  roads: MockRoad[],
  stations: MockTransitStation[]
): MockPOI[] {
  return templates.map((template, index) => {
    const archetype = resolveTaxonomyDistrict(template.districtId, index);
    const category = TAXONOMY_CATEGORY_MAP[template.category] ?? "城市生活";
    const stationInfo = nearestStation(stations, archetype.name);
    const road = nearestRoad(roads, archetype.name);
    const seed = `taxonomy-${template.id}-${index}`;
    const baseCrowd = taxonomyCrowdLevel(template);
    const reservationRequired = Boolean(template.reservationRequired);
    const walkMinutesToStation = numberFromSeed(`${seed}-walk`, 3, 14);
    const ecology = ecologyForPoi(archetype, category, baseCrowd, reservationRequired, walkMinutesToStation);
    const isSupportService = template.category === "service_support" || template.isSupportService === true;
    const isMainActivity = isSupportService ? false : template.isMainActivity !== false;
    const playGroups = unique([
      template.category,
      ...(template.playGroups ?? []),
      template.category === "family_kids" ? "parent_child" : "",
      template.category === "outdoor_nature" ? "outdoor_nature" : "",
      template.category === "mall_safe_choice" ? "mall_safe_choice" : "",
      template.category === "service_support" ? "service_support" : ""
    ], 10);
    const weatherSensitive = template.weatherSensitive ?? (template.category === "outdoor_nature" ? "high" : "low");
    const indoorOutdoor = indoorOutdoorFromTemplate(template);
    const equipmentRequired = template.category === "sports_active" ? Boolean(template.equipmentRequired) : Boolean(template.equipmentRequired);
    const equipmentNotes = equipmentRequired
      ? (template.equipmentNotes || "需要确认装备、鞋服和预约场地。")
      : (template.equipmentNotes ?? "");
    const ageRange = template.category === "family_kids"
      ? (template.ageRange?.length ? template.ageRange : ["3-5", "5-8", "8-12"])
      : (template.ageRange ?? []);
    const durationMins = template.durationMins ?? durationFromCategory(category, seed);
    const ratings = ratingProfile(seed, category, baseCrowd);

    return {
      id: `mock-poi-taxonomy-${template.id}`,
      name: sanitizeString(template.name),
      district: archetype.name,
      districtId: archetype.id,
      category,
      subCategory: template.subCategory,
      playGroups,
      tags: unique([template.category, template.subCategory ?? "", ...(template.environmentTags ?? []), category], 12),
      suitableFor: unique(template.suitableFor ?? archetype.suitableFor, 10),
      notSuitableFor: unique(template.riskTags ?? archetype.notSuitableFor, 10),
      riskTags: unique(template.riskTags ?? [], 10),
      environmentTags: unique(template.environmentTags ?? [], 10),
      avgCost: template.avgCost ?? costFromCategory(category, seed),
      durationMinutes: durationMins,
      durationMins,
      rating: ratings.rating,
      reviewCount: ratings.reviewCount,
      popularityScore: ratings.popularityScore,
      qualityScore: ratings.qualityScore,
      location: { lat: 0, lng: 0 },
      addressHint: `${archetype.name} · ${category} · ${road.chineseName}生活界面`,
      reservationRequired,
      timeWindowFit: normalizeTimeWindowFit(template.timeWindowFit),
      weatherSensitive,
      ageRange,
      equipmentRequired,
      equipmentNotes,
      noiseLevel: template.noiseLevel ?? "medium",
      energyLevel: template.energyLevel ?? "medium",
      groupSizeFit: template.groupSizeFit ?? "1-6",
      isMainActivity,
      isSupportService,
      outdoorExposure: template.outdoorExposure ?? (indoorOutdoor === "outdoor" ? "high" : "low"),
      notesForAgent: template.notesForAgent ?? [],
      indoorOutdoor,
      crowdLevelBase: baseCrowd,
      confidence: "高",
      sourceSampleIds: [`taxonomy-${template.id}`],
      coordinate: coordinateInDistrict(archetype, seed),
      nearestStationId: stationInfo.id,
      walkMinutesToStation,
      nearestRoadId: road.id,
      accessibilityLevel: stationInfo.isInterchange || walkMinutesToStation <= 8 ? "high" : "medium",
      transportTips: unique([
        `靠近 ${stationInfo.name}，适合轨道到达。`,
        reservationRequired ? "建议提前确认预约、票务或场地。" : "可作为灵活补位点。",
        equipmentRequired ? equipmentNotes : "",
        weatherSensitive === "high" ? "天气变化会影响体验。" : ""
      ], 5),
      ...ecology,
      environmentalLimits: {
        ...ecology.environmentalLimits!,
        weatherSensitive,
        acousticProfile: template.noiseLevel === "high" ? "loud" : template.noiseLevel === "low" ? "quiet" : "medium",
        seatingComfort: template.energyLevel === "low" || category === "放松疗愈" ? "high" : "medium",
        indoorConnection: archetype.id === "halo-district" || indoorOutdoor === "indoor"
      },
      agentOperationalRules: {
        ...ecology.agentOperationalRules!,
        avoidWhen: unique([
          ...(ecology.agentOperationalRules?.avoidWhen ?? []),
          isSupportService ? "主玩法路线" : "",
          template.notesForAgent?.includes("duration_guard_min_180") ? "短于3小时的方案" : "",
          template.category === "sports_active" ? "低体力或不想出汗" : "",
          template.category === "outdoor_nature" ? "雨天或高温" : "",
          template.category === "relax_healing" ? "未成年人同行" : ""
        ], 10),
        preferWhen: unique([
          ...(ecology.agentOperationalRules?.preferWhen ?? []),
          template.category,
          template.subCategory ?? "",
          template.category === "sports_active" ? "明确想运动或释放压力" : "",
          template.category === "family_kids" ? "亲子或家庭半日" : "",
          template.category === "outdoor_nature" ? "晴天或想散步" : "",
          template.category === "relax_healing" ? "累了、少走路或想放松" : ""
        ], 10)
      },
      factualReviewSignals: {
        pros: unique([...(template.suitableFor ?? []), ...(template.environmentTags ?? []), template.subCategory ?? ""], 10),
        cons: unique(template.riskTags ?? [], 10),
        hiddenFriction: unique([
          ...(template.riskTags ?? []),
          equipmentRequired ? equipmentNotes : "",
          durationMins >= 180 ? "长时项目，不适合短方案硬塞" : "",
          isSupportService ? "服务支持点不能作为主玩法" : "",
          weatherSensitive === "high" ? "天气会直接影响体验" : ""
        ], 10)
      }
    };
  });
}


function softRectBoundary(center: { x: number; y: number }, width: number, height: number) {
  const x1 = center.x - width / 2;
  const x2 = center.x + width / 2;
  const y1 = center.y - height / 2;
  const y2 = center.y + height / 2;
  const r = 28;
  return [
    { x: x1 + r, y: y1 },
    { x: x2 - r, y: y1 },
    { x: x2, y: y1 + r },
    { x: x2, y: y2 - r },
    { x: x2 - r, y: y2 },
    { x: x1 + r, y: y2 },
    { x: x1, y: y2 - r },
    { x: x1, y: y1 + r }
  ].map((point) => ({ x: Math.round(point.x), y: Math.round(point.y) }));
}

function buildCityDistricts(): SyntheticCityDistrict[] {
  return DISTRICT_ARCHETYPES.map((district) => ({
    id: district.id,
    name: district.name,
    englishName: district.englishName,
    role: district.role,
    vibe: district.vibe,
    centerPoint: district.centerPoint,
    boundary: softRectBoundary(district.centerPoint, district.size.width, district.size.height),
    adjacentDistricts: district.adjacentDistricts,
    mobilityProfile: district.mobilityProfile,
    trafficPressureProfile: district.trafficPressureProfile,
    recommendedTransitModes: district.recommendedTransitModes,
    urbanPlanningProfile: URBAN_PLANNING_PROFILES[district.id]
  }));
}

function buildRoadNetwork(): MockRoad[] {
  const roads: MockRoad[] = [
    {
      id: "road-asteria-ring",
      name: "Asteria Ring",
      chineseName: "星港环线",
      type: "ring",
      fromDistrict: "北环区",
      toDistrict: "铸光区",
      pathPoints: [
        { x: 360, y: 200 },
        { x: 680, y: 200 },
        { x: 1000, y: 200 },
        { x: 1120, y: 320 },
        { x: 1120, y: 500 },
        { x: 840, y: 500 },
        { x: 520, y: 660 },
        { x: 340, y: 520 },
        { x: 340, y: 400 },
        { x: 360, y: 200 }
      ],
      congestionBase: "medium",
      peakMultiplier: 1.35,
      notes: "城市主要环向骨架，连接北部生活、商业核心、门户、产业和文创片区。"
    },
    {
      id: "road-meridian-way",
      name: "Meridian Way",
      chineseName: "子午大道",
      type: "arterial",
      fromDistrict: "铸光区",
      toDistrict: "东门枢纽",
      pathPoints: [
        { x: 340, y: 430 },
        { x: 580, y: 430 },
        { x: 840, y: 430 },
        { x: 1040, y: 430 },
        { x: 1120, y: 510 }
      ],
      congestionBase: "medium",
      peakMultiplier: 1.28,
      notes: "东西向主轴，串联文创、青年娱乐、商业核心和门户。"
    },
    {
      id: "road-harbor-link",
      name: "Harbor Link",
      chineseName: "港湾联络线",
      type: "collector",
      fromDistrict: "绿港区",
      toDistrict: "环屿商圈",
      pathPoints: [
        { x: 1000, y: 200 },
        { x: 680, y: 200 },
        { x: 600, y: 280 },
        { x: 740, y: 420 },
        { x: 840, y: 420 }
      ],
      congestionBase: "medium",
      peakMultiplier: 1.22,
      notes: "生态外圈与家庭生活区进入商业核心的南北联络。"
    },
    {
      id: "road-forge-connector",
      name: "Forge Connector",
      chineseName: "创研联络线",
      type: "connector",
      fromDistrict: "创研区",
      toDistrict: "环屿商圈",
      pathPoints: [
        { x: 360, y: 640 },
        { x: 340, y: 520 },
        { x: 340, y: 400 },
        { x: 840, y: 420 }
      ],
      congestionBase: "low",
      peakMultiplier: 1.18,
      notes: "产业园、文创区与商业核心之间的工作日通勤和下班后连接。"
    },
    {
      id: "road-halo-walk-loop",
      name: "Halo Walk Loop",
      chineseName: "环屿慢行环",
      type: "pedestrian",
      fromDistrict: "环屿商圈",
      toDistrict: "环屿商圈",
      pathPoints: [
        { x: 760, y: 360 },
        { x: 920, y: 360 },
        { x: 940, y: 480 },
        { x: 760, y: 480 },
        { x: 760, y: 360 }
      ],
      congestionBase: "high",
      peakMultiplier: 1.5,
      notes: "商业核心内部慢行环，雨天可作为室内外过渡路径。"
    },
    {
      id: "road-east-gate-access",
      name: "East Gate Access",
      chineseName: "东门接驳道",
      type: "connector",
      fromDistrict: "东门枢纽",
      toDistrict: "环屿商圈",
      pathPoints: [
        { x: 1120, y: 500 },
        { x: 1040, y: 420 },
        { x: 840, y: 420 }
      ],
      congestionBase: "high",
      peakMultiplier: 1.55,
      notes: "门户到商业核心和主环路的接驳线，节假日车流波动大。"
    },
    {
      id: "road-lantern-street",
      name: "Lantern Street",
      chineseName: "灯巷街",
      type: "collector",
      fromDistrict: "霓巷区",
      toDistrict: "铸光区",
      pathPoints: [
        { x: 580, y: 440 },
        { x: 460, y: 440 },
        { x: 340, y: 440 }
      ],
      congestionBase: "medium",
      peakMultiplier: 1.3,
      notes: "夜食街区与文创片区之间的步行友好生活街。"
    },
    {
      id: "road-north-loop-corridor",
      name: "North Loop Corridor",
      chineseName: "北环生活廊",
      type: "collector",
      fromDistrict: "北环区",
      toDistrict: "静北区",
      pathPoints: [
        { x: 360, y: 240 },
        { x: 520, y: 240 },
        { x: 680, y: 240 }
      ],
      congestionBase: "low",
      peakMultiplier: 1.18,
      notes: "北部社区生活和家庭出行走廊。"
    },
    {
      id: "road-greenway-loop",
      name: "Greenway Loop",
      chineseName: "绿港慢行环",
      type: "pedestrian",
      fromDistrict: "绿港区",
      toDistrict: "绿港区",
      pathPoints: [
        { x: 900, y: 160 },
        { x: 1080, y: 160 },
        { x: 1080, y: 280 },
        { x: 900, y: 280 },
        { x: 900, y: 160 }
      ],
      congestionBase: "low",
      peakMultiplier: 1.1,
      notes: "生态外圈骑行与慢行路径，雨天体验下降。"
    },
    {
      id: "road-aurora-avenue",
      name: "Aurora Avenue",
      chineseName: "曦光大道",
      type: "arterial",
      fromDistrict: "北环区",
      toDistrict: "环屿商圈",
      pathPoints: [
        { x: 360, y: 200 },
        { x: 520, y: 360 },
        { x: 840, y: 420 }
      ],
      congestionBase: "medium",
      peakMultiplier: 1.25,
      notes: "北部生活区进入商业核心的放射走廊。"
    }
  ];
  return roads;
}

function buildTransitLines(): MockTransitLine[] {
  return [
    {
      id: "m1-amber",
      name: "M1 Amber Line",
      chineseName: "琥珀线",
      color: "#F59E0B",
      stations: ["north-loop-arena", "foundry-gate", "neon-crossing", "halo-center", "meridian-exchange", "east-gate-terminal"],
      pathPoints: [
        { x: 360, y: 200 },
        { x: 360, y: 320 },
        { x: 340, y: 340 },
        { x: 340, y: 394 },
        { x: 580, y: 394 },
        { x: 620, y: 394 },
        { x: 640, y: 414 },
        { x: 840, y: 414 },
        { x: 960, y: 414 },
        { x: 1040, y: 414 },
        { x: 1120, y: 494 }
      ],
      headwayMinutes: 6,
      serviceHours: "06:20-23:40",
      role: "门户—商圈—青年娱乐—文创—北部生活。"
    },
    {
      id: "m2-jade",
      name: "M2 Jade Line",
      chineseName: "翡翠线",
      color: "#10B981",
      stations: ["green-quay", "quiet-court", "north-pavilion", "halo-center", "east-gate-terminal"],
      pathPoints: [
        { x: 1000, y: 200 },
        { x: 680, y: 200 },
        { x: 600, y: 280 },
        { x: 740, y: 420 },
        { x: 840, y: 420 },
        { x: 1040, y: 420 },
        { x: 1120, y: 500 }
      ],
      headwayMinutes: 7,
      serviceHours: "06:30-23:20",
      role: "生态—安静家庭—北部生活—商圈—门户。"
    },
    {
      id: "m3-cobalt",
      name: "M3 Cobalt Line",
      chineseName: "钴蓝线",
      color: "#2563EB",
      stations: ["forge-commons", "foundry-south", "foundry-gate", "halo-center", "meridian-exchange", "east-gate-terminal"],
      pathPoints: [
        { x: 360, y: 640 },
        { x: 340, y: 620 },
        { x: 340, y: 520 },
        { x: 340, y: 406 },
        { x: 580, y: 406 },
        { x: 620, y: 406 },
        { x: 640, y: 426 },
        { x: 840, y: 426 },
        { x: 960, y: 426 },
        { x: 1040, y: 426 },
        { x: 1120, y: 506 }
      ],
      headwayMinutes: 8,
      serviceHours: "06:40-23:10",
      role: "产业—文创—商圈—东南门户。"
    }
  ];
}

function station(
  id: string,
  name: string,
  chineseName: string,
  district: string,
  coordinate: { x: number; y: number },
  lineIds: string[]
): MockTransitStation {
  return {
    id,
    name,
    chineseName,
    district,
    coordinate,
    lineIds,
    isInterchange: lineIds.length > 1,
    nearPoiIds: [],
    entryHints: ["出口指向清晰", "雨天优先选择有顶棚通道"],
    crowdProfile: lineIds.length > 1 ? "换乘客流高，周末和晚高峰需要预留时间。" : "常规客流，随片区活动强度波动。"
  };
}

function buildTransitStations(): MockTransitStation[] {
  return [
    station("foundry-gate", "Foundry Gate", "铸光门", "铸光区", { x: 340, y: 400 }, ["m1-amber", "m3-cobalt"]),
    station("neon-crossing", "Neon Crossing", "霓巷交汇", "霓巷区", { x: 580, y: 400 }, ["m1-amber"]),
    station("halo-center", "Halo Center", "环屿中心", "环屿商圈", { x: 840, y: 420 }, ["m1-amber", "m2-jade", "m3-cobalt"]),
    station("east-gate-terminal", "East Gate Terminal", "东门总站", "东门枢纽", { x: 1120, y: 500 }, ["m1-amber", "m2-jade", "m3-cobalt"]),
    station("north-loop-arena", "North Loop Arena", "北环场", "北环区", { x: 360, y: 200 }, ["m1-amber"]),
    station("quiet-court", "Quiet Court", "静庭", "静北区", { x: 680, y: 200 }, ["m2-jade"]),
    station("north-pavilion", "North Pavilion", "北亭", "静北区", { x: 600, y: 280 }, ["m2-jade"]),
    station("green-quay", "Green Quay", "绿港码头", "绿港区", { x: 1000, y: 200 }, ["m2-jade"]),
    station("forge-commons", "Forge Commons", "创研广场", "创研区", { x: 360, y: 640 }, ["m3-cobalt"]),
    station("meridian-exchange", "Meridian Exchange", "子午换乘", "环屿商圈", { x: 960, y: 420 }, ["m1-amber", "m3-cobalt"]),
    station("harbor-south", "Harbor South", "港南", "绿港区", { x: 960, y: 320 }, ["m2-jade"]),
    station("foundry-south", "Foundry South", "铸光南", "铸光区", { x: 340, y: 520 }, ["m3-cobalt"])
  ];
}

function categoryFromTemplate(template: PoiTemplateSeed, archetype: DistrictArchetype) {
  const text = [template.primaryCategory, template.sampleType, ...template.tags, ...archetype.tags].join(" ");
  return CATEGORY_RULES.find((rule) => includesAny(text, rule.keywords))?.category ?? "城市生活";
}

function generateSyntheticPoiName(template: PoiTemplateSeed, syntheticDistrict: DistrictArchetype, category: string, index: number) {
  const base = syntheticDistrict.namePool[index % syntheticDistrict.namePool.length];
  const round = Math.floor(index / syntheticDistrict.namePool.length);
  if (round === 0) return base;
  const suffixes: Record<string, string[]> = {
    餐饮与休息: ["二楼小厅", "慢坐店", "转角店"],
    社交娱乐: ["夜场", "小队版", "周末场"],
    家庭亲子: ["家庭场", "轻松场", "自然课"],
    户外放松: ["风岸点", "草坪边", "慢行站"],
    文化体验: ["新展厅", "小剧场", "影像间"],
    运动恢复: ["预约场", "晚间场", "轻练馆"],
    出行衔接: ["到达层", "短停点", "轻行店"]
  };
  return `${base}·${pick(suffixes[category] ?? ["周末点"], `${template.id}-${index}`, "周末点")}`;
}

function costFromCategory(category: string, seed: string) {
  const ranges: Record<string, [number, number]> = {
    餐饮与休息: [35, 150],
    社交娱乐: [70, 240],
    家庭亲子: [60, 220],
    户外放松: [0, 90],
    文化体验: [30, 180],
    运动恢复: [50, 180],
    出行衔接: [20, 120],
    城市生活: [30, 160]
  };
  const [min, max] = ranges[category] ?? [30, 160];
  return numberFromSeed(seed, min, max);
}

function durationFromCategory(category: string, seed: string) {
  const ranges: Record<string, [number, number]> = {
    餐饮与休息: [60, 120],
    社交娱乐: [100, 210],
    家庭亲子: [90, 180],
    户外放松: [90, 210],
    文化体验: [70, 160],
    运动恢复: [80, 150],
    出行衔接: [30, 90],
    城市生活: [60, 150]
  };
  const [min, max] = ranges[category] ?? [60, 150];
  return numberFromSeed(seed, min, max);
}

function ratingProfile(seed: string, category: string, crowd: SandboxCrowdLevel) {
  const qualityBand = numberFromSeed(`${seed}-quality-band`, 0, 100);
  const baseRating = qualityBand > 88 ? 4.7 : qualityBand < 12 ? 3.6 : 4.0;
  const ratingRange = qualityBand > 88 ? 0.2 : qualityBand < 12 ? 0.3 : 0.8;
  const rating = Number((baseRating + numberFromSeed(`${seed}-rating-v2`, 0, Math.round(ratingRange * 10)) / 10).toFixed(1));
  const reviewCount = numberFromSeed(`${seed}-review-count-v2`, crowd === "high" ? 500 : 50, crowd === "high" ? 3000 : 1600);
  const popularityScore = Math.max(18, Math.min(100, Math.round((reviewCount / 3000) * 72 + (crowd === "high" ? 18 : crowd === "medium" ? 10 : 4))));
  const confidenceBoost = reviewCount >= 500 ? 6 : reviewCount >= 180 ? 2 : -6;
  const qualityScore = Math.max(0, Math.min(100, Math.round((rating - 3.4) * 42 + confidenceBoost + (category === "出行衔接" ? -8 : 0))));
  return { rating, reviewCount, popularityScore, qualityScore };
}

function indoorOutdoor(category: string, archetype: DistrictArchetype): MockPOI["indoorOutdoor"] {
  if (category === "户外放松") return "outdoor";
  if (archetype.id === "green-harbor" || archetype.id === "foundry-quarter") return "mixed";
  return "indoor";
}

function crowdLevel(archetype: DistrictArchetype, category: string, traffic?: TrafficRuleSeed): SandboxCrowdLevel {
  const text = `${archetype.trafficPressureProfile} ${category} ${traffic?.rawInfo ?? ""}`;
  if (includesAny(text, ["拥挤", "集中", "排队", "高峰", "热门"])) return "high";
  if (includesAny(text, ["商圈", "亲子", "餐", "演出", "夜"])) return "medium";
  return "low";
}

function nearestStation(stations: MockTransitStation[], districtName: string) {
  return stations.find((item) => item.district === districtName) ?? stations[0];
}

function nearestRoad(roads: MockRoad[], districtName: string) {
  return roads.find((road) => road.fromDistrict === districtName || road.toDistrict === districtName) ?? roads[0];
}

function coordinateInDistrict(archetype: DistrictArchetype, seed: string) {
  return {
    x: Math.round(archetype.centerPoint.x + numberFromSeed(`${seed}-x`, -archetype.size.width / 2 + 35, archetype.size.width / 2 - 35)),
    y: Math.round(archetype.centerPoint.y + numberFromSeed(`${seed}-y`, -archetype.size.height / 2 + 30, archetype.size.height / 2 - 30))
  };
}

function ecologyForPoi(
  archetype: DistrictArchetype,
  category: string,
  baseCrowd: SandboxCrowdLevel,
  reservationRequired: boolean,
  walkMinutesToStation: number,
  review?: ReviewRuleSeed
): Pick<MockPOI, "environmentalLimits" | "agentOperationalRules" | "factualReviewSignals"> {
  const isOutdoor = category === "户外放松" || archetype.id === "green-harbor";
  const isSocial = category === "社交娱乐";
  const isFood = category === "餐饮与休息";
  const isQuiet = archetype.id === "quiet-north" || category === "文化体验";
  const parkingStress: NonNullable<MockPOI["environmentalLimits"]>["parkingStress"] =
    archetype.id === "foundry-quarter" ? "extreme" :
    archetype.id === "east-gate-hub" || archetype.id === "halo-district" || archetype.id === "green-harbor" ? "high" :
    archetype.id === "forge-park" ? "low" : "medium";
  const weatherSensitive: NonNullable<MockPOI["environmentalLimits"]>["weatherSensitive"] =
    isOutdoor ? "high" : archetype.id === "halo-district" ? "low" : archetype.id === "foundry-quarter" ? "medium" : "medium";
  const acousticProfile: NonNullable<MockPOI["environmentalLimits"]>["acousticProfile"] =
    isSocial || archetype.id === "neon-lane" || archetype.id === "foundry-quarter" ? "loud" :
    isQuiet ? "quiet" :
    category === "运动恢复" ? "medium" : "medium";
  const seatingComfort: NonNullable<MockPOI["environmentalLimits"]>["seatingComfort"] =
    archetype.id === "halo-district" || archetype.id === "quiet-north" ? "high" :
    archetype.id === "neon-lane" ? "medium" :
    isOutdoor ? "low" : "medium";
  const queueExposure: NonNullable<MockPOI["environmentalLimits"]>["queueExposure"] =
    baseCrowd === "low" ? "none" :
    archetype.id === "halo-district" ? "covered" :
    archetype.id === "green-harbor" ? "outdoor" :
    archetype.id === "neon-lane" || archetype.id === "foundry-quarter" ? "semi_covered" : "covered";
  const indoorConnection = archetype.id === "halo-district" || (!isOutdoor && weatherSensitive === "low");
  const rainyDayPriorityScore =
    weatherSensitive === "low" ? 88 :
    weatherSensitive === "medium" ? 56 : 22;
  const reservationCriticality: NonNullable<MockPOI["agentOperationalRules"]>["reservationCriticality"] =
    reservationRequired && baseCrowd === "high" ? "high" : reservationRequired ? "medium" : "low";
  const avoidWhen = unique([
    weatherSensitive === "high" ? "雨天" : "",
    acousticProfile === "loud" ? "低能量聊天局" : "",
    parkingStress === "extreme" || parkingStress === "high" ? "自驾出行" : "",
    archetype.id === "forge-park" ? "周末专程热闹局" : "",
    baseCrowd === "high" ? "临时不排队需求" : ""
  ], 6);
  const preferWhen = unique([
    archetype.id === "halo-district" ? "雨天稳妥集合" : "",
    archetype.id === "foundry-quarter" ? "朋友局热场" : "",
    archetype.id === "neon-lane" ? "预算敏感的不冷场局" : "",
    archetype.id === "green-harbor" ? "晴天亲子慢行" : "",
    archetype.id === "quiet-north" ? "长辈或低体力同行" : "",
    archetype.id === "north-loop" ? "运动或熟人局" : "",
    archetype.id === "forge-park" ? "工作日下班后轻聚" : "",
    archetype.id === "east-gate-hub" ? "外地朋友带行李衔接" : ""
  ], 6);

  return {
    environmentalLimits: {
      hasOutdoorSeating: isOutdoor || archetype.id === "foundry-quarter",
      weatherSensitive,
      acousticProfile,
      seatingComfort,
      stationWalkMeters: walkMinutesToStation * 80,
      indoorConnection,
      queueExposure,
      parkingStress
    },
    agentOperationalRules: {
      rainyDayPriorityScore,
      crowdWarningThreshold: baseCrowd === "high" ? "周末下午达到高拥挤提醒" : "饭点或活动后触发提醒",
      reservationCriticality,
      fallbackPoiIds: [],
      avoidWhen,
      preferWhen
    },
    factualReviewSignals: {
      pros: unique([...(review?.positiveKeywords ?? []).slice(0, 3), ...preferWhen], 6),
      cons: unique([...(review?.negativeKeywords ?? []).slice(0, 3), ...avoidWhen], 6),
      hiddenFriction: unique([
        queueExposure !== "none" ? `${queueExposure === "outdoor" ? "户外" : queueExposure === "semi_covered" ? "半室外" : "有遮挡"}排队会影响体感` : "",
        parkingStress === "extreme" || parkingStress === "high" ? "停车压力高，不适合把自驾当默认方案" : "",
        acousticProfile === "loud" ? "声学环境偏吵，不适合安静聊天" : "",
        walkMinutesToStation >= 10 ? `从最近站点步行约 ${walkMinutesToStation * 80} 米` : "",
        reservationCriticality === "high" ? "热门时段预约优先级高" : ""
      ], 6)
    }
  };
}

function buildMockPois(
  templates: PoiTemplateSeed[],
  reviewRules: ReviewRuleSeed[],
  trafficRules: TrafficRuleSeed[],
  scenarios: ScenarioSeed[],
  roads: MockRoad[],
  stations: MockTransitStation[]
): MockPOI[] {
  const reviewBySampleId = new Map(reviewRules.map((rule) => [rule.sourceSampleId, rule]));
  const trafficBySampleId = new Map(trafficRules.map((rule) => [rule.sourceSampleId, rule]));
  return DISTRICT_ARCHETYPES.flatMap((archetype) => {
    const districtTemplates = templates.filter((template) => template.district === archetype.sourceDistrict);
    return Array.from({ length: archetype.targetPoiCount }, (_, index) => {
      const template = districtTemplates[index % districtTemplates.length] ?? templates[index % templates.length];
      const category = categoryFromTemplate(template, archetype);
      const seed = `${archetype.id}-${index}-${template.id}`;
      const traffic = trafficBySampleId.get(template.sourceSampleId);
      const review = reviewBySampleId.get(template.sourceSampleId);
      const stationInfo = nearestStation(stations, archetype.name);
      const road = nearestRoad(roads, archetype.name);
      let playGroups = unique([
        ...scenarios.filter((scenario) => scenario.poiTemplateIds.includes(template.id)).map((scenario) => scenario.name),
        archetype.tags.includes("朋友局") || archetype.tags.includes("夜食") ? "朋友局" : "",
        archetype.tags.includes("家庭") || archetype.tags.includes("亲子") ? "亲子局" : "",
        category === "文化体验" ? "外地朋友局" : "",
        category === "餐饮与休息" ? "低能量放松局" : ""
      ], 5);
      if (archetype.id === "forge-park") playGroups = unique(["低能量放松局", "长辈局", category === "运动恢复" ? "朋友局" : ""], 4);
      if (archetype.id === "east-gate-hub") playGroups = unique(["外地朋友局", "低能量放松局"], 4);
      const id = `mock-poi-${archetype.id}-${String(index + 1).padStart(2, "0")}`;
      const baseCrowd = crowdLevel(archetype, category, traffic);
      const reservationRequired = Boolean(traffic?.reservation.matched || (["社交娱乐", "家庭亲子", "运动恢复", "文化体验"].includes(category) && numberFromSeed(seed, 0, 10) > 5));
      const walkMinutesToStation = numberFromSeed(`${seed}-walk`, 3, 18);
      const ecology = ecologyForPoi(archetype, category, baseCrowd, reservationRequired, walkMinutesToStation, review);
      const ratings = ratingProfile(seed, category, baseCrowd);
      return {
        id,
        name: generateSyntheticPoiName(template, archetype, category, index),
        district: archetype.name,
        districtId: archetype.id,
        category,
        playGroups: playGroups.length ? playGroups : ["朋友局"],
        tags: unique([...archetype.tags, category, ...(review?.positiveKeywords ?? []).slice(0, 2)], 10),
        suitableFor: unique(archetype.suitableFor, 8),
        notSuitableFor: unique(archetype.notSuitableFor, 6),
        riskTags: unique(archetype.notSuitableFor, 6),
        environmentTags: unique(archetype.tags, 8),
        avgCost: costFromCategory(category, seed),
        durationMinutes: durationFromCategory(category, seed),
        durationMins: durationFromCategory(category, seed),
        rating: ratings.rating,
        reviewCount: ratings.reviewCount,
        popularityScore: ratings.popularityScore,
        qualityScore: ratings.qualityScore,
        location: { lat: 0, lng: 0 },
        addressHint: `${archetype.name} · ${category} · ${road.chineseName}生活界面`,
        reservationRequired,
        timeWindowFit: category === "社交娱乐" ? ["evening", "night"] : category === "餐饮与休息" ? ["lunch", "dinner", "afternoon"] : ["morning", "afternoon", "evening"],
        weatherSensitive: ecology.environmentalLimits?.weatherSensitive,
        ageRange: category === "家庭亲子" ? ["3-5", "5-8", "8-12"] : ["adult"],
        equipmentRequired: category === "运动恢复",
        equipmentNotes: category === "运动恢复" ? "建议提前确认装备、鞋服和场地预约。" : "",
        noiseLevel: ecology.environmentalLimits?.acousticProfile === "loud" ? "high" : ecology.environmentalLimits?.acousticProfile === "quiet" ? "low" : "medium",
        energyLevel: category === "运动恢复" || category === "户外放松" ? "high" : category === "餐饮与休息" ? "low" : "medium",
        groupSizeFit: category === "社交娱乐" ? "3-8" : category === "家庭亲子" ? "2-4" : "1-6",
        isMainActivity: category !== "出行衔接",
        isSupportService: category === "出行衔接",
        indoorOutdoor: indoorOutdoor(category, archetype),
        crowdLevelBase: baseCrowd,
        confidence: template.confidence || "中",
        sourceSampleIds: [`archetype-${String(hashString(template.sourceSampleId)).slice(0, 8)}`],
        coordinate: coordinateInDistrict(archetype, seed),
        nearestStationId: stationInfo.id,
        walkMinutesToStation,
        nearestRoadId: road.id,
        accessibilityLevel: stationInfo.isInterchange || archetype.id === "halo-district" ? "high" : baseCrowd === "high" ? "medium" : "high",
        transportTips: unique([
          `靠近 ${stationInfo.name}，适合轨道到达。`,
          baseCrowd === "high" ? "周末人流集中，建议错峰进入。" : "短步行接驳稳定。",
          reservationRequired ? "热门时段建议提前确认预约。" : "可作为灵活补位点。"
        ], 4),
        ...ecology
      };
    });
  });
}

type SupplementalPoiSpec = {
  id: string;
  name: string;
  districtId: string;
  category: string;
  subCategory?: string;
  playGroups: string[];
  tags: string[];
  scenarioTags?: string[];
  audienceTags?: string[];
  contextTags?: string[];
  suitableFor: string[];
  riskTags: string[];
  avgCost: number;
  durationMins: number;
  reservationRequired: boolean;
  timeWindowFit: string[];
  weatherSensitive: "low" | "medium" | "high";
  ageRange: string[];
  equipmentRequired?: boolean;
  equipmentNotes?: string;
  noiseLevel: "low" | "medium" | "high";
  energyLevel: "low" | "medium" | "high";
  groupSizeFit: string;
  cuisineType?: string;
  indoorOutdoor: MockPOI["indoorOutdoor"];
  hasShade?: boolean;
  restroomNearby?: boolean;
  parkingFriendly?: boolean;
  seatingAvailable?: boolean;
  petFriendly?: boolean;
};

const SUPPLEMENTAL_POI_SPECS: SupplementalPoiSpec[] = [
  {
    id: "mock-poi-supp-essential-dental-01",
    name: "环屿微笑口腔诊所",
    districtId: "halo-district",
    category: "本地必要服务",
    subCategory: "口腔诊所",
    playGroups: ["essential_life_service"],
    scenarioTags: ["必要事项", "本地生活", "临时处理"],
    audienceTags: ["adult", "family", "solo"],
    contextTags: ["reservation_needed", "morning", "afternoon"],
    tags: ["洗牙", "牙疼", "补牙", "临时检查", "口腔"],
    suitableFor: ["洗牙", "牙疼", "补牙", "临时检查"],
    riskTags: ["必须预约", "价格差异大", "等候", "部分项目耗时长"],
    avgCost: 220,
    durationMins: 90,
    reservationRequired: true,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "low",
    ageRange: ["adult", "family"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-2",
    indoorOutdoor: "indoor",
  },
  {
    id: "mock-poi-supp-essential-dental-02",
    name: "静北安齿牙科诊所",
    districtId: "quiet-north",
    category: "本地必要服务",
    subCategory: "牙科诊所",
    playGroups: ["essential_life_service"],
    scenarioTags: ["必要事项", "本地生活", "临时处理"],
    audienceTags: ["adult", "elder", "family", "solo"],
    contextTags: ["reservation_needed", "morning", "afternoon"],
    tags: ["洗牙", "牙疼", "补牙", "口腔检查"],
    suitableFor: ["洗牙", "牙疼", "补牙", "临时检查"],
    riskTags: ["必须预约", "价格差异大", "等候", "部分项目耗时长"],
    avgCost: 180,
    durationMins: 80,
    reservationRequired: true,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "low",
    ageRange: ["adult", "elder", "family"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-2",
    indoorOutdoor: "indoor",
  },
  {
    id: "mock-poi-supp-essential-pharmacy-01",
    name: "环屿安心药房",
    districtId: "halo-district",
    category: "本地必要服务",
    subCategory: "药店",
    playGroups: ["essential_life_service"],
    scenarioTags: ["必要事项", "本地生活", "临时处理"],
    audienceTags: ["adult", "family", "solo"],
    contextTags: ["quick_stop", "rainy_day", "emergency"],
    tags: ["买药", "感冒药", "创可贴", "应急用品", "雨具"],
    suitableFor: ["买药", "雨具", "创可贴", "应急用品"],
    riskTags: ["药品库存不确定", "处方药限制"],
    avgCost: 35,
    durationMins: 15,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult", "family", "solo"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-3",
    indoorOutdoor: "indoor",
  },
  {
    id: "mock-poi-supp-essential-pharmacy-02",
    name: "东门快达药店",
    districtId: "east-gate-hub",
    category: "本地必要服务",
    subCategory: "药店",
    playGroups: ["essential_life_service"],
    scenarioTags: ["必要事项", "本地生活", "临时处理"],
    audienceTags: ["adult", "family", "solo"],
    contextTags: ["quick_stop", "emergency"],
    tags: ["买药", "感冒药", "创可贴", "应急用品"],
    suitableFor: ["买药", "创可贴", "临时应急"],
    riskTags: ["药品库存不确定", "处方药限制"],
    avgCost: 30,
    durationMins: 12,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult", "family", "solo"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-3",
    indoorOutdoor: "indoor",
  },
  {
    id: "mock-poi-supp-essential-clinic-01",
    name: "北环轻检体检中心",
    districtId: "north-loop",
    category: "本地必要服务",
    subCategory: "体检中心",
    playGroups: ["essential_life_service"],
    scenarioTags: ["必要事项", "本地生活", "临时处理"],
    audienceTags: ["adult", "elder", "solo"],
    contextTags: ["reservation_needed", "morning"],
    tags: ["体检", "证件", "空腹", "检查"],
    suitableFor: ["体检", "常规检查"],
    riskTags: ["需要证件", "空腹/检查要求", "排队"],
    avgCost: 320,
    durationMins: 120,
    reservationRequired: true,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "low",
    ageRange: ["adult", "elder"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-2",
    indoorOutdoor: "indoor",
  },
  {
    id: "mock-poi-supp-essential-clinic-02",
    name: "静北社区普通诊所",
    districtId: "quiet-north",
    category: "本地必要服务",
    subCategory: "普通诊所",
    playGroups: ["essential_life_service"],
    scenarioTags: ["必要事项", "本地生活", "临时处理"],
    audienceTags: ["adult", "elder", "family", "solo"],
    contextTags: ["reservation_needed", "morning", "afternoon"],
    tags: ["看诊", "诊所", "临时检查", "证件"],
    suitableFor: ["看诊", "普通诊疗", "临时检查"],
    riskTags: ["需要证件", "检查要求", "排队"],
    avgCost: 90,
    durationMins: 75,
    reservationRequired: true,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "low",
    ageRange: ["adult", "elder", "family"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-2",
    indoorOutdoor: "indoor",
  },
  {
    id: "mock-poi-supp-essential-hair-01",
    name: "霓巷清剪理发店",
    districtId: "neon-lane",
    category: "本地必要服务",
    subCategory: "理发店",
    playGroups: ["essential_life_service"],
    scenarioTags: ["必要事项", "本地生活", "临时处理"],
    audienceTags: ["adult", "solo", "friends"],
    contextTags: ["reservation_needed", "afternoon", "evening"],
    tags: ["理发", "剪头发", "护理"],
    suitableFor: ["理发", "剪头发", "造型护理"],
    riskTags: ["服务质量波动", "价格不透明", "等待"],
    avgCost: 98,
    durationMins: 75,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult"],
    noiseLevel: "medium",
    energyLevel: "low",
    groupSizeFit: "1-1",
    indoorOutdoor: "indoor",
  },
  {
    id: "mock-poi-supp-essential-nail-01",
    name: "环屿指尖美甲店",
    districtId: "halo-district",
    category: "本地必要服务",
    subCategory: "美甲店",
    playGroups: ["essential_life_service"],
    scenarioTags: ["必要事项", "本地生活", "临时处理"],
    audienceTags: ["adult", "solo", "friends"],
    contextTags: ["reservation_needed", "afternoon", "evening"],
    tags: ["美甲", "护理", "预约"],
    suitableFor: ["美甲", "护理"],
    riskTags: ["服务质量波动", "价格不透明", "等待"],
    avgCost: 138,
    durationMins: 100,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-2",
    indoorOutdoor: "indoor",
  },
  {
    id: "mock-poi-supp-essential-pet-hospital-01",
    name: "绿港安心宠物医院",
    districtId: "green-harbor",
    category: "本地必要服务",
    subCategory: "宠物医院",
    playGroups: ["essential_life_service"],
    scenarioTags: ["必要事项", "本地生活", "临时处理"],
    audienceTags: ["adult", "solo", "family"],
    contextTags: ["reservation_needed", "pet_friendly", "afternoon"],
    tags: ["宠物医院", "带狗", "带猫", "宠物看诊"],
    suitableFor: ["宠物看诊", "带宠物出行"],
    riskTags: ["宠物应激", "等候", "交通受限"],
    avgCost: 260,
    durationMins: 90,
    reservationRequired: true,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "low",
    ageRange: ["adult", "family"],
    noiseLevel: "medium",
    energyLevel: "low",
    groupSizeFit: "1-2",
    indoorOutdoor: "indoor",
    petFriendly: true,
  },
  {
    id: "mock-poi-supp-essential-pet-hospital-02",
    name: "静北小尾巴宠物医院",
    districtId: "quiet-north",
    category: "本地必要服务",
    subCategory: "宠物医院",
    playGroups: ["essential_life_service"],
    scenarioTags: ["必要事项", "本地生活", "临时处理"],
    audienceTags: ["adult", "solo", "family"],
    contextTags: ["reservation_needed", "pet_friendly", "afternoon"],
    tags: ["宠物医院", "带狗", "带猫", "宠物看诊"],
    suitableFor: ["宠物看诊", "带宠物出行"],
    riskTags: ["宠物应激", "等候", "交通受限"],
    avgCost: 240,
    durationMins: 90,
    reservationRequired: true,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "low",
    ageRange: ["adult", "family"],
    noiseLevel: "medium",
    energyLevel: "low",
    groupSizeFit: "1-2",
    indoorOutdoor: "indoor",
    petFriendly: true,
  },
  {
    id: "mock-poi-supp-essential-pet-groom-01",
    name: "北环毛孩子洗护站",
    districtId: "north-loop",
    category: "本地必要服务",
    subCategory: "宠物洗护",
    playGroups: ["essential_life_service"],
    scenarioTags: ["必要事项", "本地生活", "临时处理"],
    audienceTags: ["adult", "solo", "family"],
    contextTags: ["reservation_needed", "pet_friendly", "afternoon"],
    tags: ["宠物洗护", "带狗", "宠物友好"],
    suitableFor: ["宠物洗护", "带宠物出行"],
    riskTags: ["宠物应激", "等候", "交通受限"],
    avgCost: 120,
    durationMins: 70,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult", "family"],
    noiseLevel: "medium",
    energyLevel: "low",
    groupSizeFit: "1-2",
    indoorOutdoor: "indoor",
    petFriendly: true,
  },
  {
    id: "mock-poi-supp-essential-pet-cafe-01",
    name: "绿港尾巴咖啡",
    districtId: "green-harbor",
    category: "本地必要服务",
    subCategory: "宠物友好咖啡",
    playGroups: ["essential_life_service"],
    scenarioTags: ["必要事项", "本地生活", "临时处理"],
    audienceTags: ["adult", "solo", "family"],
    contextTags: ["pet_friendly", "afternoon", "low_energy"],
    tags: ["宠物友好咖啡", "带狗", "带猫", "低强度休息"],
    suitableFor: ["带宠物出行", "宠物友好休息"],
    riskTags: ["宠物应激", "等候", "交通受限"],
    avgCost: 68,
    durationMins: 60,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult", "family"],
    noiseLevel: "medium",
    energyLevel: "low",
    groupSizeFit: "1-3",
    indoorOutdoor: "indoor",
    petFriendly: true,
  },
  {
    id: "mock-poi-supp-social-ktv",
    name: "夜弦迷你 K 房",
    districtId: "neon-lane",
    category: "社交娱乐",
    playGroups: ["social_entertainment", "朋友局", "birthday_party", "生日局"],
    tags: ["KTV", "多人聚会", "不冷场", "夜间活跃"],
    suitableFor: ["年轻朋友", "生日局", "多人聚会", "想互动的人"],
    riskTags: ["吵", "需要预约", "周末满场", "套餐复杂"],
    avgCost: 96,
    durationMins: 150,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening", "night"],
    weatherSensitive: "low",
    ageRange: ["adult"],
    noiseLevel: "high",
    energyLevel: "medium",
    groupSizeFit: "3-8",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-social-boardgame",
    name: "桌边计划 Plus",
    districtId: "neon-lane",
    category: "社交娱乐",
    playGroups: ["social_entertainment", "朋友局", "low_energy"],
    tags: ["桌游", "互动", "朋友聚会", "雨天友好"],
    suitableFor: ["朋友小组", "不想冷场的人", "雨天临时安排"],
    riskTags: ["时长可能变长", "需要人数", "周末满桌"],
    avgCost: 58,
    durationMins: 150,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["teen", "adult"],
    noiseLevel: "medium",
    energyLevel: "low",
    groupSizeFit: "3-6",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-social-esports",
    name: "像素风暴电竞馆",
    districtId: "north-loop",
    category: "社交娱乐",
    playGroups: ["social_entertainment", "朋友局", "sports_active"],
    tags: ["电竞", "网咖", "组队", "年轻朋友"],
    suitableFor: ["朋友组队", "想互动的人", "预算敏感局"],
    riskTags: ["吵", "烟味风险", "久坐", "未成年人需确认规则"],
    avgCost: 46,
    durationMins: 120,
    reservationRequired: false,
    timeWindowFit: ["afternoon", "evening", "night"],
    weatherSensitive: "low",
    ageRange: ["teen", "adult"],
    noiseLevel: "high",
    energyLevel: "medium",
    groupSizeFit: "2-5",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-social-immersive",
    name: "雾门沉浸剧场",
    districtId: "foundry-quarter",
    category: "社交娱乐",
    playGroups: ["social_entertainment", "culture_entertainment", "朋友局"],
    tags: ["剧本杀", "密室沉浸", "强互动", "长时项目"],
    suitableFor: ["年轻朋友", "生日局", "想强互动的人"],
    riskTags: ["时长长", "需要预约", "人数要求", "不适合短方案"],
    avgCost: 168,
    durationMins: 210,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult"],
    noiseLevel: "medium",
    energyLevel: "medium",
    groupSizeFit: "4-8",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-social-mahjong-neon",
    name: "霓巷四方麻将馆",
    districtId: "neon-lane",
    category: "社交娱乐",
    subCategory: "麻将馆",
    playGroups: ["social_entertainment"],
    scenarioTags: ["朋友局", "熟人局", "不想冷场"],
    audienceTags: ["friends", "adult"],
    contextTags: ["reservation_needed", "afternoon", "evening"],
    tags: ["麻将馆", "棋牌", "熟人局", "不想冷场", "包间"],
    suitableFor: ["朋友四人局", "熟人局", "想互动但不想冷场的人"],
    riskTags: ["需要预约", "对人数有要求", "时长较长", "包间/桌费规则需确认", "可能有烟味或环境差异"],
    avgCost: 88,
    durationMins: 210,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult"],
    noiseLevel: "medium",
    energyLevel: "medium",
    groupSizeFit: "4-4",
    indoorOutdoor: "indoor",
  },
  {
    id: "mock-poi-supp-social-mahjong-halo",
    name: "环屿清风麻将馆",
    districtId: "halo",
    category: "社交娱乐",
    subCategory: "麻将馆",
    playGroups: ["social_entertainment"],
    scenarioTags: ["朋友局", "熟人局", "不想冷场"],
    audienceTags: ["friends", "adult"],
    contextTags: ["reservation_needed", "afternoon", "evening"],
    tags: ["麻将馆", "棋牌", "熟人局", "包间", "雨天友好"],
    suitableFor: ["朋友四人局", "熟人局", "雨天室内安排"],
    riskTags: ["需要预约", "对人数有要求", "时长较长", "包间/桌费规则需确认", "可能有烟味或环境差异"],
    avgCost: 108,
    durationMins: 210,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult"],
    noiseLevel: "medium",
    energyLevel: "medium",
    groupSizeFit: "4-4",
    indoorOutdoor: "indoor",
  },
  {
    id: "mock-poi-supp-social-chess-north",
    name: "北环方桌棋牌室",
    districtId: "north-loop",
    category: "社交娱乐",
    subCategory: "棋牌室",
    playGroups: ["social_entertainment"],
    scenarioTags: ["朋友局", "熟人局", "不想冷场"],
    audienceTags: ["friends", "adult"],
    contextTags: ["reservation_needed", "afternoon", "evening"],
    tags: ["棋牌室", "麻将", "熟人局", "包间"],
    suitableFor: ["三到四人熟人局", "朋友轻松聚会", "下班后放松"],
    riskTags: ["需要预约", "对人数有要求", "时长较长", "包间/桌费规则需确认", "可能有烟味或环境差异"],
    avgCost: 72,
    durationMins: 180,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult"],
    noiseLevel: "medium",
    energyLevel: "medium",
    groupSizeFit: "3-4",
    indoorOutdoor: "indoor",
  },
  {
    id: "mock-poi-supp-social-chess-foundry",
    name: "铸光慢牌棋牌室",
    districtId: "foundry",
    category: "社交娱乐",
    subCategory: "棋牌室",
    playGroups: ["social_entertainment"],
    scenarioTags: ["朋友局", "熟人局", "不想冷场"],
    audienceTags: ["friends", "adult"],
    contextTags: ["reservation_needed", "afternoon", "evening"],
    tags: ["棋牌室", "麻将", "熟人局", "工业风包间"],
    suitableFor: ["朋友四人局", "想坐下来玩久一点的人"],
    riskTags: ["需要预约", "对人数有要求", "时长较长", "包间/桌费规则需确认", "可能有烟味或环境差异"],
    avgCost: 92,
    durationMins: 210,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult"],
    noiseLevel: "medium",
    energyLevel: "medium",
    groupSizeFit: "4-4",
    indoorOutdoor: "indoor",
  },
  {
    id: "mock-poi-supp-culture-cinema",
    name: "环屿云幕影城",
    districtId: "halo-district",
    category: "文化体验",
    playGroups: ["culture_entertainment", "mall_safe_choice", "雨天局"],
    tags: ["电影院", "雨天友好", "时长明确", "可接餐饮"],
    suitableFor: ["情侣", "朋友", "低体力用户", "雨天安排"],
    riskTags: ["互动性弱", "场次限制", "散场人流"],
    avgCost: 52,
    durationMins: 130,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["teen", "adult", "family"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-4",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-culture-artspace",
    name: "红砖浮光展厅",
    districtId: "foundry-quarter",
    category: "文化体验",
    playGroups: ["culture_entertainment", "city_landmark", "朋友局"],
    tags: ["展览", "艺术空间", "拍照", "外地朋友"],
    suitableFor: ["朋友", "情侣", "独处", "外地朋友"],
    riskTags: ["展期变化", "人流集中", "停车困难"],
    avgCost: 68,
    durationMins: 90,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon", "evening"],
    weatherSensitive: "medium",
    ageRange: ["teen", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-4",
    indoorOutdoor: "mixed"
  },
  {
    id: "mock-poi-supp-culture-theater",
    name: "铸光黑盒小剧场",
    districtId: "foundry-quarter",
    category: "文化体验",
    playGroups: ["culture_entertainment", "social_entertainment", "birthday_party"],
    tags: ["小剧场", "演出空间", "夜间活动", "内容感"],
    suitableFor: ["朋友", "情侣", "想有内容的人"],
    riskTags: ["需要购票", "场次固定", "散场打车难"],
    avgCost: 128,
    durationMins: 110,
    reservationRequired: true,
    timeWindowFit: ["evening", "night"],
    weatherSensitive: "low",
    ageRange: ["adult"],
    noiseLevel: "medium",
    energyLevel: "medium",
    groupSizeFit: "1-6",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-culture-bookstore",
    name: "静北页间书房",
    districtId: "quiet-north",
    category: "文化体验",
    playGroups: ["culture_entertainment", "relax_healing", "elder_friendly"],
    tags: ["书店活动", "安静", "低噪音", "长辈友好"],
    suitableFor: ["独处", "长辈同行", "低能量用户", "朋友轻聊"],
    riskTags: ["惊喜感弱", "活动名额有限"],
    avgCost: 38,
    durationMins: 80,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "low",
    ageRange: ["teen", "adult", "elder"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-4",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-relax-teahouse",
    name: "云檐慢茶馆",
    districtId: "quiet-north",
    category: "放松疗愈",
    playGroups: ["relax_healing", "elder_friendly", "low_energy"],
    tags: ["茶馆", "安静", "座位舒适", "雨天友好"],
    suitableFor: ["低能量用户", "长辈", "情侣轻松局", "朋友松弛局"],
    riskTags: ["互动性弱", "不适合强热闹"],
    avgCost: 64,
    durationMins: 100,
    reservationRequired: false,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult", "elder"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-4",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-relax-foot",
    name: "轻氧足疗社 Plus",
    districtId: "halo-district",
    category: "放松疗愈",
    playGroups: ["relax_healing", "mall_safe_choice", "low_energy"],
    tags: ["足疗", "按摩", "饭后放松", "走累后恢复"],
    suitableFor: ["成人低能量", "走累后", "饭后", "等车前"],
    riskTags: ["不适合未成年人", "不适合饭点主活动", "需要确认预约"],
    avgCost: 138,
    durationMins: 90,
    reservationRequired: true,
    timeWindowFit: ["afternoon_late", "evening_after_dinner"],
    weatherSensitive: "low",
    ageRange: ["adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-3",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-relax-spa",
    name: "北环汗蒸轻浴馆",
    districtId: "north-loop",
    category: "放松疗愈",
    playGroups: ["relax_healing", "low_energy"],
    tags: ["洗浴", "汗蒸", "下班后", "恢复点"],
    suitableFor: ["成人", "下班后", "低能量放松"],
    riskTags: ["不适合未成年人", "耗时较长", "需要自带换洗"],
    avgCost: 118,
    durationMins: 150,
    reservationRequired: false,
    timeWindowFit: ["evening", "night"],
    weatherSensitive: "low",
    ageRange: ["adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-3",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-relax-pet",
    name: "软爪萌宠会客厅",
    districtId: "halo-district",
    category: "放松疗愈",
    playGroups: ["relax_healing", "mall_safe_choice", "朋友局"],
    tags: ["萌宠互动", "低强度休息", "雨天友好", "轻聊天"],
    suitableFor: ["低能量用户", "情侣轻松", "朋友松弛局"],
    riskTags: ["过敏风险", "需要卫生确认", "互动强度有限"],
    avgCost: 76,
    durationMins: 80,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["teen", "adult"],
    noiseLevel: "medium",
    energyLevel: "low",
    groupSizeFit: "1-4",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-sports-badminton",
    name: "北环羽毛球社 Pro",
    districtId: "north-loop",
    category: "运动恢复",
    playGroups: ["sports_active", "朋友局", "social_entertainment"],
    tags: ["羽毛球", "组队运动", "释放压力", "预约场地"],
    suitableFor: ["朋友组队", "情侣互动", "想运动的人"],
    riskTags: ["需要装备", "预约场地", "出汗", "体力门槛"],
    avgCost: 72,
    durationMins: 100,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["teen", "adult"],
    equipmentRequired: true,
    equipmentNotes: "建议运动鞋，可租借球拍，需提前预约场地。",
    noiseLevel: "medium",
    energyLevel: "high",
    groupSizeFit: "2-6",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-sports-basketball",
    name: "Loop Arena 半场篮球馆",
    districtId: "north-loop",
    category: "运动恢复",
    playGroups: ["sports_active", "朋友局"],
    tags: ["篮球", "球类场馆", "组队", "体力消耗"],
    suitableFor: ["朋友组队", "年轻人", "释放压力"],
    riskTags: ["需要装备", "出汗", "场地预约", "体力门槛"],
    avgCost: 88,
    durationMins: 120,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["teen", "adult"],
    equipmentRequired: true,
    equipmentNotes: "建议运动鞋和轻便衣物，场地高峰需预约。",
    noiseLevel: "high",
    energyLevel: "high",
    groupSizeFit: "4-10",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-sports-fitness",
    name: "创研轻运动馆",
    districtId: "forge-park",
    category: "运动恢复",
    playGroups: ["sports_active", "relax_healing"],
    tags: ["健身", "轻运动", "下班后", "释放压力"],
    suitableFor: ["下班后", "想动一动的人", "低压力运动"],
    riskTags: ["出汗", "装备要求", "周末氛围弱"],
    avgCost: 65,
    durationMins: 80,
    reservationRequired: false,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "low",
    ageRange: ["adult"],
    equipmentRequired: true,
    equipmentNotes: "建议轻便衣物和运动鞋。",
    noiseLevel: "medium",
    energyLevel: "medium",
    groupSizeFit: "1-4",
    indoorOutdoor: "indoor"
  },
  {
    id: "mock-poi-supp-sports-climb",
    name: "曦光攀岩体验点",
    districtId: "foundry-quarter",
    category: "运动恢复",
    playGroups: ["sports_active", "social_entertainment", "朋友局"],
    tags: ["攀岩", "运动体验", "互动", "释放压力"],
    suitableFor: ["年轻朋友", "情侣互动", "想释放压力的人"],
    riskTags: ["体力门槛", "装备要求", "预约体验", "不适合穿裙子"],
    avgCost: 118,
    durationMins: 110,
    reservationRequired: true,
    timeWindowFit: ["afternoon", "evening"],
    weatherSensitive: "medium",
    ageRange: ["teen", "adult"],
    equipmentRequired: true,
    equipmentNotes: "需穿运动鞋，可租护具，建议提前预约体验时段。",
    noiseLevel: "medium",
    energyLevel: "high",
    groupSizeFit: "2-6",
    indoorOutdoor: "mixed"
  },
  
    {
      "id": "mock-poi-supp-meal-sichuan-01",
      "name": "锦里小馆",
      "districtId": "quiet-north",
      "category": "餐饮与休息",
      "subCategory": "川菜",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "家常川菜",
        "长辈友好",
        "家庭",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 82,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "sichuan",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": true,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-sichuan-02",
      "name": "椒香川菜馆",
      "districtId": "neon-lane",
      "category": "餐饮与休息",
      "subCategory": "川菜",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "川菜",
        "朋友聚餐",
        "下饭",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 88,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "sichuan",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": false,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-hotpot-03",
      "name": "山城老火锅",
      "districtId": "neon-lane",
      "category": "餐饮与休息",
      "subCategory": "火锅",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "火锅",
        "朋友聚餐",
        "热闹",
        "晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 128,
      "durationMins": 75,
      "reservationRequired": true,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "hotpot",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": false,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-hotpot-04",
      "name": "蜀味铜锅火锅",
      "districtId": "halo-district",
      "category": "餐饮与休息",
      "subCategory": "火锅",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "火锅",
        "家庭",
        "晚餐",
        "商圈"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 138,
      "durationMins": 75,
      "reservationRequired": true,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "hotpot",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": false,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-cantonese-05",
      "name": "南园茶餐厅",
      "districtId": "halo-district",
      "category": "餐饮与休息",
      "subCategory": "餐厅",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "茶餐厅",
        "清淡",
        "长辈友好",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 78,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "cantonese",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": false,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-cantonese-06",
      "name": "港湾烧腊茶餐厅",
      "districtId": "east-gate-hub",
      "category": "餐饮与休息",
      "subCategory": "餐厅",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "烧腊",
        "茶餐厅",
        "快进快出",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 86,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "cantonese",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": false,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-hunan-07",
      "name": "湘遇小炒",
      "districtId": "neon-lane",
      "category": "餐饮与休息",
      "subCategory": "餐厅",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "湘菜",
        "小炒",
        "朋友聚餐",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 76,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "hunan",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": false,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-hunan-08",
      "name": "小湘厨",
      "districtId": "north-loop",
      "category": "餐饮与休息",
      "subCategory": "餐厅",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "湘菜",
        "家常",
        "社区聚餐",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 72,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "hunan",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": true,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-jiangzhe-09",
      "name": "江南小厨",
      "districtId": "quiet-north",
      "category": "餐饮与休息",
      "subCategory": "餐厅",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "江浙菜",
        "清淡",
        "长辈友好",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 92,
      "durationMins": 75,
      "reservationRequired": true,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "jiangzhe",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": true,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-jiangzhe-10",
      "name": "苏杭家宴",
      "districtId": "halo-district",
      "category": "餐饮与休息",
      "subCategory": "餐厅",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "江浙菜",
        "家庭聚餐",
        "长辈友好",
        "晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 118,
      "durationMins": 75,
      "reservationRequired": true,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "jiangzhe",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": false,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-western-11",
      "name": "Parkside Bistro",
      "districtId": "green-harbor",
      "category": "餐饮与休息",
      "subCategory": "轻餐",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "西餐",
        "简餐",
        "公园周边",
        "午餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 108,
      "durationMins": 75,
      "reservationRequired": true,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "western",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": true,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-western-12",
      "name": "蓝屋简餐",
      "districtId": "forge-park",
      "category": "餐饮与休息",
      "subCategory": "轻餐",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "简餐",
        "轻食",
        "工作日",
        "午餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 76,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "western",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": false,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-japanese_korean-13",
      "name": "青禾日料",
      "districtId": "halo-district",
      "category": "餐饮与休息",
      "subCategory": "餐厅",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "日料",
        "安静",
        "朋友",
        "晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 126,
      "durationMins": 75,
      "reservationRequired": true,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "japanese_korean",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": false,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-japanese_korean-14",
      "name": "首尔石锅饭",
      "districtId": "north-loop",
      "category": "餐饮与休息",
      "subCategory": "餐厅",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "韩餐",
        "石锅饭",
        "快餐",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 68,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "japanese_korean",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": true,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-family-15",
      "name": "家常院子",
      "districtId": "quiet-north",
      "category": "餐饮与休息",
      "subCategory": "家庭餐厅",
      "playGroups": [
        "mall_safe_choice",
        "family_kids"
      ],
      "tags": [
        "家常菜",
        "家庭",
        "长辈友好",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 72,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "family",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": true,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-family-16",
      "name": "四季家宴",
      "districtId": "green-harbor",
      "category": "餐饮与休息",
      "subCategory": "家庭餐厅",
      "playGroups": [
        "mall_safe_choice",
        "family_kids"
      ],
      "tags": [
        "家庭餐厅",
        "长辈友好",
        "停车友好",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 98,
      "durationMins": 75,
      "reservationRequired": true,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "family",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": true,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-kids_friendly-17",
      "name": "小熊家庭餐厅",
      "districtId": "halo-district",
      "category": "餐饮与休息",
      "subCategory": "家庭餐厅",
      "playGroups": [
        "mall_safe_choice",
        "family_kids"
      ],
      "tags": [
        "亲子友好",
        "儿童餐",
        "家庭",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 88,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "kids_friendly",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": false,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-kids_friendly-18",
      "name": "童趣轻食馆",
      "districtId": "north-loop",
      "category": "餐饮与休息",
      "subCategory": "家庭餐厅",
      "playGroups": [
        "mall_safe_choice",
        "family_kids"
      ],
      "tags": [
        "亲子友好",
        "轻食",
        "儿童座椅",
        "午餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 66,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "kids_friendly",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": true,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-light_meal-19",
      "name": "云朵轻食",
      "districtId": "halo-district",
      "category": "餐饮与休息",
      "subCategory": "轻餐",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "轻食",
        "清淡",
        "低负担",
        "午餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 58,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "light_meal",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": false,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-light_meal-20",
      "name": "木香咖啡",
      "districtId": "quiet-north",
      "category": "餐饮与休息",
      "subCategory": "轻餐",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "咖啡",
        "甜品",
        "轻餐",
        "休息"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 52,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "light_meal",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": true,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-bbq_picnic-21",
      "name": "湖畔烧烤营地",
      "districtId": "green-harbor",
      "category": "餐饮与休息",
      "subCategory": "烧烤野餐",
      "playGroups": [
        "mall_safe_choice",
        "outdoor_nature"
      ],
      "tags": [
        "烧烤",
        "野餐",
        "户外餐饮",
        "家庭"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 118,
      "durationMins": 75,
      "reservationRequired": true,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "high",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "bbq_picnic",
      "indoorOutdoor": "outdoor",
      "hasShade": true,
      "restroomNearby": true,
      "parkingFriendly": true,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-bbq_picnic-22",
      "name": "绿野野餐烧烤点",
      "districtId": "green-harbor",
      "category": "餐饮与休息",
      "subCategory": "烧烤野餐",
      "playGroups": [
        "mall_safe_choice",
        "outdoor_nature"
      ],
      "tags": [
        "烧烤",
        "野餐",
        "轻户外",
        "长辈友好"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 96,
      "durationMins": 75,
      "reservationRequired": true,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "high",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "bbq_picnic",
      "indoorOutdoor": "outdoor",
      "hasShade": true,
      "restroomNearby": true,
      "parkingFriendly": true,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-vegetarian-23",
      "name": "素心小厨",
      "districtId": "quiet-north",
      "category": "餐饮与休息",
      "subCategory": "素食餐厅",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "素食",
        "清淡",
        "长辈友好",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 68,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "vegetarian",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": true,
      "seatingAvailable": true
    },
    {
      "id": "mock-poi-supp-meal-vegetarian-24",
      "name": "清禾素食馆",
      "districtId": "halo-district",
      "category": "餐饮与休息",
      "subCategory": "素食餐厅",
      "playGroups": [
        "mall_safe_choice"
      ],
      "tags": [
        "素食",
        "清淡",
        "家庭",
        "午餐晚餐"
      ],
      "suitableFor": [
        "家庭",
        "长辈",
        "朋友",
        "饭点补给"
      ],
      "riskTags": [
        "饭点排队",
        "建议提前确认座位"
      ],
      "avgCost": 82,
      "durationMins": 75,
      "reservationRequired": false,
      "timeWindowFit": [
        "lunch",
        "dinner"
      ],
      "weatherSensitive": "low",
      "ageRange": [
        "family",
        "elder",
        "adult",
        "kids"
      ],
      "noiseLevel": "medium",
      "energyLevel": "low",
      "groupSizeFit": "2-8",
      "cuisineType": "vegetarian",
      "indoorOutdoor": "indoor",
      "hasShade": false,
      "restroomNearby": true,
      "parkingFriendly": false,
      "seatingAvailable": true
    },
  
  {
    id: "mock-poi-supp-outdoor-camp-01",
    name: "绿港风岸轻营地",
    districtId: "green-harbor",
    category: "户外放松",
    subCategory: "露营采摘",
    playGroups: ["outdoor_nature"],
    tags: ["露营", "营地", "家庭", "长辈友好", "天气好", "轻户外", "遮阴", "厕所"],
    suitableFor: ["家庭", "长辈", "天气好出行", "低强度户外"],
    riskTags: ["天气敏感", "停车需提前", "草地湿滑"],
    avgCost: 92,
    durationMins: 150,
    reservationRequired: true,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "2-6",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: true,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-camp-02",
    name: "松野自然营地",
    districtId: "green-harbor",
    category: "户外放松",
    subCategory: "露营采摘",
    playGroups: ["outdoor_nature"],
    tags: ["露营", "自然营地", "家庭", "长辈友好", "天气好", "轻户外", "休息亭"],
    suitableFor: ["家庭", "长辈", "自然教育", "半日户外"],
    riskTags: ["天气变化影响体验", "需要提前确认场地", "步行接驳"],
    avgCost: 108,
    durationMins: 160,
    reservationRequired: true,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "2-6",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: false,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-bbq-01",
    name: "湖岸野餐烧烤点",
    districtId: "green-harbor",
    category: "户外放松",
    subCategory: "烧烤野餐",
    playGroups: ["outdoor_nature"],
    tags: ["烧烤", "野餐", "湖边", "家庭", "长辈友好", "天气好"],
    suitableFor: ["家庭", "朋友", "长辈", "白天户外"],
    riskTags: ["天气敏感", "需要预约炉位", "油烟和清洁"],
    avgCost: 118,
    durationMins: 120,
    reservationRequired: true,
    timeWindowFit: ["lunch", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "medium",
    energyLevel: "low",
    groupSizeFit: "3-8",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: true,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-bbq-02",
    name: "草坪便携野餐区",
    districtId: "quiet-north",
    category: "户外放松",
    subCategory: "烧烤野餐",
    playGroups: ["outdoor_nature"],
    tags: ["野餐", "草坪", "家庭", "长辈友好", "低强度", "天气好"],
    suitableFor: ["家庭", "长辈", "轻户外", "不想太累"],
    riskTags: ["雨后草地湿", "座位有限", "垃圾自理"],
    avgCost: 58,
    durationMins: 100,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "2-6",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: false,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-park-01",
    name: "绿港缓坡公园草坪",
    districtId: "green-harbor",
    category: "户外放松",
    subCategory: "公园草坪",
    playGroups: ["outdoor_nature"],
    tags: ["公园", "草坪", "散步", "家庭", "长辈友好", "天气好", "遮阴"],
    suitableFor: ["家庭", "长辈", "低强度散步"],
    riskTags: ["晴天人多", "雨天不建议", "日晒"],
    avgCost: 20,
    durationMins: 90,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-6",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: true,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-park-02",
    name: "静北树影公园",
    districtId: "quiet-north",
    category: "户外放松",
    subCategory: "公园草坪",
    playGroups: ["outdoor_nature"],
    tags: ["公园", "林荫", "低强度", "家庭", "长辈友好", "天气好"],
    suitableFor: ["长辈", "家庭", "上午出发"],
    riskTags: ["雨天路面湿滑", "座位高峰不足"],
    avgCost: 18,
    durationMins: 85,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-5",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: false,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-lake-01",
    name: "风岸湖边散步线",
    districtId: "green-harbor",
    category: "户外放松",
    subCategory: "湖边散步路线",
    playGroups: ["outdoor_nature"],
    tags: ["湖边", "散步", "步道", "低强度", "长辈友好", "天气好"],
    suitableFor: ["长辈", "家庭", "饭后轻走"],
    riskTags: ["日晒", "雨天湿滑", "步行距离需控制"],
    avgCost: 15,
    durationMins: 80,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon", "evening"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-6",
    indoorOutdoor: "outdoor",
    hasShade: false,
    restroomNearby: true,
    parkingFriendly: true,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-lake-02",
    name: "绿港慢行湖廊",
    districtId: "green-harbor",
    category: "户外放松",
    subCategory: "湖边散步路线",
    playGroups: ["outdoor_nature"],
    tags: ["湖边", "慢行", "散步路线", "家庭", "长辈友好", "天气好"],
    suitableFor: ["家庭", "长辈", "轻徒步"],
    riskTags: ["连续步行", "雨天不稳", "需要遮阳"],
    avgCost: 22,
    durationMins: 95,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-6",
    indoorOutdoor: "outdoor",
    hasShade: false,
    restroomNearby: true,
    parkingFriendly: true,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-pick-01",
    name: "青穗采摘园",
    districtId: "green-harbor",
    category: "户外放松",
    subCategory: "采摘园",
    playGroups: ["outdoor_nature"],
    tags: ["采摘", "农场", "家庭", "长辈友好", "天气好", "轻户外"],
    suitableFor: ["家庭", "长辈", "自然教育"],
    riskTags: ["季节性", "泥地", "天气敏感"],
    avgCost: 86,
    durationMins: 120,
    reservationRequired: true,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "medium",
    groupSizeFit: "2-6",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: true,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-pick-02",
    name: "星岸果园采摘点",
    districtId: "green-harbor",
    category: "户外放松",
    subCategory: "采摘园",
    playGroups: ["outdoor_nature"],
    tags: ["采摘", "果园", "家庭", "长辈友好", "天气好"],
    suitableFor: ["家庭", "长辈", "晴天半日"],
    riskTags: ["季节限制", "停车高峰", "户外暴晒"],
    avgCost: 78,
    durationMins: 110,
    reservationRequired: true,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "medium",
    groupSizeFit: "2-6",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: true,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-farm-01",
    name: "禾光生态农场",
    districtId: "green-harbor",
    category: "户外放松",
    subCategory: "生态农场",
    playGroups: ["outdoor_nature"],
    tags: ["生态农场", "自然", "家庭", "长辈友好", "天气好", "低强度"],
    suitableFor: ["家庭", "长辈", "自然教育"],
    riskTags: ["天气敏感", "泥地", "停车需确认"],
    avgCost: 96,
    durationMins: 130,
    reservationRequired: true,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "2-6",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: true,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-farm-02",
    name: "慢田生态体验场",
    districtId: "quiet-north",
    category: "户外放松",
    subCategory: "生态农场",
    playGroups: ["outdoor_nature"],
    tags: ["生态农场", "自然体验", "家庭", "长辈友好", "天气好"],
    suitableFor: ["家庭", "长辈", "白天轻户外"],
    riskTags: ["场次需确认", "雨天泥泞", "步行接驳"],
    avgCost: 88,
    durationMins: 115,
    reservationRequired: true,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "2-6",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: false,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-hike-01",
    name: "杉影轻徒步路线",
    districtId: "quiet-north",
    category: "户外放松",
    subCategory: "轻徒步/散步路线",
    playGroups: ["outdoor_nature"],
    tags: ["轻徒步", "散步路线", "长辈友好", "天气好", "低强度"],
    suitableFor: ["长辈", "家庭", "天气好出行"],
    riskTags: ["步行距离需控制", "雨天湿滑", "需要休息点"],
    avgCost: 24,
    durationMins: 100,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-5",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: false,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-hike-02",
    name: "绿港林缘轻走线",
    districtId: "green-harbor",
    category: "户外放松",
    subCategory: "轻徒步/散步路线",
    playGroups: ["outdoor_nature"],
    tags: ["轻徒步", "林间", "散步路线", "家庭", "长辈友好"],
    suitableFor: ["家庭", "长辈", "低强度户外"],
    riskTags: ["连续步行", "雨天不建议", "需要防晒"],
    avgCost: 26,
    durationMins: 95,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-6",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: true,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-rest-01",
    name: "风岸长椅休息点",
    districtId: "green-harbor",
    category: "户外放松",
    subCategory: "长辈户外休息点",
    playGroups: ["outdoor_nature"],
    tags: ["户外休息点", "长辈友好", "遮阴", "厕所", "停车", "低强度"],
    suitableFor: ["长辈", "家庭", "户外活动中段休息"],
    riskTags: ["不是主玩法", "天气敏感", "座位高峰有限"],
    avgCost: 12,
    durationMins: 45,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-6",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: true,
    seatingAvailable: true
  },
  {
    id: "mock-poi-supp-outdoor-rest-02",
    name: "静北林荫休息亭",
    districtId: "quiet-north",
    category: "户外放松",
    subCategory: "长辈户外休息点",
    playGroups: ["outdoor_nature"],
    tags: ["户外休息点", "长辈友好", "遮阴", "厕所", "休息座位", "轻户外"],
    suitableFor: ["长辈", "家庭", "低体力出行"],
    riskTags: ["不是主玩法", "雨天体验下降", "设施高峰占用"],
    avgCost: 10,
    durationMins: 45,
    reservationRequired: false,
    timeWindowFit: ["morning", "afternoon"],
    weatherSensitive: "high",
    ageRange: ["family", "elder", "adult"],
    noiseLevel: "low",
    energyLevel: "low",
    groupSizeFit: "1-6",
    indoorOutdoor: "outdoor",
    hasShade: true,
    restroomNearby: true,
    parkingFriendly: false,
    seatingAvailable: true
  }
];

function buildSupplementalPois(roads: MockRoad[], stations: MockTransitStation[]): MockPOI[] {
  return SUPPLEMENTAL_POI_SPECS.map((spec, index) => {
    const archetype = DISTRICT_ARCHETYPES.find((district) => district.id === spec.districtId) ?? DISTRICT_ARCHETYPES[0];
    const stationInfo = nearestStation(stations, archetype.name);
    const road = nearestRoad(roads, archetype.name);
    const seed = `${spec.id}-${index}`;
    const baseCrowd: SandboxCrowdLevel = spec.noiseLevel === "high" || spec.reservationRequired ? "high" : "medium";
    const walkMinutesToStation = numberFromSeed(`${seed}-walk`, 3, 12);
    const ecology = ecologyForPoi(archetype, spec.category, baseCrowd, spec.reservationRequired, walkMinutesToStation);
    const ratings = ratingProfile(seed, spec.category, baseCrowd);

    return {
      id: spec.id,
      name: spec.name,
      district: archetype.name,
      districtId: archetype.id,
      category: spec.category,
      subCategory: spec.subCategory,
      subcategory: spec.subCategory,
      type: spec.subCategory,
      playGroups: unique(spec.playGroups, 8),
      scenarioTags: unique(spec.scenarioTags ?? [], 8),
      audienceTags: unique(spec.audienceTags ?? [], 8),
      contextTags: unique(spec.contextTags ?? [], 8),
      tags: unique([...spec.tags, spec.subCategory ?? "", spec.category], 10),
      suitableFor: unique(spec.suitableFor, 8),
      notSuitableFor: unique(spec.riskTags, 8),
      riskTags: unique(spec.riskTags, 8),
      environmentTags: unique([spec.indoorOutdoor, spec.weatherSensitive, spec.noiseLevel, ...spec.tags], 10),
      avgCost: spec.avgCost,
      durationMinutes: spec.durationMins,
      durationMins: spec.durationMins,
      rating: ratings.rating,
      reviewCount: ratings.reviewCount,
      popularityScore: ratings.popularityScore,
      qualityScore: ratings.qualityScore,
      location: { lat: 0, lng: 0 },
      addressHint: `${archetype.name} · ${spec.category} · ${road.chineseName}生活界面`,
      reservationRequired: spec.reservationRequired,
      timeWindowFit: spec.timeWindowFit,
      weatherSensitive: spec.weatherSensitive,
      ageRange: spec.ageRange,
      cuisineType: spec.cuisineType,
      equipmentRequired: Boolean(spec.equipmentRequired),
      equipmentNotes: spec.equipmentNotes ?? "",
      noiseLevel: spec.noiseLevel,
      energyLevel: spec.energyLevel,
      groupSizeFit: spec.groupSizeFit,
      isMainActivity: true,
      isSupportService: false,
      hasShade: spec.hasShade,
      restroomNearby: spec.restroomNearby,
      parkingFriendly: spec.parkingFriendly,
      seatingAvailable: spec.seatingAvailable,
      petFriendly: spec.petFriendly,
      indoorOutdoor: spec.indoorOutdoor,
      crowdLevelBase: baseCrowd,
      confidence: "高",
      sourceSampleIds: [`synthetic-playgroup-${spec.playGroups[0]}`],
      coordinate: coordinateInDistrict(archetype, seed),
      nearestStationId: stationInfo.id,
      walkMinutesToStation,
      nearestRoadId: road.id,
      accessibilityLevel: stationInfo.isInterchange || walkMinutesToStation <= 8 ? "high" : "medium",
      transportTips: unique([
        `靠近 ${stationInfo.name}，适合轨道到达。`,
        spec.reservationRequired ? "建议提前确认预约或场次。" : "可作为灵活补位点。",
        spec.equipmentRequired ? "出发前确认鞋服和装备。" : ""
      ], 4),
      ...ecology,
      environmentalLimits: {
        ...ecology.environmentalLimits!,
        weatherSensitive: spec.weatherSensitive,
        acousticProfile: spec.noiseLevel === "high" ? "loud" : spec.noiseLevel === "low" ? "quiet" : "medium",
        seatingComfort: spec.energyLevel === "low" ? "high" : "medium",
        hasOutdoorSeating: spec.indoorOutdoor !== "indoor" && (spec.seatingAvailable ?? false),
        queueExposure: spec.indoorOutdoor === "outdoor" ? "outdoor" : ecology.environmentalLimits!.queueExposure,
        parkingStress: spec.parkingFriendly ? "low" : ecology.environmentalLimits!.parkingStress
      },
      agentOperationalRules: {
        ...ecology.agentOperationalRules!,
        avoidWhen: unique([
          ...(ecology.agentOperationalRules?.avoidWhen ?? []),
          spec.playGroups.includes("sports_active") ? "低体力或不想出汗" : "",
          spec.playGroups.includes("relax_healing") ? "未成年人同行" : "",
          spec.playGroups.includes("outdoor_nature") ? "下雨、高温或低温" : "",
          spec.tags.includes("剧本杀") || spec.tags.includes("密室沉浸") ? "短于3小时的方案" : ""
        ], 8),
        preferWhen: unique([
          ...(ecology.agentOperationalRules?.preferWhen ?? []),
          spec.playGroups[0],
          spec.energyLevel === "high" ? "想运动或释放压力" : "",
          spec.energyLevel === "low" ? "想放松或少走路" : "",
          spec.playGroups.includes("outdoor_nature") ? "天气好、家庭或长辈轻户外" : "",
          spec.cuisineType ? `饭点${spec.cuisineType}餐饮` : ""
        ], 8)
      },
      factualReviewSignals: {
        pros: unique([...spec.suitableFor, ...spec.tags, spec.cuisineType ? `${spec.cuisineType}口味` : "", spec.hasShade ? "有遮阴" : "", spec.restroomNearby ? "厕所方便" : "", spec.parkingFriendly ? "停车友好" : "", spec.seatingAvailable ? "有休息座位" : ""], 10),
        cons: unique(spec.riskTags, 8),
        hiddenFriction: unique([
          ...spec.riskTags,
          spec.equipmentRequired ? spec.equipmentNotes ?? "需要装备" : "",
          spec.durationMins >= 180 ? "长时项目，不适合短方案硬塞" : ""
        ], 8)
      }
    };
  });
}

function assignPoiOperationalFallbacks(pois: MockPOI[]): MockPOI[] {
  return pois.map((poi) => ({
    ...poi,
    agentOperationalRules: poi.agentOperationalRules
      ? {
          ...poi.agentOperationalRules,
          fallbackPoiIds: pois
            .filter((candidate) => candidate.district === poi.district && candidate.id !== poi.id)
            .slice(0, 3)
            .map((candidate) => candidate.id)
        }
      : undefined
  }));
}

function reviewText(poi: MockPOI, sentiment: MockReview["sentiment"], highlight: string, risk: string, userType: string, visitTime: string) {
  if (sentiment === "positive") return `${visitTime}和${userType}去了${poi.name}，${highlight}这点很明显，现场不会冷。整体节奏顺，适合放在行程中段。`;
  if (sentiment === "negative") return `${poi.name}有点被${risk}影响体验。不是不能去，但最好提前想好到达方式和备选，不然容易把时间耗在等待上。`;
  return `${poi.name}优点是${highlight}，但${risk}也要接受。适合愿意提前安排的人，临时冲过去体验会打折。`;
}

function buildMockReviews(pois: MockPOI[]): MockReview[] {
  return pois.flatMap((poi) => {
    const count = numberFromSeed(`${poi.id}-review-count`, 8, 12);
    const highlights = unique([...poi.tags, ...poi.suitableFor, "适合聊天", "晚上氛围好", "孩子喜欢", "路线顺"], 8);
    const risks = unique([...poi.notSuitableFor, "排队久", "停车难", "座位不舒服", "需要预约", "性价比波动"], 8);
    return Array.from({ length: count }, (_, index) => {
      const sentiment: MockReview["sentiment"] = index % 7 === 0 ? "negative" : index % 3 === 0 ? "mixed" : "positive";
      const highlight = pick(highlights, `${poi.id}-h-${index}`, "适合聊天");
      const risk = pick(risks, `${poi.id}-r-${index}`, "排队久");
      const userType = pick(USER_TYPES, `${poi.id}-u-${index}`, "本地朋友");
      const visitTimeType = pick(VISIT_TIME_TYPES, `${poi.id}-t-${index}`, "周末下午");
      return {
        id: `mock-review-${poi.id}-${String(index + 1).padStart(2, "0")}`,
        poiId: poi.id,
        rating: sentiment === "positive" ? numberFromSeed(`${poi.id}-rp-${index}`, 4, 5) : sentiment === "mixed" ? numberFromSeed(`${poi.id}-rm-${index}`, 3, 4) : numberFromSeed(`${poi.id}-rn-${index}`, 2, 3),
        userType,
        scenario: pick(poi.scenarioTags ?? poi.playGroups, `${poi.id}-scenario-${index}`, "朋友局"),
        sentiment,
        keywords: unique([highlight, risk, ...poi.tags.slice(0, 2)], 6),
        text: reviewText(poi, sentiment, highlight, risk, userType, visitTimeType),
        visitTimeType,
        riskSignals: unique([risk, ...(poi.crowdLevelBase === "high" ? ["人流集中"] : []), ...(poi.reservationRequired ? ["需要预约"] : [])], 4),
        highlightSignals: unique([highlight, ...poi.tags.slice(0, 3)], 4)
      };
    });
  });
}

function buildGuides(districts: SyntheticCityDistrict[], trafficRules: TrafficRuleSeed[]): MockGuide[] {
  return districts.flatMap((district) => {
    const count = numberFromSeed(`${district.id}-guide`, 4, 6);
    return Array.from({ length: count }, (_, index) => ({
      id: `mock-guide-${district.id}-${String(index + 1).padStart(2, "0")}`,
      district: district.name,
      title: `${district.name} ${index % 2 === 0 ? "半日路线" : "轻松玩法"}提示`,
      bestFor: unique([district.role, district.vibe.split("、")[0], ...district.recommendedTransitModes], 5),
      timeTips: unique([`${district.name}适合${index % 2 === 0 ? "下午后段" : "午后"}进入，节奏更稳。`, district.trafficPressureProfile, "雨天优先压缩户外停留，把休息点放进路线中段。"], 4),
      avoidTips: unique([district.trafficPressureProfile.includes("停车") ? "高峰期不要把自驾当作唯一方案。" : "", district.trafficPressureProfile.includes("排队") || district.trafficPressureProfile.includes("人流") ? "热门时段预留等待时间。" : "", district.id === "forge-park" ? "如果目标是周末热闹局，不建议把这里作为主目的地。" : ""], 4),
      routeHints: unique([`${district.englishName} 内部建议用短步行串联。`, `优先选择 ${district.recommendedTransitModes[0]} 到达，再按体力增减停留点。`, "把高确定性点位放前面，后半段保留一个休息点。"], 4),
      sourceSeedIds: [`synthetic-${district.id}`, `traffic-archetypes-${trafficRules.length}`]
    }));
  });
}

function buildAvailability(pois: MockPOI[]): MockAvailability[] {
  return pois
    .filter((poi) => poi.reservationRequired || ["社交娱乐", "家庭亲子", "运动恢复", "文化体验"].includes(poi.category))
    .map((poi) => {
      const highRisk = poi.crowdLevelBase === "high" || ["社交娱乐", "家庭亲子"].includes(poi.category);
      return {
        id: `mock-availability-${poi.id}`,
        poiId: poi.id,
        weekday: { afternoon: highRisk ? ["14:00", "16:00"] : ["13:30", "15:30", "17:00"], evening: poi.category === "社交娱乐" ? ["19:30", "21:00"] : ["18:00", "19:30", "20:30"] },
        weekend: { afternoon: highRisk ? ["少量余位"] : ["14:00", "16:00"], evening: highRisk ? ["满座风险高"] : ["18:00", "20:00"] },
        availableSlots: highRisk ? ["工作日下午", "周日午后少量"] : ["工作日下午", "工作日晚上", "周末下午"],
        soldOutRisk: highRisk ? "high" : poi.crowdLevelBase === "medium" ? "medium" : "low",
        bookingRequired: poi.reservationRequired,
        fallbackPoiIds: pois.filter((candidate) => candidate.district === poi.district && candidate.id !== poi.id).slice(0, 3).map((candidate) => candidate.id)
      };
    });
}

function buildTrafficEvents(districts: SyntheticCityDistrict[], pois: MockPOI[]): MockTrafficEvent[] {
  const configs: Array<[MockTrafficEvent["eventType"], string, string, string]> = [
    ["parking_pressure", "周末 14:00-21:00", "核心入口和地下停车区压力上升。", "优先地铁或提前一站停车后步行。"],
    ["metro_recommended", "全天", "轨道交通比地面车流更稳定。", "优先选择最近站点进入片区。"],
    ["taxi_difficult", "周末晚高峰", "热门点位散场后叫车等待增加。", "提前 15 分钟叫车，或步行到主干道外侧上车。"],
    ["weekend_crowd", "周六/周日 15:00-20:00", "周末客流集中，餐饮和娱乐点位容易拥挤。", "把热门点位放在第一站，餐饮准备同区备选。"],
    ["rainy_day_outdoor_penalty", "雨天全天", "户外和慢行体验下降，步行转场成本增加。", "切换到室内点位或缩短户外停留。"],
    ["dinner_queue", "17:30-20:00", "晚餐时段排队和等位概率上升。", "提前取号或把正餐提前到 17:00 前后。"],
    ["event_dispersal", "演出/活动结束后 21:30-23:00", "散场口和临停区会短时拥堵。", "先去附近休息点错峰离开。"]
  ];
  return districts.flatMap((district) => {
    const districtPois = pois.filter((poi) => poi.district === district.name);
    return configs.map(([eventType, timeWindow, message, mitigation]) => ({
      id: `mock-traffic-${district.id}-${eventType}`,
      district: district.name,
      eventType,
      timeWindow,
      severity: district.trafficPressureProfile.includes("高") || district.trafficPressureProfile.includes("集中") ? "high" : "medium",
      affectedPoiIds: districtPois.filter((poi) => eventType !== "rainy_day_outdoor_penalty" || poi.indoorOutdoor !== "indoor").slice(0, 8).map((poi) => poi.id),
      message,
      mitigation
    }));
  });
}

function lineDistance(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

function sharesTransitLine(from: string, to: string, stations: MockTransitStation[]) {
  const fromLines = new Set(stations.filter((stationItem) => stationItem.district === from).flatMap((stationItem) => stationItem.lineIds));
  return stations.some((stationItem) => stationItem.district === to && stationItem.lineIds.some((lineId) => fromLines.has(lineId)));
}

function buildRouteMatrix(districts: SyntheticCityDistrict[], stations: MockTransitStation[]): MockRouteMatrixEntry[] {
  const modes: MockRouteMatrixEntry["mode"][] = ["metro", "taxi", "walking", "mixed"];
  return districts.flatMap((from) =>
    districts.flatMap((to) => {
      const adjacent = from.adjacentDistricts.includes(to.name);
      const same = from.id === to.id;
      const distance = lineDistance(from.centerPoint, to.centerPoint);
      return modes.map((mode) => {
        let estimatedMinutes = 0;
        let reliability: MockRouteMatrixEntry["reliability"] = "medium";
        let notes = "";
        if (same) {
          estimatedMinutes = mode === "walking" ? numberFromSeed(`${from.id}-${mode}`, 8, 18) : mode === "taxi" ? numberFromSeed(`${from.id}-${mode}`, 6, 12) : numberFromSeed(`${from.id}-${mode}`, 10, 16);
          reliability = mode === "metro" ? "low" : "high";
          notes = mode === "metro" ? "同区不建议专门进站，步行或短接驳更自然。" : "同区短距离转场。";
        } else if (adjacent) {
          estimatedMinutes = mode === "walking" ? numberFromSeed(`${from.id}-${to.id}-${mode}`, 18, 35) : mode === "taxi" ? numberFromSeed(`${from.id}-${to.id}-${mode}`, 10, 22) : numberFromSeed(`${from.id}-${to.id}-${mode}`, 12, 25);
          reliability = mode === "metro" || mode === "mixed" ? "high" : "medium";
          notes = "相邻生活区，适合短距离转场。";
        } else {
          estimatedMinutes = Math.round(distance / (mode === "metro" ? 18 : mode === "taxi" ? 13 : mode === "mixed" ? 15 : 6));
          reliability = mode === "metro" && sharesTransitLine(from.name, to.name, stations) ? "high" : mode === "walking" ? "low" : "medium";
          notes = mode === "walking" ? "跨区不适合作为主模式，只建议短接驳。" : "跨区优先轨道或混合出行。";
        }
        if (from.id === "green-harbor" || to.id === "green-harbor") notes += " 生态外圈雨天体验降权。";
        if (from.id === "forge-park" || to.id === "forge-park") notes += " 创研区工作日可达性较高，周末娱乐吸引力较弱。";
        if (from.id === "east-gate-hub" || to.id === "east-gate-hub") notes += " 门户区节假日接驳拥堵，轨道可靠性高于出租车。";
        return {
          fromDistrict: from.name,
          toDistrict: to.name,
          mode,
          estimatedMinutes: Math.max(6, estimatedMinutes),
          reliability,
          notes,
          weekdayModifier: from.id === "forge-park" || to.id === "forge-park" ? 0.95 : 1,
          weekendModifier: from.id === "halo-district" || to.id === "halo-district" || from.id === "green-harbor" || to.id === "green-harbor" ? 1.25 : 1.1,
          eveningModifier: from.id === "foundry-quarter" || from.id === "neon-lane" || to.id === "foundry-quarter" || to.id === "neon-lane" ? 1.22 : 1.05,
          rainyDayModifier: from.id === "green-harbor" || to.id === "green-harbor" ? 1.55 : from.id === "halo-district" || to.id === "halo-district" ? 0.95 : 1.1,
          topologyEdgeIds: same ? [] : [`edge_${from.id}_${to.id}_${mode}`.replaceAll("-", "_")]
        };
      });
    })
  );
}

function topologyNodeId(id: string) {
  return id.replaceAll("-", "_");
}

function buildWeightedTopology(
  districts: SyntheticCityDistrict[],
  stations: MockTransitStation[]
): MockWeightedTopology {
  const districtByName = new Map(districts.map((district) => [district.name, district]));
  const nodes: MockWeightedTopology["nodes"] = [
    ...districts.map((district) => ({
      id: `dist_${topologyNodeId(district.id)}`,
      type: "district" as const,
      districtId: district.id,
      name: district.englishName,
      mobilityRole: district.urbanPlanningProfile?.planningType ?? "urban_life_district"
    })),
    ...stations.map((stationItem) => ({
      id: `st_${topologyNodeId(stationItem.id)}`,
      type: "station" as const,
      districtId: districtByName.get(stationItem.district)?.id ?? "unknown",
      name: stationItem.name,
      isInterchange: stationItem.isInterchange,
      mobilityRole: stationItem.isInterchange ? "interchange_station" : "local_station"
    }))
  ];
  const edge = (
    id: string,
    from: string,
    to: string,
    transitType: MockWeightedTopology["edges"][number]["transitType"],
    baseDurationMins: number,
    reliability: number,
    dynamicMultipliers: MockWeightedTopology["edges"][number]["dynamicMultipliers"],
    riskNotes: string[],
    modeSuitability: string[]
  ) => ({
    id,
    from,
    to,
    transitType,
    baseDurationMins,
    reliability,
    dynamicMultipliers,
    riskNotes,
    modeSuitability
  });
  const normal = { weekdayMorningPeak: 1.12, weekdayEveningPeak: 1.18, sunnyWeekendAfternoon: 1.08, rainyWeekendAfternoon: 1.14, eventDispersal: 1.22 };
  const metro = { weekdayMorningPeak: 1.08, weekdayEveningPeak: 1.12, sunnyWeekendAfternoon: 1.04, rainyWeekendAfternoon: 1.06, eventDispersal: 1.18 };
  const foundryTaxi = { weekdayMorningPeak: 1.25, weekdayEveningPeak: 1.45, sunnyWeekendAfternoon: 1.35, rainyWeekendAfternoon: 1.8, eventDispersal: 2.3 };
  const hubTaxi = { weekdayMorningPeak: 1.35, weekdayEveningPeak: 1.55, sunnyWeekendAfternoon: 1.45, rainyWeekendAfternoon: 1.75, eventDispersal: 2.05 };
  const greenRain = { weekdayMorningPeak: 1.15, weekdayEveningPeak: 1.2, sunnyWeekendAfternoon: 1.18, rainyWeekendAfternoon: 1.75, eventDispersal: 1.25 };
  const edges: MockWeightedTopology["edges"] = [
    edge("edge_north_foundry_metro", "st_north_loop_arena", "st_foundry_gate", "metro", 7, 0.92, metro, ["北部进入文创区稳定，但演出夜出站人流会上升。"], ["朋友局", "运动后转场"]),
    edge("edge_foundry_neon_metro", "st_foundry_gate", "st_neon_crossing", "metro", 5, 0.94, metro, ["晚间活动散场时进站排队增加。"], ["不冷场", "夜生活"]),
    edge("edge_neon_halo_metro", "st_neon_crossing", "st_halo_center", "metro", 6, 0.95, metro, ["周末晚间车厢拥挤但可靠性仍高。"], ["雨天", "预算敏感"]),
    edge("edge_halo_east_metro", "st_halo_center", "st_east_gate_terminal", "metro", 8, 0.96, metro, ["节假日换乘人流高。"], ["外地朋友", "带行李"]),
    edge("edge_green_quiet_metro", "st_green_quay", "st_quiet_court", "metro", 8, 0.91, greenRain, ["雨天从生态区返程步行接驳变慢。"], ["亲子", "低能量"]),
    edge("edge_quiet_halo_metro", "st_north_pavilion", "st_halo_center", "metro", 7, 0.93, metro, ["家庭客流在周末午后上升。"], ["长辈", "亲子"]),
    edge("edge_forge_foundry_metro", "st_forge_commons", "st_foundry_gate", "metro", 9, 0.9, normal, ["工作日通勤时段更稳，周末吸引力较低。"], ["工作日", "下班后"]),
    edge("edge_foundry_halo_metro", "st_foundry_gate", "st_halo_center", "metro", 7, 0.94, metro, ["演出散场后进站排队增加。"], ["朋友局", "雨天转场"]),
    edge("edge_foundry_neon_walking", "dist_foundry_quarter", "dist_neon_lane", "walking", 18, 0.76, { ...normal, sunnyWeekendAfternoon: 1.25, rainyWeekendAfternoon: 1.45, eventDispersal: 1.55 }, ["街巷步行友好，但周末夜间拥挤明显。"], ["朋友局", "低预算"]),
    edge("edge_neon_halo_walking", "dist_neon_lane", "dist_halo_district", "walking", 24, 0.72, { ...normal, sunnyWeekendAfternoon: 1.32, rainyWeekendAfternoon: 1.5, eventDispersal: 1.35 }, ["饭点和夜间步行人流密集。"], ["饭后续摊"]),
    edge("edge_halo_internal_walking", "dist_halo_district", "st_halo_center", "walking", 6, 0.93, { ...metro, rainyWeekendAfternoon: 0.95 }, ["室内连廊降低雨天阻尼。"], ["雨天不踩雷", "低能量"]),
    edge("edge_green_internal_walking", "dist_green_harbor", "st_green_quay", "walking", 14, 0.68, greenRain, ["户外慢行受雨天影响大。"], ["晴天亲子", "自然教育"]),
    edge("edge_foundry_taxi", "dist_foundry_quarter", "st_foundry_gate", "taxi", 8, 0.58, foundryTaxi, ["停车困难，演出散场打车系数最高。"], ["不建议自驾"]),
    edge("edge_neon_taxi", "dist_neon_lane", "st_neon_crossing", "taxi", 7, 0.62, { ...normal, sunnyWeekendAfternoon: 1.45, rainyWeekendAfternoon: 1.65, eventDispersal: 1.75 }, ["周末夜间小街口上车点拥挤。"], ["临时短接驳"]),
    edge("edge_halo_taxi", "dist_halo_district", "st_halo_center", "taxi", 10, 0.63, { ...normal, rainyWeekendAfternoon: 1.62, eventDispersal: 1.4 }, ["雨天进入商圈地面车流拥堵。"], ["不赶时间"]),
    edge("edge_east_taxi", "dist_east_gate_hub", "st_east_gate_terminal", "taxi", 9, 0.56, hubTaxi, ["节假日到达层和接驳区拥堵高。"], ["行李多但需预留 buffer"]),
    edge("edge_forge_taxi", "dist_forge_park", "st_forge_commons", "taxi", 10, 0.78, { ...normal, sunnyWeekendAfternoon: 0.95 }, ["道路宽，周末车流压力低但目的地吸引力弱。"], ["工作日午休", "附近用户"]),
    edge("edge_quiet_mixed", "dist_quiet_north", "st_quiet_court", "mixed", 11, 0.82, normal, ["慢节奏家庭区，短接驳舒适。"], ["长辈", "亲子"]),
    edge("edge_north_mixed", "dist_north_loop", "st_north_loop_arena", "mixed", 12, 0.8, { ...normal, sunnyWeekendAfternoon: 1.22 }, ["周末运动场馆周边预约和客流上升。"], ["运动需求", "熟人局"]),
    edge("edge_halo_green_mixed", "dist_halo_district", "dist_green_harbor", "mixed", 28, 0.74, greenRain, ["生态外圈雨天和亲子高峰阻尼明显。"], ["晴天半日"]),
    edge("edge_halo_forge_mixed", "dist_halo_district", "dist_forge_park", "mixed", 26, 0.78, { ...normal, sunnyWeekendAfternoon: 1.0 }, ["周末娱乐吸引力弱，工作日更适配。"], ["工作日", "下班后"]),
    edge("edge_east_halo_mixed", "dist_east_gate_hub", "dist_halo_district", "mixed", 16, 0.86, hubTaxi, ["门户客流波动大，轨道优于出租。"], ["外地朋友衔接"])
  ];

  return {
    cityName: CITY_NAME,
    generatedAt: new Date().toISOString(),
    nodes,
    edges
  };
}

function assignNearPoiIds(stations: MockTransitStation[], pois: MockPOI[]): MockTransitStation[] {
  return stations.map((stationItem) => ({
    ...stationItem,
    nearPoiIds: pois.filter((poi) => poi.district === stationItem.district).slice(0, 5).map((poi) => poi.id)
  }));
}

function pointsToSvg(points: Array<{ x: number; y: number }>) {
  return points.map((point) => `${point.x},${point.y}`).join(" ");
}

function roadPath(points: Array<{ x: number; y: number }>) {
  return points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
}

function buildSvg(districts: SyntheticCityDistrict[], roads: MockRoad[], lines: MockTransitLine[], stations: MockTransitStation[], pois: MockPOI[]) {
  const districtFills = ["#DBEAFE", "#FCE7F3", "#E0F2FE", "#DCFCE7", "#F3E8FF", "#FEF3C7", "#E5E7EB", "#FFE4E6"];
  const keyStationIds = new Set(["halo-center", "east-gate-terminal", "foundry-gate", "green-quay", "forge-commons", "north-loop-arena"]);
  const visibleStationIds = new Set(lines.flatMap((line) => line.stations));
  const stationLabelOffsets: Record<string, { x: number; y: number; anchor?: string }> = {
    "halo-center": { x: -18, y: 42, anchor: "middle" },
    "east-gate-terminal": { x: -24, y: -32, anchor: "end" },
    "foundry-gate": { x: -18, y: 38, anchor: "end" },
    "green-quay": { x: 18, y: -22 },
    "forge-commons": { x: 18, y: 28 },
    "north-loop-arena": { x: -18, y: -22, anchor: "end" }
  };
  const districtLabelPositions: Record<string, { x: number; y: number }> = {
    "foundry-quarter": { x: 250, y: 355 },
    "neon-lane": { x: 520, y: 355 },
    "halo-district": { x: 760, y: 365 },
    "east-gate-hub": { x: 1030, y: 455 },
    "north-loop": { x: 280, y: 155 },
    "quiet-north": { x: 600, y: 155 },
    "green-harbor": { x: 900, y: 160 },
    "forge-park": { x: 280, y: 610 }
  };
  const representativeDots = districts.flatMap((district) => pois.filter((poi) => poi.district === district.name).slice(0, 4));
  const roadStyle = (road: MockRoad) => {
    if (road.type === "ring") return { width: 8, opacity: 0.55, dash: "" };
    if (road.type === "arterial") return { width: 5, opacity: 0.52, dash: "" };
    if (road.type === "pedestrian") return { width: 3, opacity: 0.48, dash: 'stroke-dasharray="8 8"' };
    return { width: 3, opacity: 0.5, dash: "" };
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${MAP_WIDTH}" height="${MAP_HEIGHT}" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" role="img" aria-label="Asteria City schematic mobility map">
  <rect width="${MAP_WIDTH}" height="${MAP_HEIGHT}" fill="#F8FAFC"/>
  <text x="80" y="66" font-family="Inter, Arial, sans-serif" font-size="30" font-weight="700" fill="#172033">Explore Asteria City / 探索星港城</text>
  <text x="82" y="96" font-family="Inter, Arial, sans-serif" font-size="14" fill="#64748B">Schematic mobility map for local-life planning. Grid ${GRID_SIZE}px.</text>
  ${districts.map((district, index) => {
    const w = DISTRICT_ARCHETYPES.find((item) => item.id === district.id)?.size.width ?? 220;
    const h = DISTRICT_ARCHETYPES.find((item) => item.id === district.id)?.size.height ?? 160;
    const x = district.centerPoint.x - w / 2;
    const y = district.centerPoint.y - h / 2;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="24" fill="${districtFills[index % districtFills.length]}" fill-opacity="0.58" stroke="#CBD5E1" stroke-width="1.2"/>`;
  }).join("\n")}
  ${roads.map((road) => {
    const style = roadStyle(road);
    return `<path d="${roadPath(road.pathPoints)}" fill="none" stroke="#CBD5E1" stroke-width="${style.width}" stroke-linecap="round" stroke-linejoin="round" opacity="${style.opacity}" ${style.dash}/>`;
  }).join("\n")}
  ${lines.map((line) => `<polyline points="${pointsToSvg(line.pathPoints)}" fill="none" stroke="${line.color}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.95"/>`).join("\n")}
  ${representativeDots.map((poi) => `<circle cx="${poi.coordinate?.x ?? 0}" cy="${poi.coordinate?.y ?? 0}" r="3" fill="#EF4444" opacity="0.55"/>`).join("\n")}
  ${stations.filter((stationItem) => visibleStationIds.has(stationItem.id)).map((stationItem) => {
    const transferLevel = stationItem.lineIds.length;
    return `${stationItem.isInterchange ? `<circle cx="${stationItem.coordinate.x}" cy="${stationItem.coordinate.y}" r="${transferLevel >= 3 ? 14 : 11}" fill="#FFFFFF" stroke="#0F172A" stroke-width="${transferLevel >= 3 ? 3 : 2.2}"/>` : ""}
  <circle cx="${stationItem.coordinate.x}" cy="${stationItem.coordinate.y}" r="${stationItem.isInterchange ? 6 : 6}" fill="#FFFFFF" stroke="#0F172A" stroke-width="${stationItem.isInterchange ? 2.4 : 2}"/>
  ${transferLevel >= 3 ? `<circle cx="${stationItem.coordinate.x}" cy="${stationItem.coordinate.y}" r="2.2" fill="#0F172A"/>` : ""}`;
  }).join("\n")}
  ${stations.filter((stationItem) => keyStationIds.has(stationItem.id) && visibleStationIds.has(stationItem.id)).map((stationItem) => {
    const offset = stationLabelOffsets[stationItem.id] ?? { x: 12, y: -12 };
    const anchor = offset.anchor ?? "start";
    return `<text x="${stationItem.coordinate.x + offset.x}" y="${stationItem.coordinate.y + offset.y}" text-anchor="${anchor}" font-family="Inter, Arial, sans-serif" font-size="12" font-weight="700" fill="#0F172A">${stationItem.name}</text>
  <text x="${stationItem.coordinate.x + offset.x}" y="${stationItem.coordinate.y + offset.y + 15}" text-anchor="${anchor}" font-family="Inter, Arial, sans-serif" font-size="10" fill="#475569">${stationItem.chineseName}</text>`;
  }).join("\n")}
  ${districts.map((district) => {
    const position = districtLabelPositions[district.id] ?? { x: district.centerPoint.x - 48, y: district.centerPoint.y - 18 };
    return `<text x="${position.x}" y="${position.y}" font-family="Inter, Arial, sans-serif" font-size="17" font-weight="800" fill="#172033">${district.name}</text>
  <text x="${position.x}" y="${position.y + 19}" font-family="Inter, Arial, sans-serif" font-size="11" font-weight="600" fill="#64748B">${district.englishName}</text>`;
  }).join("\n")}
  <g transform="translate(810 720)">
    <rect x="-18" y="-32" width="390" height="86" rx="16" fill="#FFFFFF" opacity="0.9" stroke="#E2E8F0"/>
    ${lines.map((line, index) => `<line x1="0" y1="${index * 24}" x2="42" y2="${index * 24}" stroke="${line.color}" stroke-width="7" stroke-linecap="round"/>
    <text x="56" y="${index * 24 + 5}" font-family="Inter, Arial, sans-serif" font-size="13" fill="#334155">${line.name} / ${line.chineseName}</text>`).join("\n")}
  </g>
</svg>
`;
}

function scanForbiddenGeneratedFiles() {
  const files = fs.readdirSync(GENERATED_DIR).filter((file) => file.endsWith(".json") || file === "city_map.svg");
  const hits: Array<{ file: string; name: string }> = [];
  files.forEach((file) => {
    const content = fs.readFileSync(path.join(GENERATED_DIR, file), "utf8");
    FORBIDDEN_NAMES.forEach((name) => {
      if (content.includes(name)) hits.push({ file, name });
    });
  });
  return hits;
}

function main() {
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const templates = readJson<PoiTemplateSeed[]>("seed_poi_templates.json");
  const reviewRules = readJson<ReviewRuleSeed[]>("seed_review_rules.json");
  const trafficRules = readJson<TrafficRuleSeed[]>("seed_traffic_rules.json");
  const scenarios = readJson<ScenarioSeed[]>("seed_scenarios.json");
  const taxonomyTemplates = readTaxonomyTemplates();
  const cityDistricts = buildCityDistricts();
  const roads = buildRoadNetwork();
  const transitLines = buildTransitLines();
  const stations = buildTransitStations();
  const pois = normalizePoiTaxonomyFields(assignPoiOperationalFallbacks([
    ...buildMockPois(templates, reviewRules, trafficRules, scenarios, roads, stations),
    ...buildSupplementalPois(roads, stations),
    ...buildTaxonomyTemplatePois(taxonomyTemplates, roads, stations)
  ]));
  const transitStations = assignNearPoiIds(stations, pois);
  const reviews = buildMockReviews(pois);
  const guides = buildGuides(cityDistricts, trafficRules);
  const availability = buildAvailability(pois);
  const trafficEvents = buildTrafficEvents(cityDistricts, pois);
  const routeMatrix = buildRouteMatrix(cityDistricts, transitStations);
  const weightedTopology = buildWeightedTopology(cityDistricts, transitStations);
  const svg = buildSvg(cityDistricts, roads, transitLines, transitStations, pois);
  const representativePoiIds = cityDistricts.flatMap((district) => pois.filter((poi) => poi.district === district.name).slice(0, 4).map((poi) => poi.id));
  const cityMap: MockCityMap = {
    cityName: CITY_NAME,
    viewBox: `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`,
    districts: cityDistricts,
    transitLines,
    transitStations,
    roads,
    representativePoiIds,
    assets: { svg: "data/generated/city_map.svg" }
  };

  writeJson(OUTPUT_FILES.pois, pois);
  writeJson(OUTPUT_FILES.reviews, reviews);
  writeJson(OUTPUT_FILES.guides, guides);
  writeJson(OUTPUT_FILES.availability, availability);
  writeJson(OUTPUT_FILES.trafficEvents, trafficEvents);
  writeJson(OUTPUT_FILES.cityDistricts, cityDistricts);
  writeJson(OUTPUT_FILES.transitLines, transitLines);
  writeJson(OUTPUT_FILES.transitStations, transitStations);
  writeJson(OUTPUT_FILES.roadNetwork, roads);
  writeJson(OUTPUT_FILES.weightedTopology, weightedTopology);
  writeJson(OUTPUT_FILES.routeMatrix, routeMatrix);
  writeJson(OUTPUT_FILES.cityMap, cityMap);
  writeJson(OUTPUT_FILES.citySandbox, {
    cityName: CITY_NAME,
    syntheticCity: true,
    spatialModel: "schematic-octilinear-polycentric-ring-radial-ecological",
    gridSize: GRID_SIZE,
    districts: cityDistricts,
    transitLines,
    weightedTopology,
    summary: { poiCount: pois.length, roadCount: roads.length, stationCount: transitStations.length, topologyNodeCount: weightedTopology.nodes.length, topologyEdgeCount: weightedTopology.edges.length }
  });
  fs.writeFileSync(OUTPUT_FILES.cityMapSvg, svg, "utf8");

  const forbiddenNameHits = scanForbiddenGeneratedFiles().filter((hit) => hit.file !== "sandbox_generation_report.json");
  const report: GeneratedSandboxReport = {
    cityName: CITY_NAME,
    districtCount: cityDistricts.length,
    roadCount: roads.length,
    transitLineCount: transitLines.length,
    stationCount: transitStations.length,
    poiCount: pois.length,
    reviewCount: reviews.length,
    guideCount: guides.length,
    syntheticCity: true,
    syntheticNames: true,
    syntheticTransit: true,
    syntheticRoadNetwork: true,
    syntheticMap: true,
    sourceSamplesUsedAsArchetypes: true,
    realSampleNamesExposedInMockPois: forbiddenNameHits.some((hit) => hit.file === "mock_pois.json"),
    realDistrictNamesExposed: forbiddenNameHits.length > 0,
    mapFilesGenerated: { svg: true, png: false },
    forbiddenNameHits,
    generatedAt: new Date().toISOString(),
    sourceSeeds: { districts: 8, poiTemplates: templates.length + taxonomyTemplates.length, reviewRules: reviewRules.length, trafficRules: trafficRules.length, scenarios: scenarios.length },
    generatedCounts: { pois: pois.length, reviews: reviews.length, guides: guides.length, availability: availability.length, trafficEvents: trafficEvents.length },
    districtPoiCounts: Object.fromEntries(cityDistricts.map((district) => [district.name, pois.filter((poi) => poi.district === district.name).length])),
    warnings: [`Weighted topology generated with ${weightedTopology.nodes.length} nodes and ${weightedTopology.edges.length} edges.`, "PNG map generation skipped because no lightweight raster renderer is configured; SVG is the canonical map asset."],
    degradedFields: []
  };
  writeJson(OUTPUT_FILES.report, report);

  console.log(`Generated ${CITY_NAME}`);
  console.log(`POIs: ${pois.length}, reviews: ${reviews.length}, guides: ${guides.length}`);
  console.log(`Roads: ${roads.length}, transit lines: ${transitLines.length}, stations: ${transitStations.length}`);
  console.log(`Topology nodes: ${weightedTopology.nodes.length}, edges: ${weightedTopology.edges.length}`);
  console.log(`Forbidden name hits: ${forbiddenNameHits.length}`);
}

main();
