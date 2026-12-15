// Editorial anchors represent a study area (sometimes a whole country), not individual samples.
// Absence of a meaningful location is intentional. Do not fall back to a publisher's address.
export const regions = { all: "全部", place: "地区", world: "全球", sky: "星空", other: "其他" } as const;
export type Region = keyof typeof regions;
export type Anchor = { name: string; place: string; lat: number; lon: number; ids: string[] };
type Area = [string, string, number, number, string];
const areas: Area[] = [
  ["京都", "日本", 35.01, 135.77, "cherry"],
  ["夏威夷", "美国", 20.8, -156.6, "whale"],
  ["喜马拉雅", "亚洲", 28, 86.9, "summit"],
  ["中国", "东亚", 35, 105, "shijing chuci lunyu tang song yuan"],
  ["阿拉伯海", "印度洋", 15, 65, "argo"],
  ["澳大利亚", "大洋洲", -25, 134, "australia residents australian-athletes"],
  ["南极半岛", "南极洲", -64.8, -64.1, "penguins"],
  ["格陵兰", "扎肯伯格", 74.47, -20.56, "butterfly"],
  ["黄石公园", "美国", 44.46, -110.83, "faithful"],
  ["纽约", "美国", 40.73, -74, "nyc_marathon moma ozone"],
  ["伯克利", "美国", 37.87, -122.26, "berkeley"],
  ["伦敦", "英国", 51.51, -0.13, "cholera-london arbuthnot cavendish"],
  ["尼罗河", "埃及 · 阿斯旺", 24.1, 32.9, "nile"],
  ["明尼苏达", "美国", 46, -94.5, "barley"],
  ["克里米亚战区", "黑海地区", 44.8, 33.6, "nightingale"],
  ["佛罗里达", "美国", 28.57, -80.65, "challenger"],
  ["威克姆", "英国", 54.95, -1.68, "whickham"],
  ["英国", "欧洲", 54, -2, "galton gas occupations playfair-wheat seatbelts"],
  ["北大西洋", "泰坦尼克号", 41.73, -49.95, "titanic titanic-lifeboats"],
  ["赤道太平洋", "太平洋", 0, -145, "enso-pacific"],
  ["法国", "欧洲", 46.5, 2.3, "guerry-france"],
  ["俄国远征路线", "东欧", 55, 32, "minard-march"],
  ["穹顶 C", "南极洲", -75.1, 123.35, "epica"],
  ["雷尼尔山", "美国", 46.85, -121.76, "snowfall"],
  ["北极海域", "北冰洋", 87, 0, "ice"],
  ["安纳波利斯", "美国", 38.98, -76.49, "michelson"],
  ["怀特山", "美国 · 加州", 37.4, -118.2, "treering"],
  ["奥克兰", "新西兰", -36.88, 174.76, "volcano"],
  ["休伦湖", "北美洲", 44.8, -82.4, "lakehuron"],
  ["加拿大", "北美洲", 57, -105, "lynx"],
  ["纽黑文", "美国", 41.31, -72.92, "nhtemp"],
  [
    "美国",
    "北美洲",
    38,
    -98,
    "approval billboard cars93 census classic-rock cps-wages election faculty-salaries phd plants pulitzer-press rainfall savings us-traffic-laws wnba",
  ],
  ["热带大西洋", "大西洋", 9, -35, "atlantic-warm-pool"],
  ["孟加拉国", "阿莱哈扎尔", 23.8, 90.65, "bangladesh-wells"],
  ["威斯康星", "美国", 45, -89.5, "beaver"],
  ["诺丁汉", "英国", 52.95, -1.15, "castle"],
  ["弗里曼特尔", "澳大利亚", -32.05, 115.74, "crabs"],
  ["欧洲", "欧洲多地", 50, 10, "europe painters"],
  ["斐济海域", "南太平洋", -21, 178, "fiji"],
  ["雪山地区", "澳大利亚", -36.4, 148.4, "frogs-altitude"],
  ["南非海岸", "非洲", -33.5, 18, "fur-seals"],
  ["爱荷华", "美国", 41.8, -91.55, "hawks"],
  ["斯坦福", "美国", 37.43, -122.17, "heart-transplant"],
  ["哥本哈根", "丹麦", 55.68, 12.57, "housing"],
  ["美国沿海", "北大西洋", 30, -80, "hurricanes"],
  ["康涅狄格", "美国", 41.6, -72.7, "judges"],
  ["罗森姆斯特德", "英国", 51.81, -0.36, "oats-splitplot"],
  ["意大利", "欧洲", 42.5, 12.5, "olive-oil"],
  ["亚利桑那", "美国", 33, -112, "pima-diabetes"],
  ["北美洲", "北美洲多地", 48, -101, "rivers"],
  ["加利福尼亚", "美国", 36.8, -119.4, "schools"],
  ["东北太平洋", "太平洋", 40, -145, "seal-tracks"],
  ["路易斯安那", "美国", 31, -92, "soils-chemistry"],
  ["奥斯汀", "美国", 30.28, -97.74, "teaching-evals"],
  ["悉尼至墨尔本", "澳大利亚", -35.9, 147.9, "travel"],
  ["温莎", "加拿大", 42.31, -83.03, "windsor"],
];
export const anchors: Anchor[] = areas.map(([name, place, lat, lon, ids]) => ({
  name,
  place,
  lat,
  lon,
  ids: ids.split(" "),
}));
export const sky = [
  ["太阳", "sun solar-index"],
  ["月球", "lunar mayer-moon"],
  ["火星", "mars"],
  ["土星", "saturn"],
  ["恒星", "stars-hr kepler"],
  ["系外行星", "exo"],
  ["北冕座", "galaxies"],
  ["室女座 γ", "virginis-orbit"],
].map(([name, ids]) => ({ name, ids: ids.split(" ") }));
const world = new Set(
  "greenhouse-gases paralympic-1500 book-titles spaceflight airpassengers sea-level quake bolide living-planet rain airline-safety atmospheric-oscillations chess coffee football growth islands social-mobility swim temp-carbon tennis".split(
    " ",
  ),
);
const earth = new Map(anchors.flatMap((a) => a.ids.map((id) => [id, a] as const)));
export const pointFor = (id: string) => earth.get(id);
export function regionOf(id: string): Exclude<Region, "all"> {
  if (earth.has(id)) return "place";
  if (sky.some((a) => a.ids.includes(id))) return "sky";
  return world.has(id) || id.startsWith("wdi-") ? "world" : "other";
}
export function placeOf(id: string) {
  const a = earth.get(id);
  return a
    ? a.place + " · " + a.name
    : sky.find((s) => s.ids.includes(id))?.name || (regionOf(id) === "world" ? "全球与跨地区" : "无单一地点");
}
