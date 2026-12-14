"use strict";
const KEY = "state", IMG = "bgImage", WKEY = "weather";
const EARLY = "nl-early";
let earlyJson = "";
(() => {
  try {
    const e = JSON.parse(localStorage.getItem(EARLY) || "null");
    if (e) {
      document.documentElement.dataset.theme = !e.theme || e.theme === "auto"
        ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : e.theme;
      if (e.bg === "color" && /^#[0-9a-f]{6}$/i.test(e.color)) document.body.style.backgroundColor = e.color;
    }
  } catch (err) { /* first run */ }
  setTimeout(() => { document.documentElement.dataset.ready = "1"; }, 2000);
})();

const ICON_SERVICE = "https://services.bonjourr.fr/favicon/blob/";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36));
const get = (o, p) => p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
const set = (o, p, v) => { const ks = p.split("."), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };
const clone = (o) => JSON.parse(JSON.stringify(o));
const normName = (s) => String(s || "").trim().toLowerCase();

const TYPES = ["time", "greeting", "weather", "links", "calendar"];
const TYPE_NAMES = { time: "Clock & date", greeting: "Greeting", weather: "Weather", links: "Quick links", calendar: "Calendar" };
const MAX_ROWS = 8, MAX_WIDGETS = 16, MAX_PRESETS = 12;
const SHORT = { time: "Clock", greeting: "Greeting", weather: "Weather", links: "Links", calendar: "Calendar" };
const CELL = { time: "T", greeting: "G", weather: "W", links: "L", calendar: "C" };
const A = ["start", "center", "end"];
const ORIENTS = ["landscape", "portrait"];
const SIZE_KEYS = ["look.scale", "look.greetingSize", "look.weatherSize", "look.calendarSize", "look.linksSize", "clock.size"];
const SHOW_KEYS = ["clock.show", "date.show", "greeting.show", "weather.show", "links.show"];

const DEFAULT_SETTINGS = () => ({
  layout: { cols: 1, rows: 4, width: 100, gap: 100, rowHeight: 100 },
  clock: { show: true, seconds: false, hour12: false, ampm: true, tz: "auto", size: 100, world: false, locale: "en-US", localeCustom: "en-US" },
  world: [
    { region: "Istanbul", tz: "Europe/Istanbul" }, { region: "Petersburg", tz: "Europe/Moscow" },
    { region: "UTC", tz: "UTC" }, { region: "Shanghai", tz: "Asia/Shanghai" },
  ],
  date: { show: true, format: "auto", custom: "%A, %B %e" },
  greeting: { show: true, name: "", custom: false, texts: { morning: "", afternoon: "", evening: "", night: "" }, locale: "en-US", localeCustom: "en-US" },
  weather: { show: true, mode: "city", city: "", unit: "metric", forecast: true, feels: true, symbol: false, locale: "en-US", localeCustom: "en-US" },
  links: { show: true, labels: true, newTab: false, icons: "auto", radius: 1.1 },
  look: { theme: "auto", splitTheme: false, bg: "none", bgLink: "", color: "#1c1c1f", dim: 30, blur: 0, accent: "", font: "sans", scale: 100, greetingSize: 100, weatherSize: 100, calendarSize: 100, linksSize: 100, css: "" },
});

const DEFAULT_ITEMS = () => [
  { id: uid(), type: "link", title: "Mozilla", url: "https://www.mozilla.org/" },
  {
    id: uid(), type: "group", title: "Example menu",
    entries: [
      { kind: "heading", title: "Reference" },
      { kind: "link", title: "MDN", url: "https://developer.mozilla.org/" },
      { kind: "link", title: "Firefox Source Docs", url: "https://firefox-source-docs.mozilla.org/" },
      { kind: "sep" },
      { kind: "link", title: "GitHub", url: "https://github.com/" },
    ],
  },
];

const defaultOpts = (type) =>
  type === "time" ? { region: "", tz: "" } :
  type === "weather" ? { city: "" } :
  type === "calendar" ? { weekStart: "auto", weekNums: false } : {};

const DEFAULT_WIDGETS = () => TYPES.map((type, i) => ({
  id: uid(), type, on: true, pos: [i, 0], size: [1, 1], greet: false,
  align: { h: "center", v: "center", t: "center" },
  opts: defaultOpts(type),
  ...(type === "links" ? { items: DEFAULT_ITEMS() } : {}),
}));

const tzCache = new Map();
const tzOk = (tz) => {
  if (!tzCache.has(tz)) {
    try { new Intl.DateTimeFormat(undefined, { timeZone: tz }); tzCache.set(tz, true); }
    catch (err) { tzCache.set(tz, false); }
  }
  return tzCache.get(tz);
};
const OFFSET = /^(?:UTC|GMT)?\s*([+-])\s*(\d{1,2})(?::?([0-5]\d))?$/i;
function parseOffset(v) {
  const m = OFFSET.exec(String(v).trim());
  if (!m) return null;
  const hh = +m[2], mm = +(m[3] || 0);
  if (hh > 14 || (hh === 14 && mm)) return null;
  return { min: (m[1] === "-" ? -1 : 1) * (hh * 60 + mm), label: "UTC" + m[1] + String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0") };
}
const fixTz = (fallback) => (v) => {
  v = String(v).trim();
  if (!v) return fallback;
  if (v === "auto") return v;
  if (/^(?:UTC|GMT)?\s*[+-]/i.test(v)) { const o = parseOffset(v); return o ? o.label : fallback; }
  return tzOk(v) ? v : fallback;
};

const LOCALES = [
  ["en-US", "English (US)"], ["en-GB", "English (UK)"], ["tr", "Türkçe"], ["de", "Deutsch"],
  ["fr", "Français"], ["es", "Español"], ["it", "Italiano"], ["pt-BR", "Português (Brasil)"],
  ["nl", "Nederlands"], ["pl", "Polski"], ["ru", "Русский"], ["uk", "Українська"],
  ["sv", "Svenska"], ["da", "Dansk"], ["nb", "Norsk bokmål"], ["fi", "Suomi"],
  ["cs", "Čeština"], ["el", "Ελληνικά"], ["hu", "Magyar"], ["ro", "Română"],
  ["ja", "日本語"], ["ko", "한국어"], ["zh-CN", "简体中文"], ["ar", "العربية"],
  ["hi", "हिन्दी"], ["id", "Bahasa Indonesia"], ["vi", "Tiếng Việt"],
];
const LOCALE_OPTS = [...LOCALES, ["custom", "Custom…"]];

const L10N = {
  en: { g: ["Good morning", "Good afternoon", "Good evening", "Good night", "Sweet dreams"], w: { clear: "Clear", mostly: "Mostly clear", partly: "Partly cloudy", overcast: "Overcast", fog: "Fog", drizzle: "Drizzle", rain: "Rain", freezing: "Freezing rain", snow: "Snow", showers: "Showers", snowshowers: "Snow showers", storm: "Thunderstorm", cloudy: "Cloudy" }, feels: "feels like", hi: "H", lo: "L" },
  tr: { g: ["Günaydın", "İyi günler", "İyi akşamlar", "İyi geceler", "Tatlı rüyalar"], w: { clear: "Açık", mostly: "Az bulutlu", partly: "Parçalı bulutlu", overcast: "Kapalı", fog: "Sis", drizzle: "Çiseleme", rain: "Yağmur", freezing: "Dondurucu yağmur", snow: "Kar", showers: "Sağanak", snowshowers: "Kar sağanağı", storm: "Gök gürültülü fırtına", cloudy: "Bulutlu" }, feels: "hissedilen", hi: "Y", lo: "D" },
  de: { g: ["Guten Morgen", "Guten Tag", "Guten Abend", "Gute Nacht", "Süße Träume"], w: { clear: "Klar", mostly: "Überwiegend klar", partly: "Teilweise bewölkt", overcast: "Bedeckt", fog: "Nebel", drizzle: "Nieselregen", rain: "Regen", freezing: "Gefrierender Regen", snow: "Schnee", showers: "Schauer", snowshowers: "Schneeschauer", storm: "Gewitter", cloudy: "Bewölkt" }, feels: "gefühlt", hi: "H", lo: "T" },
  fr: { g: ["Bonjour", "Bon après-midi", "Bonsoir", "Bonne nuit", "Fais de beaux rêves"], w: { clear: "Dégagé", mostly: "Plutôt dégagé", partly: "Partiellement nuageux", overcast: "Couvert", fog: "Brouillard", drizzle: "Bruine", rain: "Pluie", freezing: "Pluie verglaçante", snow: "Neige", showers: "Averses", snowshowers: "Averses de neige", storm: "Orage", cloudy: "Nuageux" }, feels: "ressenti", hi: "H", lo: "B" },
  es: { g: ["Buenos días", "Buenas tardes", "Buenas noches", "Buenas noches", "Dulces sueños"], w: { clear: "Despejado", mostly: "Mayormente despejado", partly: "Parcialmente nublado", overcast: "Cubierto", fog: "Niebla", drizzle: "Llovizna", rain: "Lluvia", freezing: "Lluvia engelante", snow: "Nieve", showers: "Chubascos", snowshowers: "Chubascos de nieve", storm: "Tormenta", cloudy: "Nublado" }, feels: "sensación", hi: "Máx", lo: "Mín" },
  it: { g: ["Buongiorno", "Buon pomeriggio", "Buonasera", "Buonanotte", "Sogni d'oro"], w: { clear: "Sereno", mostly: "Prevalentemente sereno", partly: "Parzialmente nuvoloso", overcast: "Coperto", fog: "Nebbia", drizzle: "Pioviggine", rain: "Pioggia", freezing: "Pioggia congelantesi", snow: "Neve", showers: "Rovesci", snowshowers: "Rovesci di neve", storm: "Temporale", cloudy: "Nuvoloso" }, feels: "percepita", hi: "Max", lo: "Min" },
  pt: { g: ["Bom dia", "Boa tarde", "Boa noite", "Boa noite", "Bons sonhos"], w: { clear: "Limpo", mostly: "Predominantemente limpo", partly: "Parcialmente nublado", overcast: "Encoberto", fog: "Nevoeiro", drizzle: "Chuvisco", rain: "Chuva", freezing: "Chuva congelante", snow: "Neve", showers: "Pancadas de chuva", snowshowers: "Pancadas de neve", storm: "Trovoada", cloudy: "Nublado" }, feels: "sensação", hi: "Máx", lo: "Mín" },
  nl: { g: ["Goedemorgen", "Goedemiddag", "Goedenavond", "Goedenacht", "Slaap lekker"], w: { clear: "Helder", mostly: "Overwegend helder", partly: "Gedeeltelijk bewolkt", overcast: "Zwaar bewolkt", fog: "Mist", drizzle: "Motregen", rain: "Regen", freezing: "IJzel", snow: "Sneeuw", showers: "Buien", snowshowers: "Sneeuwbuien", storm: "Onweer", cloudy: "Bewolkt" }, feels: "gevoeld", hi: "H", lo: "L" },
  pl: { g: ["Dzień dobry", "Dzień dobry", "Dobry wieczór", "Dobranoc", "Słodkich snów"], w: { clear: "Bezchmurnie", mostly: "Przeważnie bezchmurnie", partly: "Częściowe zachmurzenie", overcast: "Pochmurno", fog: "Mgła", drizzle: "Mżawka", rain: "Deszcz", freezing: "Marznący deszcz", snow: "Śnieg", showers: "Przelotne opady", snowshowers: "Przelotny śnieg", storm: "Burza", cloudy: "Zachmurzenie" }, feels: "odczuwalna", hi: "Maks", lo: "Min" },
  ru: { g: ["Доброе утро", "Добрый день", "Добрый вечер", "Спокойной ночи", "Сладких снов"], w: { clear: "Ясно", mostly: "Преимущественно ясно", partly: "Переменная облачность", overcast: "Пасмурно", fog: "Туман", drizzle: "Морось", rain: "Дождь", freezing: "Ледяной дождь", snow: "Снег", showers: "Ливни", snowshowers: "Снежные ливни", storm: "Гроза", cloudy: "Облачно" }, feels: "ощущается", hi: "Макс", lo: "Мин" },
  uk: { g: ["Доброго ранку", "Доброго дня", "Доброго вечора", "На добраніч", "Солодких снів"], w: { clear: "Ясно", mostly: "Переважно ясно", partly: "Мінлива хмарність", overcast: "Похмуро", fog: "Туман", drizzle: "Мряка", rain: "Дощ", freezing: "Крижаний дощ", snow: "Сніг", showers: "Зливи", snowshowers: "Снігові зливи", storm: "Гроза", cloudy: "Хмарно" }, feels: "відчувається", hi: "Макс", lo: "Мін" },
  sv: { g: ["God morgon", "God eftermiddag", "God kväll", "God natt", "Sov gott"], w: { clear: "Klart", mostly: "Mestadels klart", partly: "Delvis molnigt", overcast: "Mulet", fog: "Dimma", drizzle: "Duggregn", rain: "Regn", freezing: "Underkylt regn", snow: "Snö", showers: "Skurar", snowshowers: "Snöbyar", storm: "Åska", cloudy: "Molnigt" }, feels: "känns som", hi: "H", lo: "L" },
  da: { g: ["Godmorgen", "God eftermiddag", "God aften", "Godnat", "Sov godt"], w: { clear: "Klart", mostly: "Overvejende klart", partly: "Delvist skyet", overcast: "Overskyet", fog: "Tåge", drizzle: "Støvregn", rain: "Regn", freezing: "Isregn", snow: "Sne", showers: "Byger", snowshowers: "Snebyger", storm: "Tordenvejr", cloudy: "Skyet" }, feels: "føles som", hi: "H", lo: "L" },
  nb: { g: ["God morgen", "God ettermiddag", "God kveld", "God natt", "Sov godt"], w: { clear: "Klart", mostly: "For det meste klart", partly: "Delvis skyet", overcast: "Overskyet", fog: "Tåke", drizzle: "Yr", rain: "Regn", freezing: "Underkjølt regn", snow: "Snø", showers: "Byger", snowshowers: "Snøbyger", storm: "Tordenvær", cloudy: "Skyet" }, feels: "føles som", hi: "H", lo: "L" },
  fi: { g: ["Hyvää huomenta", "Hyvää iltapäivää", "Hyvää iltaa", "Hyvää yötä", "Makeita unia"], w: { clear: "Selkeää", mostly: "Enimmäkseen selkeää", partly: "Puolipilvistä", overcast: "Pilvistä", fog: "Sumua", drizzle: "Tihkusadetta", rain: "Sadetta", freezing: "Jäätävää sadetta", snow: "Lumisadetta", showers: "Kuuroja", snowshowers: "Lumikuuroja", storm: "Ukkosta", cloudy: "Pilvistä" }, feels: "tuntuu kuin", hi: "Ylin", lo: "Alin" },
  cs: { g: ["Dobré ráno", "Dobré odpoledne", "Dobrý večer", "Dobrou noc", "Sladké sny"], w: { clear: "Jasno", mostly: "Převážně jasno", partly: "Částečně oblačno", overcast: "Zataženo", fog: "Mlha", drizzle: "Mrholení", rain: "Déšť", freezing: "Mrznoucí déšť", snow: "Sníh", showers: "Přeháňky", snowshowers: "Sněhové přeháňky", storm: "Bouřka", cloudy: "Oblačno" }, feels: "pocitově", hi: "Max", lo: "Min" },
  el: { g: ["Καλημέρα", "Καλό απόγευμα", "Καλησπέρα", "Καληνύχτα", "Όνειρα γλυκά"], w: { clear: "Αίθριος", mostly: "Κυρίως αίθριος", partly: "Μερικώς συννεφιασμένο", overcast: "Νεφελώδης", fog: "Ομίχλη", drizzle: "Ψιλή βροχή", rain: "Βροχή", freezing: "Παγωμένη βροχή", snow: "Χιόνι", showers: "Μπόρες", snowshowers: "Μπόρες χιονιού", storm: "Καταιγίδα", cloudy: "Συννεφιά" }, feels: "αισθητή", hi: "Μέγ", lo: "Ελάχ" },
  hu: { g: ["Jó reggelt", "Jó napot", "Jó estét", "Jó éjszakát", "Szép álmokat"], w: { clear: "Tiszta", mostly: "Többnyire tiszta", partly: "Részben felhős", overcast: "Borult", fog: "Köd", drizzle: "Szitálás", rain: "Eső", freezing: "Ónos eső", snow: "Hó", showers: "Záporok", snowshowers: "Hózáporok", storm: "Vihar", cloudy: "Felhős" }, feels: "érzet", hi: "Max", lo: "Min" },
  ro: { g: ["Bună dimineața", "Bună ziua", "Bună seara", "Noapte bună", "Vise plăcute"], w: { clear: "Senin", mostly: "În general senin", partly: "Parțial noros", overcast: "Înnorat", fog: "Ceață", drizzle: "Burniță", rain: "Ploaie", freezing: "Ploaie înghețată", snow: "Ninsoare", showers: "Averse", snowshowers: "Averse de ninsoare", storm: "Furtună", cloudy: "Noros" }, feels: "se simte ca", hi: "Max", lo: "Min" },
  ja: { g: ["おはようございます", "こんにちは", "こんばんは", "おやすみなさい", "良い夢を"], w: { clear: "快晴", mostly: "晴れ", partly: "一部曇り", overcast: "曇り", fog: "霧", drizzle: "霧雨", rain: "雨", freezing: "着氷性の雨", snow: "雪", showers: "にわか雨", snowshowers: "にわか雪", storm: "雷雨", cloudy: "曇り" }, feels: "体感", hi: "最高", lo: "最低" },
  ko: { g: ["좋은 아침이에요", "안녕하세요", "좋은 저녁이에요", "안녕히 주무세요", "좋은 꿈 꾸세요"], w: { clear: "맑음", mostly: "대체로 맑음", partly: "구름 조금", overcast: "흐림", fog: "안개", drizzle: "이슬비", rain: "비", freezing: "어는 비", snow: "눈", showers: "소나기", snowshowers: "눈 소나기", storm: "뇌우", cloudy: "구름 많음" }, feels: "체감", hi: "최고", lo: "최저" },
  zh: { g: ["早上好", "下午好", "晚上好", "晚安", "做个好梦"], w: { clear: "晴", mostly: "大部晴朗", partly: "局部多云", overcast: "阴", fog: "雾", drizzle: "毛毛雨", rain: "雨", freezing: "冻雨", snow: "雪", showers: "阵雨", snowshowers: "阵雪", storm: "雷暴", cloudy: "多云" }, feels: "体感", hi: "高", lo: "低" },
  ar: { g: ["صباح الخير", "طاب يومك", "مساء الخير", "تصبح على خير", "أحلام سعيدة"], w: { clear: "صافٍ", mostly: "صافٍ غالبًا", partly: "غائم جزئيًا", overcast: "غائم", fog: "ضباب", drizzle: "رذاذ", rain: "مطر", freezing: "مطر متجمد", snow: "ثلج", showers: "زخات مطر", snowshowers: "زخات ثلج", storm: "عاصفة رعدية", cloudy: "غائم" }, feels: "الإحساس", hi: "العظمى", lo: "الصغرى" },
  hi: { g: ["सुप्रभात", "नमस्कार", "शुभ संध्या", "शुभ रात्रि", "मीठे सपने"], w: { clear: "साफ़", mostly: "अधिकतर साफ़", partly: "आंशिक रूप से बादल", overcast: "बादल छाए", fog: "कोहरा", drizzle: "बूंदाबांदी", rain: "बारिश", freezing: "जमने वाली बारिश", snow: "बर्फ़", showers: "बौछारें", snowshowers: "हिम बौछारें", storm: "गरज के साथ तूफ़ान", cloudy: "बादल" }, feels: "महसूस", hi: "अधि", lo: "न्यून" },
  id: { g: ["Selamat pagi", "Selamat siang", "Selamat sore", "Selamat malam", "Mimpi indah"], w: { clear: "Cerah", mostly: "Umumnya cerah", partly: "Berawan sebagian", overcast: "Mendung", fog: "Kabut", drizzle: "Gerimis", rain: "Hujan", freezing: "Hujan beku", snow: "Salju", showers: "Hujan sesaat", snowshowers: "Hujan salju", storm: "Badai petir", cloudy: "Berawan" }, feels: "terasa", hi: "Maks", lo: "Min" },
  vi: { g: ["Chào buổi sáng", "Chào buổi chiều", "Chào buổi tối", "Chúc ngủ ngon", "Những giấc mơ đẹp"], w: { clear: "Quang đãng", mostly: "Phần lớn quang đãng", partly: "Có mây một phần", overcast: "U ám", fog: "Sương mù", drizzle: "Mưa phùn", rain: "Mưa", freezing: "Mưa băng", snow: "Tuyết", showers: "Mưa rào", snowshowers: "Mưa tuyết", storm: "Dông", cloudy: "Có mây" }, feels: "cảm giác", hi: "Cao", lo: "Thấp" },
};
const sub = (loc) => String(loc).split("-")[0].toLowerCase();
const tr = (loc) => L10N[sub(loc)] || L10N.en;
const fixLocale = (v) => {
  v = String(v).trim();
  if (!v) return "en-US";
  try {
    const c = Intl.getCanonicalLocales(v)[0];
    return c && Intl.DateTimeFormat.supportedLocalesOf([c]).length ? c : "en-US";
  } catch (err) { return "en-US"; }
};
const localeOf = (domain) => {
  const d = S()[domain];
  return d.locale === "custom" ? (d.localeCustom || "en-US") : d.locale;
};

const RAIL = [];
const SCHEMA = [
  { title: "Layout", custom: true, items: [
    { k: "layout.cols", t: "seg", l: "Columns", o: [[1, "1"], [2, "2"], [3, "3"]] },
    { k: "layout.rows", t: "range", l: "Rows", min: 1, max: MAX_ROWS, unit: "" },
  ] },
  { title: "Sizing", items: [
    { k: "layout.width", t: "range", l: "Page width", min: 30, max: 100, unit: "%" },
    { k: "layout.rowHeight", t: "range", l: "Grid height", min: 30, max: 100, unit: "%" },
    { k: "layout.gap", t: "range", l: "Spacing", min: 0, max: 200, unit: "%" },
    { k: "look.scale", t: "range", l: "UI size", min: 70, max: 150, unit: "%" },
    { k: "clock.size", t: "range", l: "Clock size", min: 50, max: 500, unit: "%" },
    { k: "look.greetingSize", t: "range", l: "Greeting size", min: 50, max: 200, unit: "%" },
    { k: "look.weatherSize", t: "range", l: "Weather size", min: 50, max: 200, unit: "%" },
    { k: "look.calendarSize", t: "range", l: "Calendar size", min: 50, max: 150, unit: "%" },
    { k: "look.linksSize", t: "range", l: "Links size", min: 50, max: 200, unit: "%" },
  ] },
  { title: "Appearance", items: [
    { k: "look.theme", t: "select", l: "Theme", o: [["auto", "Follow the browser"], ["light", "Light"], ["dark", "Dark"]] },
    { k: "look.bg", t: "select", l: "Background", o: [["none", "Transparent (browser theme)"], ["color", "Colour"], ["image", "Image (not exported)"], ["link", "Image link (exported)"]] },
    { k: "look.color", t: "color", l: "Background colour", if: (s) => s.look.bg === "color" },
    { t: "image", l: "Background image", if: (s) => s.look.bg === "image" },
    { k: "look.bgLink", t: "text", l: "Image address", ph: "https://example.com/wallpaper.jpg", if: (s) => s.look.bg === "link", fix: (v) => normUrl(v) || "" },
    { k: "look.dim", t: "range", l: "Image dimming", min: 0, max: 90, unit: "%", if: (s) => s.look.bg === "image" || s.look.bg === "link" },
    { k: "look.blur", t: "range", l: "Image blur", min: 0, max: 40, unit: "px", if: (s) => s.look.bg === "image" || s.look.bg === "link" },
    { k: "look.accent", t: "color", l: "Accent colour (empty = system accent)", reset: true },
    { k: "look.font", t: "select", l: "Font", o: [["sans", "Sans-serif"], ["rounded", "Rounded"], ["serif", "Serif"], ["mono", "Monospace"]] },
    { k: "links.radius", t: "range", l: "Tile corner radius", min: 0, max: 2, step: 0.1, unit: "em" },
    { k: "look.css", t: "textarea", l: "Custom CSS", ph: ".clock { font-weight: 700; }" },
    { k: "look.splitTheme", t: "toggle", l: "Separate layout and sizing for light and dark" },
    { t: "note", l: "When on, the grid, widget positions, spans, alignment and every Sizing slider are stored separately for light and dark, and the page swaps them whenever the theme changes (including Follow the browser). Turning it on copies the current setup into both; turning it off keeps the current one. Presets apply to whichever theme is active." },
  ] },
  { title: "Clock & date", items: [
    { k: "clock.show", t: "toggle", l: "Show clocks" },
    { k: "clock.locale", t: "select", l: "Language (time & date)", o: LOCALE_OPTS, if: (s) => s.clock.show || s.date.show },
    { k: "clock.localeCustom", t: "text", l: "Locale tag", ph: "e.g. en-AU or tr-TR", if: (s) => (s.clock.show || s.date.show) && s.clock.locale === "custom", fix: fixLocale },
    { k: "clock.seconds", t: "toggle", l: "Show seconds", if: (s) => s.clock.show },
    { k: "clock.hour12", t: "toggle", l: "12-hour clock", if: (s) => s.clock.show },
    { k: "clock.ampm", t: "toggle", l: "Show AM / PM", if: (s) => s.clock.show && s.clock.hour12 },
    { k: "clock.tz", t: "text", l: "Default time zone", ph: "auto, Europe/Istanbul or UTC+3", if: (s) => s.clock.show && !s.clock.world, fix: fixTz("auto") },
    { k: "clock.world", t: "toggle", l: "World clocks (first one drives the greeting)", if: (s) => s.clock.show },
    ...[0, 1, 2, 3].map((i) => ({
      t: "pair", if: (s) => s.clock.show && s.clock.world,
      a: { k: "world." + i + ".region", t: "text", l: "Clock " + (i + 1), ph: "Label" },
      b: { k: "world." + i + ".tz", t: "text", l: "Time zone (empty = skip)", ph: "Europe/Istanbul or UTC+3", fix: fixTz("") },
    })),
    { k: "date.show", t: "toggle", l: "Show date" },
    { k: "date.format", t: "select", l: "Date format", if: (s) => s.date.show,
      o: [["auto", "Automatic (language default)"], ["eu", "Weekday 5 March"], ["us", "Weekday, March 5"], ["cn", "March 5 Weekday"], ["custom", "Custom"]] },
    { k: "date.custom", t: "text", l: "Custom format: %a %A %d %e %o %j %V %b %B %m %y %Y", ph: "%A, %B %e", if: (s) => s.date.show && s.date.format === "custom" },
  ] },
  { title: "Greeting", items: [
    { k: "greeting.show", t: "toggle", l: "Show greeting" },
    { k: "greeting.locale", t: "select", l: "Language (greetings)", o: LOCALE_OPTS, if: (s) => s.greeting.show },
    { k: "greeting.localeCustom", t: "text", l: "Locale tag", ph: "e.g. en-AU or tr-TR", if: (s) => s.greeting.show && s.greeting.locale === "custom", fix: fixLocale },
    { k: "greeting.name", t: "text", l: "Your name", if: (s) => s.greeting.show },
    { k: "greeting.custom", t: "toggle", l: "Custom greetings ($name = your name)", if: (s) => s.greeting.show },
    ...["morning", "afternoon", "evening", "night"].map((p) => ({
      k: "greeting.texts." + p, t: "text", l: p[0].toUpperCase() + p.slice(1), ph: "Good " + p + ", $name",
      if: (s) => s.greeting.show && s.greeting.custom,
    })),
  ] },
  { title: "Weather", items: [
    { k: "weather.show", t: "toggle", l: "Show weather" },
    { k: "weather.locale", t: "select", l: "Language (weather)", o: LOCALE_OPTS, if: (s) => s.weather.show },
    { k: "weather.localeCustom", t: "text", l: "Locale tag", ph: "e.g. en-AU or tr-TR", if: (s) => s.weather.show && s.weather.locale === "custom", fix: fixLocale },
    { k: "weather.mode", t: "select", l: "Default location", if: (s) => s.weather.show, o: [["city", "A city I type"], ["geo", "My current location"]] },
    { k: "weather.city", t: "text", l: "Default city", ph: "e.g. Izmir", if: (s) => s.weather.show && s.weather.mode === "city" },
    { k: "weather.unit", t: "select", l: "Unit", if: (s) => s.weather.show, o: [["metric", "Celsius"], ["imperial", "Fahrenheit"]] },
    { k: "weather.feels", t: "toggle", l: "Show feels-like and high / low", if: (s) => s.weather.show },
    { k: "weather.forecast", t: "toggle", l: "Show 3-day forecast", if: (s) => s.weather.show },
    { k: "weather.symbol", t: "toggle", l: "Show °C / °F", if: (s) => s.weather.show },
  ] },
  { title: "Quick links", items: [
    { k: "links.show", t: "toggle", l: "Show quick links" },
    { t: "button", l: "Add link…", run: () => { const w = ensureLinksWidget(); if (w) openEditor(null, "link", w); } },
    { t: "button", l: "Add group…", run: () => { const w = ensureLinksWidget(); if (w) openEditor(null, "group", w); } },
    { t: "button", l: "Edit or remove tiles on the page", run: () => { closeSettings(); setEditing(true); } },
    { k: "links.labels", t: "toggle", l: "Show names under tiles" },
    { k: "links.newTab", t: "toggle", l: "Open links in a new tab" },
    { k: "links.icons", t: "select", l: "Icon source", o: [["auto", "Bonjourr icon service (best coverage)"], ["ddg", "DuckDuckGo"], ["direct", "Website only (private)"]] },
  ] },
  { title: "Presets", custom: true, items: [] },
  { title: "Data", items: [
    { t: "button", l: "Export settings, links and presets", run: () => exportData() },
    { t: "button", l: "Import…", run: () => $("#fileImport").click() },
    { t: "button", l: "Reset everything", run: () => resetAll() },
  ] },
];
const controls = () => [...RAIL, ...SCHEMA.flatMap((s) => s.items.flatMap((i) => (i.t === "pair" ? [i.a, i.b] : i.k ? [i] : [])))];

function pick(def, raw) {
  const out = {};
  for (const k of Object.keys(def)) {
    const d = def[k], r = raw && typeof raw === "object" ? raw[k] : undefined;
    if (Array.isArray(d) && d.length && d.every((x) => x && typeof x === "object")) out[k] = d.map((x, i) => pick(x, Array.isArray(r) ? r[i] : undefined));
    else if (d && typeof d === "object" && !Array.isArray(d)) out[k] = pick(d, r);
    else if (typeof r === typeof d && r !== null) out[k] = typeof r === "string" ? r.slice(0, k === "css" ? 20000 : 300) : r;
    else out[k] = d;
  }
  return out;
}
function sanitizeLayout(l) {
  const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  return {
    cols: [1, 2, 3].includes(l && l.cols) ? l.cols : 1,
    rows: Number.isInteger(l && l.rows) ? Math.min(MAX_ROWS, Math.max(1, l.rows)) : 4,
    width: num(l && l.width, 30, 100, 100),
    gap: num(l && l.gap, 0, 200, 100),
    rowHeight: num(l && l.rowHeight, 30, 100, 100),
  };
}
function clampPlace(q, L) {
  const rs = Math.max(1, Math.min(L.rows, (q && q.size && q.size[0] | 0) || 1));
  const cs = Math.max(1, Math.min(L.cols, (q && q.size && q.size[1] | 0) || 1));
  const r0 = Math.max(0, Math.min(L.rows - rs, (q && q.pos && q.pos[0] | 0) || 0));
  const c0 = Math.max(0, Math.min(L.cols - cs, (q && q.pos && q.pos[1] | 0) || 0));
  return { pos: [r0, c0], size: [rs, cs] };
}
function packWidgets(ws, L, grow) {
  if (grow === undefined) grow = true;
  const taken = new Set();
  const inGrid = (p) => Array.isArray(p) && Number.isInteger(p[0]) && p[0] >= 0 && p[0] < L.rows && Number.isInteger(p[1]) && p[1] >= 0 && p[1] < L.cols;
  const boxFree = (r0, c0, rs, cs) => {
    if (r0 + rs > L.rows || c0 + cs > L.cols) return false;
    for (let r = r0; r < r0 + rs; r++) for (let c = c0; c < c0 + cs; c++) if (taken.has(r + "," + c)) return false;
    return true;
  };
  const free = () => {
    for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) if (!taken.has(r + "," + c)) return [r, c];
    return null;
  };
  const orig = [...ws];
  const active = orig.filter((w) => w.on !== false);
  const ordered = [...active.filter((w) => inGrid(w.pos)), ...active.filter((w) => !inGrid(w.pos))];
  for (const w of ordered) {
    let p = Array.isArray(w.pos) ? [...w.pos] : null;
    let rs = Math.max(1, Math.min(L.rows, (w.size && w.size[0]) || 1));
    let cs = Math.max(1, Math.min(L.cols, (w.size && w.size[1]) || 1));
    if (!inGrid(p)) { p = free(); rs = 1; cs = 1; }
    else if (!boxFree(p[0], p[1], rs, cs)) {
      if (boxFree(p[0], p[1], 1, 1)) { rs = 1; cs = 1; }
      else { p = free(); rs = 1; cs = 1; }
    }
    if (!p && grow && L.rows < MAX_ROWS) { L.rows++; p = free(); rs = 1; cs = 1; }
    if (!p) { w.on = false; continue; }
    for (let r = p[0]; r < p[0] + rs; r++) for (let c = p[1]; c < p[1] + cs; c++) taken.add(r + "," + c);
    w.pos = p;
    w.size = [rs, cs];
  }
  ws.length = 0;
  ws.push(...orig);
}
function spanMap(ws, L, visibleOnly) {
  const map = new Map();
  for (const w of ws) {
    if (w.on === false) continue;
    if (!Array.isArray(w.pos)) continue;
    if (visibleOnly && !widgetShown(w) && !layoutEdit) continue;
    const r0 = w.pos[0], c0 = w.pos[1];
    const rs = (w.size && w.size[0]) || 1, cs = (w.size && w.size[1]) || 1;
    map.set(w.id, [r0, Math.min(L.rows - 1, r0 + rs - 1), c0, Math.min(L.cols - 1, c0 + cs - 1)]);
  }
  return map;
}
const normUrl = (raw) => {
  raw = String(raw || "").trim();
  if (!raw) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = "https://" + raw;
  try { const u = new URL(raw); return u.protocol === "https:" || u.protocol === "http:" ? u.href : null; }
  catch (err) { return null; }
};
function sanitizeEntries(list) {
  const out = [];
  for (const e of Array.isArray(list) ? list : []) {
    if (!e) continue;
    if (e.kind === "sep") out.push({ kind: "sep" });
    else if (e.kind === "heading" && e.title) out.push({ kind: "heading", title: String(e.title).slice(0, 80) });
    else if (e.kind === "link") {
      const url = normUrl(e.url);
      if (url) out.push({ kind: "link", title: String(e.title || "").slice(0, 80), url });
    }
  }
  return out;
}
function sanitizeItems(list) {
  const items = [];
  for (const it of Array.isArray(list) ? list : []) {
    if (!it) continue;
    const id = String(it.id || uid()), title = String(it.title || "").slice(0, 80);
    if (it.type === "link") { const url = normUrl(it.url); if (url) items.push({ id, type: "link", title, url }); }
    else if (it.type === "group") items.push({ id, type: "group", title, entries: sanitizeEntries(it.entries) });
  }
  return items;
}
function sanitizeWidgets(raw, L, idMap, grow) {
  let src = Array.isArray(raw && raw.widgets) ? raw.widgets : null;
  if (!src) {
    const old = (raw && raw.settings && raw.settings.layout) || {};
    src = TYPES.filter((t) => t !== "calendar").map((type) => ({
      id: uid(), type, on: true,
      pos: old.pos && old.pos[type], span: old.span && old.span[type], align: old.align && old.align[type],
      opts: {}, items: type === "links" ? raw && raw.items : undefined,
    }));
  }
  const seen = new Set(), ws = [];
  for (const r of src.slice(0, MAX_WIDGETS)) {
    if (!r || !TYPES.includes(r.type)) continue;
    let id = typeof r.id === "string" && r.id ? r.id : uid();
    if (seen.has(id)) id = uid();
    seen.add(id);
    if (idMap && typeof r.id === "string" && r.id) idMap[r.id] = id;
    const a = r.align || {};
    const geo = clampPlace({
      pos: Array.isArray(r.pos) ? r.pos : [0, 0],
      size: Array.isArray(r.size) && r.size.length === 2 ? r.size : [r.vspan ? L.rows : 1, r.span ? L.cols : 1],
    }, L);
    const w = {
      id, type: r.type,
      on: r.on !== false,
      pos: Array.isArray(r.pos) ? geo.pos : null,
      size: geo.size,
      greet: r.type !== "greeting" && r.greet === true,
      align: {
        h: A.includes(a.h) ? a.h : "center",
        v: A.includes(a.v) ? a.v : "center",
        t: ["left", "center", "right"].includes(a.t) ? a.t : "center",
      },
      opts: r.type === "time"
        ? { region: String((r.opts && r.opts.region) || "").slice(0, 40), tz: fixTz("")((r.opts && r.opts.tz) || "") }
        : r.type === "weather"
          ? { city: String((r.opts && r.opts.city) || "").slice(0, 80) }
          : r.type === "calendar"
            ? { weekStart: ["auto", "mon", "sun"].includes(r.opts && r.opts.weekStart) ? r.opts.weekStart : "auto", weekNums: !!(r.opts && r.opts.weekNums) }
            : {},
    };
    if (r.type === "links") w.items = sanitizeItems(r.items);
    ws.push(w);
  }
  if (!ws.length) ws.push(...DEFAULT_WIDGETS());
  packWidgets(ws, L, grow);
  return ws;
}
function sanitizeOrient(raw, ids) {
  const o = raw && typeof raw === "object" ? raw : {};
  const out = { landscape: "", portrait: "", active: "" };
  for (const k of ["landscape", "portrait", "active"]) {
    const v = typeof o[k] === "string" ? o[k] : "";
    out[k] = ids.has(v) ? v : "";
  }
  return out;
}
function remapPresets(presets, map) {
  if (!map || !Object.keys(map).length) return presets;
  return presets.map((p) => {
    const place = {};
    for (const id of Object.keys(p.place)) place[map[id] || id] = p.place[id];
    return { ...p, place };
  });
}
function sanitizeProfile(p, map) {
  if (!p || typeof p !== "object") return null;
  const q = sanitizePresets([{ ...p, id: "profile", name: "profile" }])[0];
  if (!q) return null;
  const place = {};
  for (const id of Object.keys(q.place)) place[(map && map[id]) || id] = q.place[id];
  return { layout: q.layout, sizes: q.sizes, place };
}
function sanitize(raw, opts) {
  const grow = !(opts && opts.grow === false);
  if (!raw || typeof raw !== "object") {
    const settings = DEFAULT_SETTINGS(), widgets = DEFAULT_WIDGETS();
    packWidgets(widgets, settings.layout, grow);
    return { settings, widgets, presets: [], orient: { landscape: "", portrait: "", active: "" }, themes: { light: null, dark: null, active: "", ori: "" } };
  }
  const base = DEFAULT_SETTINGS();
  const s = pick(base, raw.settings);
  for (const it of controls()) {
    const v = get(s, it.k);
    if (it.t === "select" && !it.o.some((o) => o[0] === v)) set(s, it.k, get(base, it.k));
    if (it.t === "range") set(s, it.k, Math.min(it.max, Math.max(it.min, Number(v) || it.min)));
    if (it.t === "color" && v && !/^#[0-9a-f]{6}$/i.test(v)) set(s, it.k, get(base, it.k));
    if (it.fix) set(s, it.k, it.fix(String(v)));
  }
  const oldLinks = raw.settings && raw.settings.links;
  if (oldLinks && typeof oldLinks.icons !== "string" && oldLinks.ddg === true) s.links.icons = "ddg";
  s.layout = sanitizeLayout(raw.settings && raw.settings.layout);
  const idMap = {};
  const widgets = sanitizeWidgets(raw, s.layout, idMap, grow);
  const presets = remapPresets(sanitizePresets(raw.presets), idMap);
  const ids = new Set(presets.map((p) => p.id));
  const rt = raw.themes && typeof raw.themes === "object" ? raw.themes : {};
  // v0.7.1: a theme slot is { landscape, portrait }. A legacy v0.7.0 flat profile has no
  // orientation; only the theme that was active at save time is trusted, and it is filed
  // under the orientation the window is in now. The inactive one is rebuilt on first visit.
  const slot = (v, theme) => {
    if (!v || typeof v !== "object") return null;
    if (v.layout) {
      const p = sanitizeProfile(v, idMap);
      if (!p || rt.active !== theme) return null;
      return { landscape: null, portrait: null, [orientNow()]: p };
    }
    const out = { landscape: sanitizeProfile(v.landscape, idMap), portrait: sanitizeProfile(v.portrait, idMap) };
    return out.landscape || out.portrait ? out : null;
  };
  const themes = {
    light: slot(rt.light, "light"),
    dark: slot(rt.dark, "dark"),
    active: rt.active === "light" || rt.active === "dark" ? rt.active : "",
    ori: ORIENTS.includes(rt.ori) ? rt.ori : "",
  };
  if (!s.look.splitTheme) { themes.light = null; themes.dark = null; themes.active = ""; themes.ori = ""; }
  return { settings: s, widgets, presets, orient: sanitizeOrient(raw.orient, ids), themes };
}
const parseEntries = (text) => sanitizeEntries(
  String(text).split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    if (/^-{3,}$/.test(line)) return { kind: "sep" };
    if (line.startsWith("# ")) return { kind: "heading", title: line.slice(2).trim() };
    const bar = line.indexOf("|");
    return bar < 0 ? { kind: "link", title: "", url: line } : { kind: "link", title: line.slice(0, bar).trim(), url: line.slice(bar + 1) };
  })
);
const stringifyEntries = (entries) => entries.map((e) =>
  e.kind === "sep" ? "---" : e.kind === "heading" ? "# " + e.title : (e.title ? e.title + " | " : "") + e.url).join("\n");

let state = sanitize(null);
let presetDirty = false;
const markDirty = () => { if (state.orient.active) { presetDirty = true; renderPresets(); } };
let bgImage = "", bgUrl = "";
async function setBg(v) {
  bgImage = v;
  if (bgUrl.startsWith("blob:")) URL.revokeObjectURL(bgUrl);
  bgUrl = v;
  if (!v) return;
  try { bgUrl = URL.createObjectURL(await (await fetch(v)).blob()); } catch (err) { /* keep data URL */ }
}
let lastJson = "";
let wCache = {};
const S = () => state.settings;
const save = async () => {
  syncProfiles();
  lastJson = JSON.stringify(state);
  await browser.storage.local.set({ [KEY]: JSON.parse(lastJson) });
};
let saveTimer = 0;
const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveTimer = 0; save(); }, 250); };
addEventListener("pagehide", () => { if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; save(); } });
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch (err) { return url; } };
const widgetById = (id) => state.widgets.find((w) => w.id === id);
const widgetsOf = (type) => state.widgets.filter((w) => w.type === type);
const countLinks = (ws) => ws.reduce((n, w) => n + (w.type === "links" ? w.items.reduce((m, it) => m + (it.type === "link" ? 1 : it.entries.filter((e) => e.kind === "link").length), 0) : 0), 0);

function favicon(url, title) {
  const wrap = h("span", "icon");
  let u = null;
  try { u = new URL(url); } catch (err) { u = null; }
  const letter = () => {
    wrap.classList.add("letter");
    const base = (title || "").trim() || (u ? u.hostname.replace(/^www\./, "") : "");
    wrap.textContent = (base[0] || "?").toUpperCase();
  };
  if (!u) { letter(); return wrap; }
  const direct = u.origin + "/favicon.ico";
  const mode = S().links.icons;
  const queue = mode === "direct" ? [direct]
    : mode === "ddg" ? ["https://icons.duckduckgo.com/ip3/" + u.hostname + ".ico", direct]
    : [ICON_SERVICE + u.origin + u.pathname, direct];
  const img = document.createElement("img");
  img.alt = ""; img.decoding = "async"; img.referrerPolicy = "no-referrer"; img.draggable = false;
  let attempt = 0, timer = 0, settled = false;
  const next = () => {
    if (settled) return;
    clearTimeout(timer);
    const src = queue.shift();
    if (src === undefined) { settled = true; img.remove(); letter(); return; }
    const my = ++attempt;
    img.src = src;
    timer = setTimeout(() => {
      if (!wrap.isConnected) return;
      if (my === attempt && (!img.complete || img.naturalWidth === 0)) next();
    }, 6000);
  };
  img.addEventListener("load", () => {
    if (settled) return;
    clearTimeout(timer);
    if (img.naturalWidth === 0) next(); else settled = true;
  });
  img.addEventListener("error", () => { if (!settled) next(); });
  wrap.append(img);
  next();
  return wrap;
}
const SVGNS = "http://www.w3.org/2000/svg";
const ICON_DEFS = {
  sun: [["circle", { cx: 12, cy: 12, r: 5 }], ["path", { d: "M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" }]],
  moon: [["path", { d: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" }]],
  cloud: [["path", { d: "M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" }]],
  rain: [["path", { d: "M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25" }], ["path", { d: "M8 19v2M8 13v2M16 19v2M16 13v2M12 21v2M12 15v2" }]],
  snow: [["path", { d: "M20 17.58A5 5 0 0 0 18 8h-1.26A8 8 0 1 0 4 16.25" }], ["path", { d: "M8 16h.01M8 20h.01M12 18h.01M12 22h.01M16 16h.01M16 20h.01" }]],
  storm: [["path", { d: "M19 16.9A5 5 0 0 0 18 7h-1.26a8 8 0 1 0-11.62 9" }], ["path", { d: "M13 11l-4 6h6l-4 6" }]],
  fog: [["path", { d: "M3 8h18M3 12h18M6 16h12M9 20h6" }]],
};
function svgIcon(name) {
  const svg = document.createElementNS(SVGNS, "svg");
  const attrs = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" };
  for (const k of Object.keys(attrs)) svg.setAttribute(k, attrs[k]);
  for (const def of ICON_DEFS[name] || ICON_DEFS.cloud) {
    const e = document.createElementNS(SVGNS, def[0]);
    for (const k of Object.keys(def[1])) e.setAttribute(k, def[1][k]);
    svg.append(e);
  }
  return svg;
}
function wmo(code, day) {
  if (day === undefined) day = true;
  if (code === 0) return ["clear", day ? "sun" : "moon"];
  if (code === 1) return ["mostly", day ? "sun" : "moon"];
  if (code === 2) return ["partly", "cloud"];
  if (code === 3) return ["overcast", "cloud"];
  if (code === 45 || code === 48) return ["fog", "fog"];
  if (code >= 51 && code <= 57) return ["drizzle", "rain"];
  if (code >= 61 && code <= 67) return ["rain", "rain"];
  if (code >= 71 && code <= 77) return ["snow", "snow"];
  if (code >= 80 && code <= 82) return ["showers", "rain"];
  if (code >= 85 && code <= 86) return ["snowshowers", "snow"];
  if (code >= 95) return ["storm", "storm"];
  return ["cloudy", "cloud"];
}

const stage = $("#stage");
const shellOf = (id) => $("#w-" + CSS.escape(id));
let editing = false, layoutEdit = false;

function widgetShown(w) {
  if (w.on === false) return false;
  const s = S();
  if (w.type === "time") return s.clock.show || s.date.show || w.greet;
  if (w.type === "greeting") return s.greeting.show;
  if (w.type === "weather") return s.weather.show || w.greet;
  if (w.type === "calendar") return true;
  return (s.links.show && (w.items.length > 0 || editing || layoutEdit)) || w.greet;
}
function buildShell(w) {
  const sec = h("section", "widget");
  sec.id = "w-" + w.id;
  sec.dataset.type = w.type;
  if (w.type !== "greeting") {
    const g = h("p", "greet wgreet");
    g.hidden = true; g.dir = "auto";
    sec.append(g);
  }
  if (w.type === "time") sec.append(h("div", "clocks"));
  else if (w.type === "greeting") { const g = h("p", "greet"); g.dir = "auto"; sec.append(g); }
  else if (w.type === "weather") sec.append(h("div", "w-main"));
  else if (w.type === "calendar") sec.append(h("div", "cal"));
  else if (w.type === "links") {
    const ul = h("ul", "grid");
    attachGridEvents(ul, w.id);
    sec.append(ul);
  }
  return sec;
}
let widgetSig = "";
function renderWidgets() {
  const sig = state.widgets.map((w) => w.id + ":" + w.type).join("|");
  const rebuilt = sig !== widgetSig;
  if (rebuilt) {
    widgetSig = sig;
    $$(".widget", stage).forEach((e) => e.remove());
    let overlays = $("#overlays");
    if (!overlays) { overlays = h("div"); overlays.id = "overlays"; stage.append(overlays); }
    for (const w of state.widgets) stage.insertBefore(buildShell(w), overlays);
  }
  for (const w of state.widgets) if (w.type === "links") renderGrid(w);
  applyVisibility();
  applyLayout();
  renderOverlays();
  if (rebuilt) loadAllWeather();
}
function applyVisibility() {
  const s = S();
  for (const w of state.widgets) {
    const e = shellOf(w.id);
    if (!e) continue;
    e.hidden = !widgetShown(w);
    if (w.type === "weather") { const m = $(".w-main", e); if (m) m.hidden = !s.weather.show; }
    if (w.type !== "greeting") { const g = $(".wgreet", e); if (g) g.hidden = !w.greet; }
  }
  stage.style.setProperty("--clock-k", String(s.clock.size / 100));
  stage.style.setProperty("--icon-radius", s.links.radius + "em");
  stage.dataset.labels = s.links.labels ? "on" : "off";
  scheduleFit();
}
const fv = (x) => (x === "start" ? "flex-start" : x === "end" ? "flex-end" : "center");
function applyLayout() {
  const L = S().layout;
  const areas = Array.from({ length: L.rows }, () => Array(L.cols).fill("."));
  const spans = spanMap(state.widgets, L, true);
  state.widgets.forEach((w, i) => {
    const e = shellOf(w.id);
    if (!e) return;
    const span = spans.get(w.id);
    if (span) {
      const r0 = span[0], r1 = span[1], c0 = span[2], c1 = span[3];
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) areas[r][c] = "a" + i;
      e.style.gridArea = "a" + i;
    } else {
      e.style.gridArea = "auto";
    }
    e.style.justifyContent = fv(w.align.v);
    e.style.alignItems = fv(w.align.h);
    e.style.textAlign = w.align.t;
    e.style.setProperty("--jc", w.align.t === "left" ? "flex-start" : w.align.t === "right" ? "flex-end" : "center");
  });
  stage.style.setProperty("--page-w", String(L.width));
  stage.style.setProperty("--page-h", String(L.rowHeight));
  stage.style.setProperty("--gap-k", String(L.gap / 100));
  stage.style.gridTemplateAreas = areas.map((r) => '"' + r.join(" ") + '"').join(" ");
  stage.style.gridTemplateRows = "repeat(" + L.rows + ", 1fr)";
  stage.style.gridTemplateColumns = "repeat(" + L.cols + ", minmax(0, 1fr))";
  scheduleFit();
}

let fitRaf = 0;
function scheduleFit() {
  if (fitRaf) return;
  fitRaf = requestAnimationFrame(() => { fitRaf = 0; fitRows(); });
}
function contentH(e) {
  let sum = 0;
  for (const c of e.children) {
    if (c.hidden) continue;
    const m = getComputedStyle(c);
    sum += c.offsetHeight + (parseFloat(m.marginTop) || 0) + (parseFloat(m.marginBottom) || 0);
  }
  return sum;
}
function fitRows() {
  const L = S().layout, cs = getComputedStyle(stage);
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  let k = 1, wCap = 1;
  stage.style.setProperty("--fit", "1");
  for (let pass = 0; pass < 4; pass++) {
    const spans = spanMap(state.widgets, L, true);
    const rowH = new Array(L.rows).fill(0), multi = [];
    for (const w of state.widgets) {
      const e = shellOf(w.id);
      if (!e || e.hidden || !Array.isArray(w.pos) || !(w.pos[0] < L.rows)) continue;
      const sp = spans.get(w.id) || [w.pos[0], w.pos[0]];
      const hPx = contentH(e);
      if (sp[0] === sp[1]) rowH[sp[0]] = Math.max(rowH[sp[0]], hPx);
      else multi.push([sp[0], sp[1], hPx]);
      if (e.scrollWidth > e.clientWidth + 1) wCap = Math.min(wCap, (k * e.clientWidth) / e.scrollWidth);
    }
    const gapY = parseFloat(getComputedStyle(stage).rowGap) || 0;
    for (const m of multi) {
      const r0 = m[0], r1 = m[1], hPx = m[2];
      const n = r1 - r0 + 1, need = Math.max(0, hPx - gapY * (n - 1));
      let sum = 0;
      for (let r = r0; r <= r1; r++) sum += rowH[r];
      if (need > sum) for (let r = r0; r <= r1; r++) rowH[r] += (need - sum) / n;
    }
    const content = rowH.reduce((a, b) => a + b, 0) + gapY * Math.max(0, L.rows - 1);
    const avail = stage.clientHeight - padY;
    const next = Math.max(0.18, Math.min(1, wCap, content > 0 ? (k * avail) / content : 1));
    if (Math.abs(next - k) < 0.004) break;
    k = next;
    stage.style.setProperty("--fit", k.toFixed(4));
  }
  fitZoom();
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleFit);

function freeCell() {
  const L = S().layout, taken = new Set();
  for (const sp of spanMap(state.widgets, L).values()) {
    for (let r = sp[0]; r <= sp[1]; r++) for (let c = sp[2]; c <= sp[3]; c++) taken.add(r + "," + c);
  }
  for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) if (!taken.has(r + "," + c)) return [r, c];
  return null;
}
function resetLayout() {
  const L = S().layout;
  state.widgets.forEach((w, i) => {
    w.on = true; w.pos = [i, 0]; w.size = [1, 1];
    w.align = { h: "center", v: "center", t: "center" };
  });
  packWidgets(state.widgets, L, true);
  markDirty();
  commitAll();
}
function randomizeLayout() {
  const L = S().layout;
  L.cols = 1 + Math.floor(Math.random() * 3);
  L.rows = 3 + Math.floor(Math.random() * 4);
  L.gap = 40 + Math.floor(Math.random() * 130);
  L.width = 60 + Math.floor(Math.random() * 41);
  L.rowHeight = 60 + Math.floor(Math.random() * 41);
  for (const w of state.widgets) {
    w.on = true;
    w.pos = [Math.floor(Math.random() * L.rows), Math.floor(Math.random() * L.cols)];
    w.size = [1 + Math.floor(Math.random() * 2), 1 + Math.floor(Math.random() * L.cols)];
    w.align = { h: A[Math.floor(Math.random() * 3)], v: A[Math.floor(Math.random() * 3)], t: ["left", "center", "right"][Math.floor(Math.random() * 3)] };
  }
  packWidgets(state.widgets, L, true);
  markDirty();
  commitAll();
  toast("Randomised layout");
}

const portraitMQ = matchMedia("(orientation: portrait)");
const orientNow = () => (portraitMQ.matches ? "portrait" : "landscape");
const presetById = (id) => state.presets.find((p) => p.id === id) || null;
const presetName = (id) => { const p = presetById(id); return p ? p.name : ""; };

function snapshot(name, id) {
  const s = S();
  const sizes = {}, show = {};
  for (const k of SIZE_KEYS) sizes[k] = get(s, k);
  for (const k of SHOW_KEYS) show[k] = get(s, k);
  const place = {};
  for (const w of state.widgets) {
    const geo = clampPlace({ pos: Array.isArray(w.pos) ? w.pos : [0, 0], size: w.size }, s.layout);
    place[w.id] = { pos: geo.pos, size: geo.size, align: { ...w.align }, greet: !!w.greet, on: w.on !== false };
  }
  return { id: id || uid(), name: String(name || "Preset").slice(0, 40), layout: { ...s.layout }, sizes, show, place };
}
function sanitizePresets(raw) {
  const ctl = controls(), out = [], used = new Set();
  for (const p of Array.isArray(raw) ? raw.slice(0, MAX_PRESETS) : []) {
    if (!p || typeof p !== "object") continue;
    const layout = sanitizeLayout(p.layout);
    const sizes = {}, show = {};
    for (const k of SIZE_KEYS) {
      const c = ctl.find((x) => x.k === k), v = Number(p.sizes && p.sizes[k]);
      if (c && Number.isFinite(v)) sizes[k] = Math.min(c.max, Math.max(c.min, v));
    }
    for (const k of SHOW_KEYS) if (p.show && typeof p.show[k] === "boolean") show[k] = p.show[k];
    const place = {};
    const src = p.place && typeof p.place === "object" ? p.place : {};
    for (const id of Object.keys(src).slice(0, MAX_WIDGETS)) {
      const q = src[id];
      if (!q || !Array.isArray(q.pos) || !Array.isArray(q.size)) continue;
      const geo = clampPlace(q, layout);
      place[id] = {
        pos: geo.pos, size: geo.size,
        align: {
          h: A.includes(q.align && q.align.h) ? q.align.h : "center",
          v: A.includes(q.align && q.align.v) ? q.align.v : "center",
          t: ["left", "center", "right"].includes(q.align && q.align.t) ? q.align.t : "center",
        },
        greet: q.greet === true,
        on: q.on !== false,
      };
    }
    let id = typeof p.id === "string" && p.id ? p.id : uid();
    if (used.has(id)) id = uid();
    used.add(id);
    out.push({ id, name: String(p.name || "Preset").slice(0, 40), layout, sizes, show, place });
  }
  return out;
}
function applyPreset(p) {
  const s = S();
  s.layout = { ...p.layout };
  for (const k of Object.keys(p.sizes)) set(s, k, p.sizes[k]);
  for (const k of Object.keys(p.show)) set(s, k, p.show[k]);
  let missing = 0;
  for (const w of state.widgets) {
    const q = p.place[w.id];
    if (!q) { w.on = false; missing++; continue; }
    const geo = clampPlace(q, p.layout);
    w.on = q.on !== false;
    w.pos = geo.pos;
    w.size = geo.size;
    w.align = { ...q.align };
    w.greet = w.type !== "greeting" && q.greet;
  }
  const orient = { ...state.orient, active: p.id };
  state = sanitize({ ...state, orient }, { grow: false });
  presetDirty = false;
  return missing;
}
function resolvedTheme() {
  const t = S().look.theme;
  return t === "light" || t === "dark" ? t : (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}
function snapshotProfile() {
  const p = snapshot("profile", "profile");
  return { layout: p.layout, sizes: p.sizes, place: p.place };
}
function applyProfile(p) {
  const s = S();
  s.layout = { ...p.layout };
  for (const k of Object.keys(p.sizes)) set(s, k, p.sizes[k]);
  for (const w of state.widgets) {
    const q = p.place[w.id];
    if (!q) continue;
    const geo = clampPlace(q, p.layout);
    w.pos = geo.pos;
    w.size = geo.size;
    w.align = { ...q.align };
  }
  packWidgets(state.widgets, s.layout, false);
}
function syncProfiles() {
  const T = state.themes;
  if (!T || !T.active || !T.ori || !S().look.splitTheme) return;
  T[T.active] = T[T.active] || { landscape: null, portrait: null };
  T[T.active][T.ori] = snapshotProfile();
}
/** Enter theme `next` at the current orientation. Returns true if a saved profile was applied. */
function enterTheme(next) {
  const T = state.themes, o = orientNow();
  if (!S().look.splitTheme) { T.active = ""; T.ori = ""; return false; }
  if (T.active === next && T.ori === o) return false;
  syncProfiles(); // stash the outgoing slot while the geometry still belongs to it
  T.active = next; T.ori = o;
  T[next] = T[next] || { landscape: null, portrait: null };
  const p = T[next][o];
  if (p) { applyProfile(p); presetDirty = false; return true; }
  T[next][o] = snapshotProfile(); // first visit: inherit the current layout
  return false;
}
/** Single entry point for "theme or orientation may have changed". Returns true if layout changed. */
function reconcile() {
  if (enterTheme(resolvedTheme())) {
    const id = state.orient[orientNow()];
    if (id && presetById(id)) state.orient.active = id;
    return true;
  }
  const applied = autoPreset(); // no saved slot: fall back to the assigned preset
  if (applied) syncProfiles();
  return applied;
}
function writeBack() {
  if (!presetDirty) return false;
  const cur = presetById(state.orient.active);
  if (!cur || !state.widgets.length) return false;
  Object.assign(cur, snapshot(cur.name, cur.id));
  presetDirty = false;
  return true;
}
function autoPreset() {
  const next = presetById(state.orient[orientNow()]);
  if (!next || state.orient.active === next.id) return false;
  writeBack();
  applyPreset(next);
  return true;
}

async function persistPresets(msg) {
  clearTimeout(saveTimer); saveTimer = 0;
  try {
    await save();
    const back = await browser.storage.local.get(KEY);
    const stored = back && back[KEY];
    const o = stored && stored.orient;
    const ids = new Set((stored && Array.isArray(stored.presets) ? stored.presets : []).map((p) => p.id));
    const ok = !!o
      && ORIENTS.every((k) => o[k] === state.orient[k])
      && o.active === state.orient.active
      && ids.size === state.presets.length
      && state.presets.every((p) => ids.has(p.id));
    if (!ok) {
      diag("Preset state did not persist.", "Storage read-back differs from memory. Export a backup before reloading.");
      return false;
    }
    const d = $("#diag");
    if (d) d.remove();
    if (msg) toast(msg);
    return true;
  } catch (err) {
    diag("Could not write presets to storage.", String((err && err.message) || err));
    return false;
  }
}
function refreshAfterPresetChange() {
  const body = $("#setBody");
  const scroll = body ? body.scrollTop : 0;
  applyAll();
  buildSettings();
  if (body) body.scrollTop = scroll;
}
function assignOrient(kind, id) {
  if (!ORIENTS.includes(kind)) return;
  const valid = id && presetById(id) ? id : "";
  if (state.orient[kind] === valid) return;
  state.orient[kind] = valid;
  const label = valid ? presetName(valid) : "";
  if (kind === orientNow() && valid) {
    writeBack();
    applyPreset(presetById(valid));
  }
  refreshAfterPresetChange();
  persistPresets(valid ? kind[0].toUpperCase() + kind.slice(1) + " → " + label : "Cleared the " + kind + " assignment");
}
function savePreset(raw) {
  if (state.presets.length >= MAX_PRESETS) return toast("That is the maximum number of presets.");
  const name = (String(raw || "").trim() || "Preset " + (state.presets.length + 1)).slice(0, 40);
  const p = snapshot(name);
  state.presets.push(p);
  state.orient.active = p.id;
  presetDirty = false;
  const now = orientNow();
  const autoAssigned = !state.orient[now];
  if (autoAssigned) state.orient[now] = p.id;
  refreshAfterPresetChange();
  const on = Object.keys(p.place).filter((k) => p.place[k].on).length;
  persistPresets("Saved “" + name + "” · " + on + " on, " + (Object.keys(p.place).length - on) + " off" + (autoAssigned ? " · assigned to " + now : ""));
}
function updatePreset(id) {
  const p = presetById(id);
  if (!p) return;
  Object.assign(p, snapshot(p.name, p.id));
  state.orient.active = p.id;
  presetDirty = false;
  refreshAfterPresetChange();
  persistPresets("Updated “" + p.name + "” from the current page");
}
function renamePreset(id, name) {
  const p = presetById(id);
  if (!p) return;
  const next = String(name || "").trim().slice(0, 40);
  if (!next || next === p.name) { renderPresets(); return; }
  p.name = next;
  refreshAfterPresetChange();
  persistPresets("Renamed to “" + next + "”");
}
function deletePreset(id) {
  const p = presetById(id);
  if (!p) return;
  const idx = state.presets.indexOf(p);
  const before = { ...state.orient };
  const copy = clone(p);
  state.presets.splice(idx, 1);
  for (const k of ["landscape", "portrait", "active"]) if (state.orient[k] === id) state.orient[k] = "";
  presetDirty = false;
  refreshAfterPresetChange();
  persistPresets();
  toast("Deleted “" + p.name + "”", () => {
    state.presets.splice(Math.min(idx, state.presets.length), 0, copy);
    state.orient = { ...before };
    refreshAfterPresetChange();
    persistPresets("Restored “" + copy.name + "”");
  });
}
function applyPresetById(id) {
  const p = presetById(id);
  if (!p) return;
  const saved = writeBack();
  const missing = applyPreset(p);
  refreshAfterPresetChange();
  const on = state.widgets.filter((w) => w.on !== false).length;
  const bits = [on + " on", (state.widgets.length - on) + " off"];
  if (missing) bits.push(missing + " not in preset");
  persistPresets("Loaded “" + p.name + "” · " + bits.join(", ") + (saved ? " · previous edits saved" : ""));
}
portraitMQ.addEventListener("change", () => {
  writeBack(); // flush unsaved edits into the outgoing preset first
  if (!reconcile()) { renderPresets(); saveSoon(); return; }
  refreshAfterPresetChange();
  persistPresets("Switched to “" + presetName(state.orient.active) + "” for " + orientNow());
});

let pblock = null;
function renderPresets(box) {
  if (box) pblock = box;
  box = pblock;
  if (!box) return;
  const now = orientNow();
  const o = state.orient;
  const kids = [];

  const status = h("div", "pstatus");
  const live = h("div", "live");
  live.append(h("span", "dot" + (presetDirty ? " dirty" : "")),
    h("span", "", now + " · " + state.presets.length + " preset" + (state.presets.length === 1 ? "" : "s") + (presetDirty ? " · unsaved edits" : "")));
  const map = h("div", "map");
  for (const k of ORIENTS) {
    const line = h("span");
    line.append(document.createTextNode(k[0].toUpperCase() + k.slice(1) + " → "), h("b", "", presetName(o[k]) || "not assigned"));
    map.append(line);
  }
  const activeLine = h("div", "map");
  const al = h("span");
  al.append(document.createTextNode("Active → "), h("b", "", presetName(o.active) || "unsaved layout"));
  activeLine.append(al);
  status.append(live, map, activeLine);
  kids.push(status);
  kids.push(h("p", "note", "A preset stores the grid, every widget's position, span, alignment and on/off state, the size sliders and the Show switches. Applying one restores all of it exactly; widgets the preset does not contain stay off."));

  for (const k of ORIENTS) {
    const wrap = h("div", "passign");
    wrap.append(h("span", "", "Use in " + k + (k === now ? " (current)" : "")));
    const chips = h("div", "pchips");
    const none = h("button", "pchip" + (o[k] ? "" : " on"), "Don't switch");
    none.type = "button";
    none.setAttribute("aria-pressed", String(!o[k]));
    none.addEventListener("click", () => assignOrient(k, ""));
    chips.append(none);
    for (const p of state.presets) {
      const b = h("button", "pchip" + (o[k] === p.id ? " on" : ""), p.name);
      b.type = "button";
      b.setAttribute("aria-pressed", String(o[k] === p.id));
      b.title = "Use “" + p.name + "” whenever the window is in " + k + " mode";
      b.addEventListener("click", () => assignOrient(k, p.id));
      chips.append(b);
    }
    if (!state.presets.length) chips.append(h("span", "note", "Save a preset first."));
    wrap.append(chips);
    kids.push(wrap);
  }

  const nameRow = h("label", "wfield");
  const nameInput = h("input");
  nameInput.type = "text"; nameInput.placeholder = "Preset name"; nameInput.maxLength = 40; nameInput.autocomplete = "off";
  nameInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); savePreset(nameInput.value); } });
  nameRow.append(h("span", "", "Save current page as…"), nameInput);
  const saveBtn = h("button", "btn primary", "Save as new preset");
  saveBtn.type = "button";
  saveBtn.addEventListener("click", () => savePreset(nameInput.value));
  kids.push(nameRow, saveBtn);

  if (!state.presets.length) kids.push(h("div", "pempty", "No presets yet. Arrange the page, switch widgets on or off in the Widgets section, then name and save it here."));

  for (const p of state.presets) {
    const card = h("div", "pcard" + (o.active === p.id ? " active" : ""));
    const head = h("header");
    const nameField = h("input", "pname");
    nameField.type = "text"; nameField.value = p.name; nameField.maxLength = 40; nameField.autocomplete = "off";
    nameField.setAttribute("aria-label", "Preset name");
    nameField.addEventListener("change", () => renamePreset(p.id, nameField.value));
    nameField.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); nameField.blur(); } });
    head.append(nameField);
    if (o.active === p.id) head.append(h("span", "ptag", presetDirty ? "Edited" : "Active"));
    card.append(head);

    const entries = Object.keys(p.place);
    const on = entries.filter((k) => p.place[k].on).length;
    card.append(h("div", "pmeta",
      p.layout.cols + "×" + p.layout.rows + " grid · " + p.layout.width + "% wide · " + p.layout.rowHeight + "% tall · " + on + " on / " + (entries.length - on) + " off"));

    const list = h("div", "plist");
    const known = entries.filter((id) => widgetById(id));
    const unknown = entries.length - known.length;
    for (const id of known) {
      const q = p.place[id], w = widgetById(id);
      const row = h("div", "pitem" + (q.on ? "" : " off"));
      row.append(h("i"), h("span", "", widgetLabel(w)), h("em", "", q.on ? q.size[0] + "×" + q.size[1] + " @ " + (q.pos[0] + 1) + "," + (q.pos[1] + 1) : "off"));
      list.append(row);
    }
    for (const w of state.widgets) {
      if (p.place[w.id]) continue;
      const row = h("div", "pitem off");
      row.append(h("i"), h("span", "", widgetLabel(w)), h("em", "", "not in preset"));
      list.append(row);
    }
    if (unknown) list.append(h("div", "pitem off", unknown + " placement(s) for widgets you no longer have"));
    card.append(list);

    const chips = h("div", "prow");
    chips.append(h("span", "plabel", "Assign"));
    for (const k of ORIENTS) {
      const b = h("button", "pchip mini" + (o[k] === p.id ? " on" : ""), k[0].toUpperCase() + k.slice(1));
      b.type = "button";
      b.setAttribute("aria-pressed", String(o[k] === p.id));
      b.title = o[k] === p.id ? "Stop using this preset in " + k : "Use this preset in " + k;
      b.addEventListener("click", () => assignOrient(k, o[k] === p.id ? "" : p.id));
      chips.append(b);
    }
    card.append(chips);

    const row = h("div", "prow");
    const mk = (label, fn, cls, title) => {
      const b = h("button", "btn " + (cls || ""), label);
      b.type = "button";
      if (title) b.title = title;
      b.addEventListener("click", fn);
      return b;
    };
    row.append(
      mk("Load", () => applyPresetById(p.id), o.active === p.id && !presetDirty ? "on" : "", "Restore this preset exactly"),
      mk("Update", () => updatePreset(p.id), "", "Overwrite this preset with the current page"),
      mk("Delete", () => deletePreset(p.id), "danger", "Delete this preset")
    );
    card.append(row);
    kids.push(card);
  }

  box.replaceChildren(...kids);
}

let selected = null, wblock = null;
function occupant(r, c) {
  const spans = spanMap(state.widgets, S().layout);
  return state.widgets.find((w) => {
    const sp = spans.get(w.id);
    return !!sp && r >= sp[0] && r <= sp[1] && c >= sp[2] && c <= sp[3];
  });
}
function occupantsOf(r0, c0, rs, cs, exceptId) {
  const spans = spanMap(state.widgets, S().layout);
  return state.widgets.filter((w) => {
    if (w.id === exceptId) return false;
    const sp = spans.get(w.id);
    if (!sp) return false;
    return sp[0] <= r0 + rs - 1 && sp[1] >= r0 && sp[2] <= c0 + cs - 1 && sp[3] >= c0;
  });
}
function rectFree(id, r0, c0, r1, c1) {
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const o = occupant(r, c);
    if (o && o.id !== id) return false;
  }
  return true;
}
function moveWidget(id, r, c) {
  const w = widgetById(id);
  if (!w) return false;
  const L = S().layout;
  w.on = true;
  if (!Array.isArray(w.pos)) w.pos = [0, 0];
  const rs = w.size[0], cs = w.size[1];
  const nr0 = Math.max(0, Math.min(L.rows - rs, r));
  const nc0 = Math.max(0, Math.min(L.cols - cs, c));
  if (nr0 === w.pos[0] && nc0 === w.pos[1]) return true;
  const from = [...w.pos];
  const blockers = occupantsOf(nr0, nc0, rs, cs, id);
  if (blockers.length === 1) {
    const o = blockers[0];
    if (o.size[0] <= rs && o.size[1] <= cs) o.pos = [from[0], from[1]];
    else o.on = false;
  } else {
    for (const o of blockers) o.on = false;
  }
  w.pos = [nr0, nc0];
  return true;
}
function resizeWidget(id, dR, dC) {
  const w = widgetById(id);
  if (!w) return false;
  const L = S().layout;
  w.on = true;
  if (!Array.isArray(w.pos)) w.pos = [0, 0];
  const rs = Math.max(1, Math.min(L.rows - w.pos[0], w.size[0] + dR));
  const cs = Math.max(1, Math.min(L.cols - w.pos[1], w.size[1] + dC));
  if (rs === w.size[0] && cs === w.size[1]) return false;
  if (rs > w.size[0] || cs > w.size[1]) {
    for (const o of occupantsOf(w.pos[0], w.pos[1], rs, cs, id)) o.on = false;
  }
  w.size = [rs, cs];
  return true;
}
function clickCell(id, r, c) {
  const w = widgetById(id);
  if (!w) return false;
  const L = S().layout;
  if (w.on === false) return moveWidget(id, r, c);
  const sp = spanMap(state.widgets, L).get(id);
  if (!sp) return moveWidget(id, r, c);
  const r0 = sp[0], r1 = sp[1], c0 = sp[2], c1 = sp[3];
  const rs = r1 - r0 + 1, cs = c1 - c0 + 1;
  if (r >= r0 && r <= r1 && c >= c0 && c <= c1) {
    if (r === r1 && rs > 1) { w.size[0]--; return true; }
    if (c === c1 && cs > 1) { w.size[1]--; return true; }
    if (r === r0 && rs > 1) { w.pos[0]++; w.size[0]--; return true; }
    if (c === c0 && cs > 1) { w.pos[1]++; w.size[1]--; return true; }
    if (rs > 1) { w.size[0] = r - r0 + 1; return true; }
    if (cs > 1) { w.size[1] = c - c0 + 1; return true; }
    return false;
  }
  if (r >= r0 - 1 && r <= r1 + 1 && c >= c0 - 1 && c <= c1 + 1) {
    const nr0 = Math.min(r0, r), nr1 = Math.max(r1, r);
    const nc0 = Math.min(c0, c), nc1 = Math.max(c1, c);
    if (nr1 - nr0 + 1 <= L.rows && nc1 - nc0 + 1 <= L.cols && rectFree(id, nr0, nc0, nr1, nc1)) {
      w.pos = [nr0, nc0]; w.size = [nr1 - nr0 + 1, nc1 - nc0 + 1];
      return true;
    }
  }
  return moveWidget(id, r, c);
}
function placementSnapshot() {
  return state.widgets.map((w) => ({ id: w.id, on: w.on !== false, pos: Array.isArray(w.pos) ? [...w.pos] : null, size: [...w.size] }));
}
function restorePlacement(snap) {
  for (const s of snap) {
    const w = widgetById(s.id);
    if (w) { w.on = s.on; w.pos = s.pos ? [...s.pos] : null; w.size = [...s.size]; }
  }
  packWidgets(state.widgets, S().layout, true);
  applyVisibility(); applyLayout(); renderOverlays(); renderWidgetsBlock(); tick(); markDirty(); saveSoon();
}
function commitPlacement(fn, label) {
  const before = placementSnapshot();
  if (!fn()) return false;
  packWidgets(state.widgets, S().layout, true);
  const moved = state.widgets.filter((w) => {
    const b = before.find((x) => x.id === w.id);
    return b && (b.on !== (w.on !== false) || String(b.pos) !== String(w.pos) || String(b.size) !== String(w.size));
  });
  applyVisibility(); applyLayout(); renderOverlays(); renderWidgetsBlock(); tick(); markDirty(); saveSoon();
  if (moved.length > 1) toast(label + " — " + (moved.length - 1) + " other widget(s) changed", () => restorePlacement(before));
  return true;
}

const widgetLabel = (w) => {
  const label = TYPE_NAMES[w.type] || w.type;
  if (w.type === "time" && w.opts.region) return label + " (" + w.opts.region + ")";
  if (w.type === "weather" && w.opts.city) return label + " (" + w.opts.city + ")";
  return label;
};
function addWidget(type) {
  if (state.widgets.length >= MAX_WIDGETS) return toast("That is the maximum number of widgets.");
  const L = S().layout;
  let p = freeCell();
  if (!p && L.rows < MAX_ROWS) { L.rows++; p = freeCell(); }
  if (!p) return toast("No room left — add a row or a column in the Layout menu first.");
  const w = { id: uid(), type, on: true, pos: p, size: [1, 1], greet: false, align: { h: "center", v: "center", t: "center" }, opts: defaultOpts(type) };
  if (type === "links") w.items = [];
  state.widgets.push(w);
  selected = w.id;
  renderWidgets();
  tick();
  buildSettings();
  markDirty();
  saveSoon();
}
function removeWidget(id) {
  const idx = state.widgets.findIndex((w) => w.id === id);
  if (idx < 0) return;
  const label = widgetLabel(state.widgets[idx]);
  const gone = state.widgets.splice(idx, 1)[0];
  selected = null;
  renderWidgets();
  refreshWidgets();
  save();
  toast("Removed " + label, () => {
    state.widgets.splice(Math.min(idx, state.widgets.length), 0, gone);
    packWidgets(state.widgets, S().layout, true);
    selected = gone.id;
    renderWidgets();
    refreshWidgets();
  });
}
function refreshWidgets() {
  packWidgets(state.widgets, S().layout, true);
  applyVisibility();
  applyLayout();
  renderOverlays();
  renderWidgetsBlock();
  tick();
  loadAllWeather();
  markDirty();
  saveSoon();
}

let widgetDrag = null;
function dropIndicator() {
  let d = $("#dropcell");
  if (!d) { d = h("div"); d.id = "dropcell"; d.hidden = true; stage.append(d); }
  return d;
}
function cellFromPoint(x, y) {
  const L = S().layout, cs = getComputedStyle(stage);
  const rect = stage.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const cols = cs.gridTemplateColumns.split(" ").map(parseFloat).filter((n) => Number.isFinite(n));
  const rows = cs.gridTemplateRows.split(" ").map(parseFloat).filter((n) => Number.isFinite(n));
  if (cols.length !== L.cols || rows.length !== L.rows) return null;
  const lx = ((x - rect.left) / rect.width) * stage.offsetWidth;
  const ly = ((y - rect.top) / rect.height) * stage.offsetHeight;
  const gx = parseFloat(cs.columnGap) || 0, gy = parseFloat(cs.rowGap) || 0;
  const find = (v, tracks, gap, pad) => {
    let p = pad;
    for (let i = 0; i < tracks.length; i++) {
      if (v < p + tracks[i] + gap / 2) return i;
      p += tracks[i] + gap;
    }
    return tracks.length - 1;
  };
  const c = find(lx, cols, gx, parseFloat(cs.paddingLeft) || 0);
  const r = find(ly, rows, gy, parseFloat(cs.paddingTop) || 0);
  if (r < 0 || c < 0 || r >= L.rows || c >= L.cols) return null;
  return [r, c];
}
function endWidgetDrag() {
  widgetDrag = null;
  document.body.classList.remove("widget-dragging");
  const d = $("#dropcell");
  if (d) d.hidden = true;
  $$(".overlay.dragging", stage).forEach((e) => e.classList.remove("dragging"));
}
stage.addEventListener("dragover", (e) => {
  if (!widgetDrag) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  const cell = cellFromPoint(e.clientX, e.clientY);
  const d = dropIndicator();
  if (!cell) { d.hidden = true; return; }
  d.hidden = false;
  d.style.gridRow = (cell[0] + 1) + " / span 1";
  d.style.gridColumn = (cell[1] + 1) + " / span 1";
});
stage.addEventListener("drop", (e) => {
  if (!widgetDrag) return;
  e.preventDefault();
  const id = widgetDrag, cell = cellFromPoint(e.clientX, e.clientY);
  endWidgetDrag();
  if (!cell) return;
  selected = id;
  commitPlacement(() => moveWidget(id, cell[0], cell[1]), "Moved " + (widgetLabel(widgetById(id)) || "widget"));
});
stage.addEventListener("dragleave", (e) => {
  if (widgetDrag && !stage.contains(e.relatedTarget)) { const d = $("#dropcell"); if (d) d.hidden = true; }
});

function renderOverlays() {
  const box = $("#overlays");
  if (!box) return;
  box.replaceChildren();
  if (!layoutEdit) return;
  state.widgets.forEach((w, i) => {
    const off = w.on === false;
    const b = h("button", "overlay" + (w.id === selected ? " selected" : "") + (off ? " isoff" : ""), widgetLabel(w) + (off ? " · off" : ""));
    b.type = "button";
    if (!off) b.style.gridArea = "a" + i;
    else { b.style.gridArea = "auto"; b.style.display = "none"; }
    b.draggable = !off;
    b.title = "Drag to another cell to move or swap. Click to select.";
    b.addEventListener("click", () => { selectWidget(selected === w.id ? null : w.id, selected !== w.id); });
    b.addEventListener("dragstart", (e) => {
      widgetDrag = w.id;
      document.body.classList.add("widget-dragging");
      b.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", w.id);
    });
    b.addEventListener("dragend", endWidgetDrag);
    box.append(b);
  });
}
stage.addEventListener("click", (e) => {
  if (layoutEdit && selected && !e.target.closest(".overlay")) selectWidget(null, false);
});
function selectWidget(id, reveal) {
  selected = id;
  renderOverlays();
  renderWidgetsBlock();
  if (!reveal) return;
  const sec = $$("#setBody details.sec").find((d) => d.firstChild.textContent === "Layout");
  if (sec) sec.open = true;
  const open = wblock && $(".wcard.open", wblock);
  if (open) open.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function syncLayoutEdit() {
  const want = panel.classList.contains("open");
  if (want !== layoutEdit) {
    layoutEdit = want;
    document.body.classList.toggle("layout-edit", want);
    if (!want) endWidgetDrag();
    applyVisibility();
    applyLayout();
    renderOverlays();
  }
  fitZoom();
}
function zoomMath(vw, vh, panelW, x0, y0) {
  const pad = 28, aw = vw - panelW - pad * 2, ah = vh - pad * 2;
  const s = Math.max(0.2, Math.min(1, aw / vw, ah / vh));
  return { s, zx: pad + (aw - vw * s) / 2 - x0 * (1 - s), zy: pad + (ah - vh * s) / 2 - y0 * (1 - s) };
}
function fitZoom() {
  const on = layoutEdit;
  document.body.classList.toggle("fit", on);
  if (!on) { for (const p of ["--zs", "--zx", "--zy"]) stage.style.removeProperty(p); return; }
  const de = document.documentElement;
  const z = zoomMath(de.clientWidth, de.clientHeight, panel.offsetWidth, stage.offsetLeft, stage.offsetTop);
  stage.style.setProperty("--zs", z.s.toFixed(4));
  stage.style.setProperty("--zx", z.zx.toFixed(1) + "px");
  stage.style.setProperty("--zy", z.zy.toFixed(1) + "px");
}
new ResizeObserver(fitZoom).observe(stage);
addEventListener("resize", fitZoom);
addEventListener("resize", scheduleFit);

function widgetCard(w) {
  const L = S().layout, open = w.id === selected, off = w.on === false;
  const card = h("div", "wcard" + (open ? " open" : "") + (off ? " isoff" : ""));
  const top = h("div", "wtop");
  const head = h("button", "whead", widgetLabel(w));
  head.type = "button";
  head.title = widgetLabel(w);
  head.setAttribute("aria-expanded", String(open));
  head.addEventListener("click", () => { selected = open ? null : w.id; renderOverlays(); renderWidgetsBlock(); });
  top.append(head, h("span", "wtag" + (off ? "" : " on"), off ? "Off" : "On"));
  card.append(top);
  if (!open) return card;

  const btn = (label, on, fn, cls) => {
    const b = h("button", "btn cell " + (cls || "") + (on ? " on" : ""), label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  };
  const group = (title, cls, kids) => {
    const d = h("div");
    d.append(h("h3", "", title));
    const g = h("div", "cells " + cls);
    g.append(...kids);
    d.append(g);
    return d;
  };
  const field = (text, ph, val, on) => {
    const l = h("label", "wfield"), i = h("input");
    i.type = "text"; i.placeholder = ph; i.value = val; i.autocomplete = "off"; i.spellcheck = false;
    i.addEventListener("change", () => on(i));
    l.append(h("span", "", text), i);
    return l;
  };
  const act = (label, fn, cls) => { const b = h("button", "btn " + (cls || ""), label); b.type = "button"; b.addEventListener("click", fn); return b; };
  const a = w.align, body = h("div", "wbody");

  const sw = h("label", "switch" + (off ? "" : " on"));
  const swi = h("input");
  swi.type = "checkbox"; swi.checked = !off;
  swi.addEventListener("change", () => {
    w.on = swi.checked;
    if (w.on && !Array.isArray(w.pos)) w.pos = freeCell() || [0, 0];
    refreshWidgets();
  });
  const swtxt = h("span");
  swtxt.append(document.createTextNode("Enabled"), h("small", "", "Presets remember this switch. Off keeps its position and span for later."));
  sw.append(swi, swtxt);
  body.append(sw);

  if (w.type === "time") {
    body.append(
      field("Label (optional)", "e.g. Istanbul", w.opts.region, (i) => { w.opts.region = i.value.trim().slice(0, 40); markDirty(); saveSoon(); tick(); renderWidgetsBlock(); renderOverlays(); }),
      field("Time zone (empty = default from Clock & date)", "Europe/Istanbul or UTC+3", w.opts.tz, (i) => { w.opts.tz = fixTz("")(i.value); markDirty(); saveSoon(); tick(); renderWidgetsBlock(); renderOverlays(); })
    );
  } else if (w.type === "weather") {
    body.append(field("City (empty = default from Weather)", "e.g. Izmir", w.opts.city, (i) => { w.opts.city = i.value.trim().slice(0, 80); markDirty(); saveSoon(); loadWeather(w, true); renderWidgetsBlock(); renderOverlays(); }));
  } else if (w.type === "calendar") {
    const sel = h("label", "wfield"), s = h("select");
    for (const pair of [["auto", "Language default"], ["mon", "Monday"], ["sun", "Sunday"]]) {
      const o = h("option", "", pair[1]); o.value = pair[0]; s.append(o);
    }
    s.value = w.opts.weekStart;
    s.addEventListener("change", () => { w.opts.weekStart = s.value; renderCalendar(w); scheduleFit(); markDirty(); saveSoon(); });
    sel.append(h("span", "", "Week starts on"), s);
    const wl = h("label", "wcheck"), wi = h("input");
    wi.type = "checkbox"; wi.checked = w.opts.weekNums;
    wi.addEventListener("change", () => { w.opts.weekNums = wi.checked; renderCalendar(w); scheduleFit(); markDirty(); saveSoon(); });
    wl.append(wi, document.createTextNode("Show week numbers"));
    body.append(sel, wl);
  } else if (w.type === "links") {
    const row = h("div", "wactions");
    row.append(
      act("Add link…", () => { lastLinksId = w.id; openEditor(null, "link", w); }),
      act("Add group…", () => { lastLinksId = w.id; openEditor(null, "group", w); }),
      act("Edit tiles on the page", () => { lastLinksId = w.id; closeSettings(); setEditing(true); })
    );
    body.append(row, h("p", "note", "This collection has its own tiles; drag tiles between collections while editing."));
  } else {
    body.append(h("p", "note", "Your name, language and custom greetings are in the Greeting section."));
  }

  if (w.type !== "greeting") {
    const gl = h("label", "wcheck"), gi = h("input");
    gi.type = "checkbox"; gi.checked = !!w.greet;
    gi.addEventListener("change", () => { w.greet = gi.checked; refreshWidgets(); });
    gl.append(gi, document.createTextNode("Show greeting here"));
    body.append(gl);
  }

  const sp = spanMap(state.widgets, L).get(w.id) || [w.pos ? w.pos[0] : 0, w.pos ? w.pos[0] : 0, w.pos ? w.pos[1] : 0, w.pos ? w.pos[1] : 0];
  const posWrap = h("div");
  posWrap.append(h("h3", "", "Position"));
  posWrap.append(h("p", "note", off ? "This widget is off. Click any cell to place it and switch it back on." : "Filled = this widget. Click a filled edge to shrink, a dashed neighbour to grow, any other cell to move there."));
  const posCells = h("div", "cells");
  posCells.style.gridTemplateColumns = "repeat(" + L.cols + ", 1fr)";
  for (let r = 0; r < L.rows; r++) {
    for (let c = 0; c < L.cols; c++) {
      const rr = r, cc = c;
      const occ = occupant(rr, cc);
      const mine = occ === w;
      const adjacent = !mine && !off && rr >= sp[0] - 1 && rr <= sp[1] + 1 && cc >= sp[2] - 1 && cc <= sp[3] + 1;
      const cls = mine ? "mine" : occ ? "other" : adjacent ? "grow" : "free";
      const label = occ ? CELL[occ.type] : adjacent ? "+" : "·";
      const b = btn(label, false, () => { commitPlacement(() => clickCell(w.id, rr, cc), "Placement updated"); }, cls);
      b.title = mine ? "Row " + (rr + 1) + ", column " + (cc + 1) + " — shrink from this edge"
        : occ ? "Swap with " + widgetLabel(occ)
        : "Move to row " + (rr + 1) + ", column " + (cc + 1);
      b.setAttribute("aria-label", b.title);
      posCells.append(b);
    }
  }
  posWrap.append(posCells);

  const tools = h("div", "wactions");
  const pad = h("div", "pad");
  const arrow = (label, dr, dc, area) => {
    const b = h("button", "btn", label);
    b.type = "button";
    b.style.gridArea = area;
    b.title = "Move " + label;
    b.setAttribute("aria-label", "Move " + label);
    b.addEventListener("click", () => { commitPlacement(() => moveWidget(w.id, (w.pos ? w.pos[0] : 0) + dr, (w.pos ? w.pos[1] : 0) + dc), "Moved " + widgetLabel(w)); });
    return b;
  };
  pad.append(arrow("↑", -1, 0, "1 / 2"), arrow("←", 0, -1, "2 / 1"), arrow("↓", 1, 0, "2 / 2"), arrow("→", 0, 1, "2 / 3"));
  const stepper = (text, getVal, delta) => {
    const s = h("div", "step");
    s.append(h("span", "plabel", text));
    const minus = h("button", "btn", "−"), plus = h("button", "btn", "+");
    minus.type = plus.type = "button";
    minus.title = text + " −1"; plus.title = text + " +1";
    minus.addEventListener("click", () => { commitPlacement(() => delta(-1), "Size updated"); });
    plus.addEventListener("click", () => { commitPlacement(() => delta(1), "Size updated"); });
    s.append(minus, h("b", "", String(getVal())), plus);
    return s;
  };
  tools.append(h("span", "plabel", "Move"), pad,
    stepper("Rows", () => w.size[0], (d) => resizeWidget(w.id, d, 0)),
    stepper("Cols", () => w.size[1], (d) => resizeWidget(w.id, 0, d)));
  const quick = h("div", "wactions");
  quick.append(
    act("Fill row", () => { commitPlacement(() => resizeWidget(w.id, 0, L.cols - (w.pos ? w.pos[1] : 0) - w.size[1]), "Filled row"); }),
    act("Fill column", () => { commitPlacement(() => resizeWidget(w.id, L.rows - (w.pos ? w.pos[0] : 0) - w.size[0], 0), "Filled column"); }),
    act("Single cell", () => { commitPlacement(() => { if (w.size[0] === 1 && w.size[1] === 1) return false; w.size = [1, 1]; w.on = true; return true; }, "Reset size"); })
  );
  posWrap.append(tools, quick);

  const boxCells = [];
  for (const v of A) for (const hh of A) {
    const vv = v, hhh = hh;
    boxCells.push(btn("", a.h === hhh && a.v === vv, () => { a.h = hhh; a.v = vv; refreshWidgets(); }));
  }
  const textCells = ["left", "center", "right"].map((t) =>
    btn(t[0].toUpperCase() + t.slice(1), a.t === t, () => { a.t = t; refreshWidgets(); }));

  body.append(posWrap, group("Align box", "three", boxCells), group("Align text", "three", textCells),
    act("Remove this widget", () => removeWidget(w.id), "danger"));
  card.append(body);
  return card;
}
function renderWidgetsBlock() {
  if (!wblock) return;
  const add = h("div", "ctl"), bar = h("div", "seg four");
  add.append(h("span", "", "Add widget"), bar);
  for (const t of TYPES) {
    const b = h("button", "btn", "+ " + SHORT[t]);
    b.type = "button";
    b.addEventListener("click", () => addWidget(t));
    bar.append(b);
  }
  const bulk = h("div", "wactions");
  const allOn = h("button", "btn", "All on"), allOff = h("button", "btn", "All off");
  allOn.type = allOff.type = "button";
  allOn.addEventListener("click", () => { state.widgets.forEach((w) => { w.on = true; if (!Array.isArray(w.pos)) w.pos = [0, 0]; }); refreshWidgets(); });
  allOff.addEventListener("click", () => { state.widgets.forEach((w) => { w.on = false; }); refreshWidgets(); });
  bulk.append(h("span", "plabel", "Quick"), allOn, allOff);
  wblock.replaceChildren(add, bulk, ...(state.widgets.length ? state.widgets.map(widgetCard) : [h("p", "note", "No widgets yet. Add one above.")]));
}

let clockTimer = 0;
const dtfCache = new Map();
const dtf = (loc, o) => {
  const k = loc + "|" + JSON.stringify(o);
  let f = dtfCache.get(k);
  if (!f) { f = new Intl.DateTimeFormat(loc, o); dtfCache.set(k, f); }
  return f;
};
function inZone(now, tz) {
  const off = tz && tz !== "auto" ? parseOffset(tz) : null;
  if (off) return { date: new Date(now.getTime() + off.min * 60000), zone: "UTC" };
  if (tz && tz !== "auto" && tzOk(tz)) return { date: now, zone: tz };
  return { date: now, zone: undefined };
}
const zoned = (now, tz) => {
  const z = inZone(now, tz);
  if (!z.zone) return now;
  const p = {};
  const parts = dtf("en-US", { timeZone: z.zone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" }).formatToParts(z.date);
  for (const x of parts) p[x.type] = +x.value;
  const d = new Date(p.year, p.month - 1, p.day, 12);
  d.setFullYear(p.year);
  const hr = p.hour % 24;
  d.getHours = () => hr;
  return d;
};
function clockParts(now, tz) {
  const c = S().clock, z = inZone(now, tz);
  const o = { hour: c.hour12 ? "numeric" : "2-digit", minute: "2-digit", hour12: c.hour12 };
  if (c.seconds) o.second = "2-digit";
  if (z.zone) o.timeZone = z.zone;
  const parts = dtf(localeOf("clock"), o).formatToParts(z.date);
  return {
    text: parts.filter((p) => p.type !== "dayPeriod").map((p) => p.value).join("").trim(),
    period: (parts.find((p) => p.type === "dayPeriod") || {}).value || "",
  };
}
const p2 = (n) => String(n).padStart(2, "0");
const dloc = (d, o) => d.toLocaleDateString(localeOf("clock"), o);
function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}
const TOKENS = {
  a: (d) => dloc(d, { weekday: "short" }), A: (d) => dloc(d, { weekday: "long" }),
  w: (d) => d.getDay(), u: (d) => d.getDay() || 7,
  d: (d) => p2(d.getDate()), e: (d) => d.getDate(),
  o: (d) => { const n = d.getDate(); return [11, 12, 13].includes(n % 100) ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"); },
  j: (d) => String(Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5)).padStart(3, "0"),
  V: (d) => p2(isoWeek(d)),
  b: (d) => dloc(d, { month: "short" }), B: (d) => dloc(d, { month: "long" }),
  m: (d) => p2(d.getMonth() + 1), y: (d) => p2(d.getFullYear() % 100), Y: (d) => d.getFullYear(),
};
const strftime = (d, f) => f.replace(/%([a-zA-Z%])/g, (m, t) => (t === "%" ? "%" : TOKENS[t] ? String(TOKENS[t](d)) : m));
function dateText(now, tz) {
  const d = S().date, z = inZone(now, tz), loc = localeOf("clock");
  const f = (o) => dtf(loc, z.zone ? Object.assign({}, o, { timeZone: z.zone }) : o).format(z.date);
  const wd = f({ weekday: "long" }), day = f({ day: "numeric" }), m = f({ month: "long" });
  switch (d.format) {
    case "eu": return wd + " " + day + " " + m;
    case "us": return wd + ", " + m + " " + day;
    case "cn": return m + " " + day + " " + wd;
    case "custom": return strftime(zoned(now, tz), d.custom || "%A, %B %e");
    default: return f({ weekday: "long", month: "long", day: "numeric" });
  }
}
const SWEET = Math.random() > 0.8;
function greetingText(hr) {
  const g = S().greeting;
  const p = hr < 3 ? "evening" : hr < 5 ? "night" : hr < 12 ? "morning" : hr < 18 ? "afternoon" : "evening";
  const custom = g.custom && g.texts[p];
  if (custom) return custom.split("$name").join(g.name).replace(/[\s,]+$/, "");
  const t = tr(localeOf("greeting")).g;
  const base = { morning: t[0], afternoon: t[1], evening: t[2], night: SWEET ? t[4] : t[3] }[p];
  return g.name ? base + ", " + g.name : base;
}
function clockList(w) {
  const c = S().clock;
  if (w.opts.tz) return [{ region: w.opts.region || w.opts.tz, tz: w.opts.tz }];
  const list = c.world ? S().world.filter((x) => x.tz).map((x) => ({ region: x.region, tz: x.tz })) : [];
  if (!list.length) list.push({ region: "", tz: c.tz });
  return list;
}
function setClockText(el, text, seconds) {
  const chars = [...text];
  const cls = (ch) => (/\p{Nd}/u.test(ch) ? "d" : /\s/.test(ch) ? "sp" : "sep");
  const kids = el.children;
  const same = kids.length === chars.length && chars.every((ch, i) => kids[i].className === cls(ch));
  if (same) chars.forEach((ch, i) => { if (kids[i].textContent !== ch) kids[i].textContent = ch; });
  else el.replaceChildren(...chars.map((ch) => { const s = document.createElement("span"); s.className = cls(ch); s.textContent = ch; return s; }));
  el.style.setProperty("--nd", seconds ? 6 : 4);
  el.style.setProperty("--ns", seconds ? 2 : 1);
  el.setAttribute("aria-label", text);
}
function tick() {
  clearTimeout(clockTimer);
  const s = S(), c = s.clock, now = new Date();
  const times = widgetsOf("time").filter((w) => w.on !== false);
  for (const w of times) {
    const shell = shellOf(w.id);
    if (!shell) continue;
    const list = clockList(w), box = $(".clocks", shell);
    if (!box) continue;
    const sig = JSON.stringify(list);
    if (box.dataset.sig !== sig) {
      box.dataset.sig = sig;
      box.classList.toggle("multi", list.length > 1);
      box.replaceChildren(...list.map(() => {
        const k = h("div", "clk"), t = h("div", "clock");
        t.append(h("span", "ct"), h("span", "cp"));
        const r = h("div", "region"), d = h("div", "date");
        r.dir = "auto"; d.dir = "auto";
        k.append(r, t, d);
        return k;
      }));
      scheduleFit();
    }
    $$(".clk", box).forEach((k, i) => {
      const item = list[i];
      if (!item) return;
      const t = $(".clock", k), d = $(".date", k), r = $(".region", k);
      r.textContent = item.region; r.hidden = !item.region;
      t.hidden = !c.show; d.hidden = !s.date.show;
      if (c.show) {
        const p = clockParts(now, item.tz);
        setClockText($(".ct", t), p.text, c.seconds);
        $(".cp", t).textContent = c.hour12 && c.ampm ? p.period : "";
      }
      if (s.date.show) d.textContent = dateText(now, item.tz);
    });
  }
  const g = s.greeting;
  const overlays = state.widgets.filter((w) => w.on !== false && w.greet && w.type !== "greeting");
  if (g.show || overlays.length) {
    const drive = times.length ? clockList(times[0])[0].tz : c.tz;
    const driveHr = zoned(now, drive).getHours();
    if (g.show) {
      for (const w of widgetsOf("greeting")) {
        if (w.on === false) continue;
        const e = shellOf(w.id);
        if (!e) continue;
        const el = $(".greet", e), text = greetingText(driveHr);
        if (el && el.textContent !== text) { el.textContent = text; scheduleFit(); }
      }
    }
    for (const w of overlays) {
      const e = shellOf(w.id);
      if (!e) continue;
      const el = $(".wgreet", e);
      if (!el) continue;
      const hr = w.type === "time" ? zoned(now, clockList(w)[0].tz).getHours() : driveHr;
      const text = greetingText(hr);
      if (el.textContent !== text) { el.textContent = text; scheduleFit(); }
    }
  }
  const todayKey = now.toDateString();
  for (const w of widgetsOf("calendar")) {
    if (w.on === false) continue;
    const shell = shellOf(w.id);
    const box = shell && $(".cal", shell);
    if (box && box.dataset.day !== todayKey) { renderCalendar(w); scheduleFit(); }
  }
  const wait = c.show && c.seconds
    ? 1000 - now.getMilliseconds() + 20
    : 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50;
  clockTimer = setTimeout(tick, wait);
}

const calView = new Map();
function weekStartOf(w) {
  if (w.opts.weekStart === "mon") return 1;
  if (w.opts.weekStart === "sun") return 0;
  try {
    const loc = new Intl.Locale(localeOf("clock"));
    const wi = loc.getWeekInfo ? loc.getWeekInfo() : loc.weekInfo;
    if (wi && wi.firstDay) return wi.firstDay % 7;
  } catch (err) { /* fall through */ }
  return 1;
}
function renderCalendar(w) {
  const shell = shellOf(w.id);
  if (!shell) return;
  const box = $(".cal", shell);
  if (!box) return;
  const loc = localeOf("clock"), now = new Date();
  const view = calView.get(w.id) || { y: now.getFullYear(), m: now.getMonth() };
  const off = view.y !== now.getFullYear() || view.m !== now.getMonth();
  const first = new Date(view.y, view.m, 1);
  const ws = weekStartOf(w);
  const lead = (first.getDay() - ws + 7) % 7;
  const start = new Date(view.y, view.m, 1 - lead);
  const weeks = Math.ceil((lead + new Date(view.y, view.m + 1, 0).getDate()) / 7);
  box.dataset.day = now.toDateString();

  const head = h("div", "cal-head");
  const nav = (dir, label) => {
    const b = h("button", "cal-nav", dir < 0 ? "‹" : "›");
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.addEventListener("click", () => {
      const m = view.m + dir;
      calView.set(w.id, { y: view.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 });
      renderCalendar(w);
      scheduleFit();
    });
    return b;
  };
  const title = h("button", "cal-title" + (off ? " off" : ""), dtf(loc, { month: "long", year: "numeric" }).format(first));
  title.type = "button"; title.dir = "auto";
  title.title = off ? "Back to today" : "Current month";
  title.addEventListener("click", () => { if (off) { calView.delete(w.id); renderCalendar(w); scheduleFit(); } });
  head.append(nav(-1, "Previous month"), title, nav(1, "Next month"));

  const grid = h("div", "cal-grid" + (w.opts.weekNums ? " wn" : ""));
  if (w.opts.weekNums) grid.append(h("span", "cal-dow", "#"));
  const dowFmt = dtf(loc, { weekday: "short" });
  for (let i = 0; i < 7; i++) {
    const ref = new Date(2024, 0, 7 + ((ws + i) % 7));
    grid.append(h("span", "cal-dow", dowFmt.format(ref)));
  }
  const todayKey = now.toDateString();
  const thuOffset = (4 - ws + 7) % 7;
  for (let i = 0; i < weeks * 7; i++) {
    if (w.opts.weekNums && i % 7 === 0) {
      const th = new Date(start); th.setDate(start.getDate() + i + thuOffset);
      grid.append(h("span", "cal-wn", String(isoWeek(th))));
    }
    const d = new Date(start); d.setDate(start.getDate() + i);
    const cls = "cal-d" + (d.getMonth() !== view.m ? " out" : "")
      + ((d.getDay() === 0 || d.getDay() === 6) ? " wknd" : "")
      + (d.toDateString() === todayKey ? " today" : "");
    grid.append(h("span", cls, String(d.getDate())));
  }
  box.replaceChildren(head, grid);
  scheduleFit();
}
const renderAllCalendars = () => { for (const w of widgetsOf("calendar")) if (w.on !== false) renderCalendar(w); };

const wSeq = new Map();
const temp = (v) => Math.round(v) + "°" + (S().weather.symbol ? (S().weather.unit === "imperial" ? "F" : "C") : "");
function effectiveWeather(w) {
  const g = S().weather;
  const city = w.opts.city.trim();
  return Object.assign({}, g, { mode: city ? "city" : g.mode, city: city || g.city });
}
async function geocode(name, lang) {
  const u = new URL("https://geocoding-api.open-meteo.com/v1/search");
  u.searchParams.set("name", name);
  u.searchParams.set("count", "1");
  u.searchParams.set("language", lang);
  const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("geocoding " + r.status);
  const j = await r.json();
  const hit = j.results && j.results[0];
  if (!hit) throw new Error("city not found");
  return { lat: hit.latitude, lon: hit.longitude, place: hit.name };
}
async function fetchWeather(cfg, key, lang) {
  let loc;
  if (cfg.mode === "city") loc = await geocode(cfg.city.trim(), lang);
  else {
    const p = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { timeout: 10000, maximumAge: 3600e3 }));
    loc = { lat: p.coords.latitude, lon: p.coords.longitude, place: "" };
  }
  const u = new URL("https://api.open-meteo.com/v1/forecast");
  u.searchParams.set("latitude", loc.lat);
  u.searchParams.set("longitude", loc.lon);
  u.searchParams.set("current", "temperature_2m,apparent_temperature,weather_code,is_day");
  u.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min");
  u.searchParams.set("forecast_days", "4");
  u.searchParams.set("timezone", "auto");
  u.searchParams.set("temperature_unit", cfg.unit === "imperial" ? "fahrenheit" : "celsius");
  const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("forecast " + r.status);
  const j = await r.json();
  return {
    t: Date.now(), key, place: loc.place,
    now: { temp: j.current.temperature_2m, feels: j.current.apparent_temperature, code: j.current.weather_code, day: j.current.is_day === 1 },
    daily: j.daily.time.map((d, i) => ({ date: d, max: j.daily.temperature_2m_max[i], min: j.daily.temperature_2m_min[i], code: j.daily.weather_code[i] })),
  };
}
function weatherMessage(w, text, action) {
  const shell = shellOf(w.id);
  const main = shell && $(".w-main", shell);
  if (!main) return;
  const p = h("p", "w-msg", text + (action ? " " : ""));
  if (action) { const b = h("button", "", action); b.type = "button"; b.addEventListener("click", () => openSection("Weather")); p.append(b); }
  main.replaceChildren(p);
  scheduleFit();
}
function renderWeather(w, d) {
  const shell = shellOf(w.id);
  const main = shell && $(".w-main", shell);
  if (!main) return;
  const cfg = effectiveWeather(w), loc = localeOf("weather"), t = tr(loc);
  const pair = wmo(d.now.code, d.now.day);
  const now = h("div", "w-now");
  now.append(svgIcon(pair[1]), h("span", "w-temp", temp(d.now.temp)));
  const bits = [t.w[pair[0]] || t.w.cloudy];
  if (cfg.feels) bits.push(t.feels + " " + temp(d.now.feels), t.hi + " " + temp(d.daily[0].max) + " · " + t.lo + " " + temp(d.daily[0].min));
  if (d.place) bits.push(d.place);
  const desc = h("div", "w-desc", bits.join(" · "));
  desc.dir = "auto";
  const kids = [now, desc];
  if (cfg.forecast) {
    const fc = h("div", "w-forecast");
    const dayFmt = dtf(loc, { weekday: "short" });
    for (const day of d.daily.slice(1, 4)) {
      const cell = h("div", "w-day");
      cell.append(h("span", "", dayFmt.format(new Date(day.date + "T12:00"))), svgIcon(wmo(day.code)[1]), h("span", "", temp(day.max) + " / " + temp(day.min)));
      fc.append(cell);
    }
    kids.push(fc);
  }
  main.replaceChildren(...kids);
  scheduleFit();
}
function pruneCache() {
  const entries = Object.keys(wCache).map((k) => [k, wCache[k]]).filter((e) => e[1] && e[1].now && Date.now() - e[1].t < 6 * 3600e3);
  entries.sort((a, b) => b[1].t - a[1].t);
  wCache = {};
  for (const e of entries.slice(0, 12)) wCache[e[0]] = e[1];
}
async function loadWeather(w, force) {
  if (w.on === false || !S().weather.show || !shellOf(w.id)) return;
  const cfg = effectiveWeather(w);
  const seq = (wSeq.get(w.id) || 0) + 1;
  wSeq.set(w.id, seq);
  if (cfg.mode === "city" && !cfg.city.trim()) return weatherMessage(w, "No city yet.", "Set one in Settings");
  const lang = sub(localeOf("weather"));
  const key = [cfg.mode, cfg.mode === "city" ? cfg.city.trim().toLowerCase() : "geo", cfg.unit, lang].join("|");
  const cached = wCache[key];
  if (cached) renderWeather(w, cached);
  if (cached && !force && Date.now() - cached.t < 30 * 60e3) return;
  try {
    const data = await fetchWeather(cfg, key, lang);
    if (seq !== wSeq.get(w.id)) return;
    wCache[key] = data;
    pruneCache();
    await browser.storage.local.set({ [WKEY]: wCache });
    renderWeather(w, data);
  } catch (err) {
    console.warn("[newtab-lite] weather:", err);
    if (seq === wSeq.get(w.id) && !cached) weatherMessage(w, cfg.mode === "geo" ? "Location is blocked or unavailable." : "Weather unavailable.", "Check Settings");
  }
}
const loadAllWeather = (force) => { for (const w of widgetsOf("weather")) loadWeather(w, force); };

const popup = $("#popup");
let popupFor = null, popupWidget = null, lastLinksId = null;
function linkNode(a, url) {
  a.href = url;
  if (S().links.newTab) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
}
function tile(item, w) {
  const li = h("li", "outer");
  li.dataset.id = item.id;
  li.dataset.kind = item.type;
  li.draggable = editing;
  const isLink = item.type === "link";
  const face = isLink ? h("a", "tile link") : h("button", "tile group");
  face.draggable = false;
  const label = item.title || (isLink ? hostOf(item.url) : "Menu");
  face.setAttribute("aria-label", label);
  if (isLink) { linkNode(face, item.url); face.append(favicon(item.url, label)); }
  else {
    face.type = "button";
    face.setAttribute("aria-haspopup", "menu");
    const mini = h("span", "mini");
    for (const e of item.entries.filter((x) => x.kind === "link").slice(0, 4)) mini.append(favicon(e.url, e.title));
    face.append(mini);
  }
  face.addEventListener("click", (e) => {
    lastLinksId = w.id;
    if (editing) { e.preventDefault(); openEditor(item, null, w); return; }
    if (!isLink) { e.preventDefault(); e.stopPropagation(); togglePopup(item, li, w); }
  });
  const rm = h("button", "rm", "×");
  rm.type = "button"; rm.title = "Remove"; rm.setAttribute("aria-label", "Remove " + label);
  rm.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); removeItem(item, w); });
  const lab = h("span", "label", label);
  lab.dir = "auto";
  li.append(face, lab, rm);
  return li;
}
function addTile(kind, w) {
  const li = h("li", "outer");
  const b = h("button", "tile addtile", "+");
  b.type = "button";
  b.setAttribute("aria-label", kind === "link" ? "Add link here" : "Add group here");
  b.addEventListener("click", () => { lastLinksId = w.id; openEditor(null, kind, w); });
  li.append(b, h("span", "label", kind === "link" ? "Add link" : "Add group"));
  return li;
}
function renderGrid(w) {
  const shell = shellOf(w.id);
  if (!shell) return;
  if (popupWidget === w.id) closePopup();
  const ul = $(".grid", shell);
  if (!ul) return;
  ul.replaceChildren(...w.items.map((it) => tile(it, w)));
  if (editing) ul.append(addTile("link", w), addTile("group", w));
  scheduleFit();
}
const renderAllGrids = () => { for (const w of widgetsOf("links")) renderGrid(w); };
function setEditing(on) {
  editing = on;
  document.body.classList.toggle("editing", editing);
  const b = $("#btnEdit");
  if (b) { b.setAttribute("aria-pressed", String(editing)); b.hidden = !editing; }
  applyVisibility();
  applyLayout();
  renderAllGrids();
}
function entryNode(e) {
  if (e.kind === "sep") return h("hr", "psep");
  if (e.kind === "heading") { const d = h("div", "phead", e.title); d.dir = "auto"; return d; }
  const a = h("a", "plink");
  linkNode(a, e.url);
  a.setAttribute("role", "menuitem");
  const span = h("span", "", e.title || hostOf(e.url));
  span.dir = "auto";
  a.append(favicon(e.url, e.title), span);
  return a;
}
function closePopup() {
  if (!popup) return;
  const back = popupFor && popup.contains(document.activeElement)
    ? $('li.outer[data-id="' + CSS.escape(popupFor) + '"] .tile') : null;
  popup.hidden = true; popup.replaceChildren(); popupFor = null; popupWidget = null;
  if (back) back.focus();
}
if (popup) {
  popup.addEventListener("keydown", (e) => {
    const items = [...popup.querySelectorAll("a.plink")];
    if (!items.length) return;
    const i = items.indexOf(document.activeElement);
    const n = e.key === "ArrowDown" ? (i + 1) % items.length
      : e.key === "ArrowUp" ? (i - 1 + items.length) % items.length
      : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : -1;
    if (n < 0) return;
    e.preventDefault();
    items[n].focus();
  });
}
function togglePopup(item, li, w) {
  if (!popup) return;
  if (popupFor === item.id) return closePopup();
  popup.replaceChildren(...item.entries.map(entryNode));
  popup.hidden = false;
  popupFor = item.id; popupWidget = w.id;
  const r = li.getBoundingClientRect(), pw = popup.offsetWidth, ph = popup.offsetHeight;
  const below = innerHeight - r.bottom - 12 >= ph;
  popup.style.left = Math.max(8, Math.min(r.left + r.width / 2 - pw / 2, innerWidth - pw - 8)) + "px";
  popup.style.top = (below ? r.bottom + 6 : Math.max(8, r.top - ph - 6)) + "px";
  const first = popup.querySelector("a");
  if (first) first.focus();
}
document.addEventListener("click", (e) => { if (popup && !popup.hidden && !popup.contains(e.target)) closePopup(); });
addEventListener("resize", closePopup);
addEventListener("scroll", closePopup, { passive: true });

let drag = null;
function attachGridEvents(ul, widgetId) {
  ul.addEventListener("dragstart", (e) => {
    const li = e.target.closest ? e.target.closest("li") : null;
    if (!li || !editing || !li.dataset.id) return;
    drag = { id: li.dataset.id, from: widgetId };
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", li.dataset.id);
    li.classList.add("dragging");
  });
  ul.addEventListener("dragover", (e) => { if (drag) e.preventDefault(); });
  ul.addEventListener("drop", async (e) => {
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();
    const from = widgetById(drag.from), to = widgetById(widgetId);
    if (!from || !to) return;
    const fi = from.items.findIndex((i) => i.id === drag.id);
    if (fi < 0) return;
    const li = e.target.closest ? e.target.closest("li") : null;
    let ti = li && li.dataset.id ? to.items.findIndex((i) => i.id === li.dataset.id) : to.items.length;
    if (ti < 0) ti = to.items.length;
    if (from === to && fi === ti) return;
    const item = from.items.splice(fi, 1)[0];
    if (from === to && fi < ti) ti--;
    to.items.splice(ti, 0, item);
    drag = null;
    markDirty();
    await save();
    renderGrid(from);
    if (to !== from) renderGrid(to);
    applyVisibility();
    applyLayout();
  });
  ul.addEventListener("dragend", () => { drag = null; $$(".dragging", ul).forEach((x) => x.classList.remove("dragging")); });
  ul.addEventListener("contextmenu", (e) => {
    const li = e.target.closest("li.outer"), w = widgetById(widgetId);
    const item = li && w && w.items.find((i) => i.id === li.dataset.id);
    if (!item) return;
    e.preventDefault();
    showCtx(e.clientX, e.clientY, [
      ["Edit…", () => openEditor(item, null, w)],
      [item.type === "link" ? "Delete link" : "Delete group", () => removeItem(item, w), true],
    ]);
  });
}

const editor = $("#editor");
let editTarget = null, editType = "link", editWidget = null;
function activeLinksWidget() { return widgetById(lastLinksId) || widgetsOf("links")[0] || null; }
function ensureLinksWidget() {
  let w = activeLinksWidget();
  if (!w) {
    const L = S().layout;
    let p = freeCell();
    if (!p && L.rows < MAX_ROWS) { L.rows++; p = freeCell(); }
    if (!p) return null;
    w = { id: uid(), type: "links", on: true, pos: p, size: [1, 1], greet: false, align: { h: "center", v: "center", t: "center" }, opts: {}, items: [] };
    state.widgets.push(w);
    renderWidgets();
    saveSoon();
  }
  w.on = true;
  if (!S().links.show) { S().links.show = true; applyVisibility(); applyLayout(); saveSoon(); }
  return w;
}
function openEditor(item, type, w) {
  if (!editor) return;
  editTarget = item || null;
  editWidget = w || activeLinksWidget();
  editType = item ? item.type : (type || "link");
  $("#edTitle").textContent = (item ? "Edit " : "Add ") + (editType === "link" ? "link" : "menu group");
  $("#edName").value = (item && item.title) || "";
  $("#edUrl").value = (item && item.url) || "";
  $("#edEntries").value = item && item.entries ? stringifyEntries(item.entries) : "";
  $("#edUrlRow").hidden = editType !== "link";
  $("#edEntriesRow").hidden = $("#edHint").hidden = editType !== "group";
  $("#edDelete").hidden = !item;
  $("#edError").hidden = true;
  editor.showModal();
  $("#edName").focus();
}
if (editor) {
  $("#editForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = $("#edName").value.trim();
    const fail = (msg) => { $("#edError").textContent = msg; $("#edError").hidden = false; };
    const w = editWidget || ensureLinksWidget();
    if (!w) return fail("No room on the grid — add a row in the Layout menu first.");
    let rec;
    if (editType === "link") {
      const url = normUrl($("#edUrl").value);
      if (!url) return fail("Enter a valid web address.");
      rec = { type: "link", title, url };
    } else {
      const entries = parseEntries($("#edEntries").value);
      if (!entries.some((x) => x.kind === "link")) return fail("Add at least one link.");
      if (!title) return fail("Give the group a name.");
      rec = { type: "group", title, entries };
    }
    if (editTarget) Object.assign(editTarget, rec); else w.items.push(Object.assign({ id: uid() }, rec));
    markDirty();
    await save();
    editor.close();
    renderGrid(w);
    applyVisibility();
    applyLayout();
  });
  $("#edCancel").addEventListener("click", () => editor.close());
  $("#edDelete").addEventListener("click", async () => {
    if (!editTarget) return;
    const t = editTarget, w = editWidget;
    editor.close();
    await removeItem(t, w);
  });
}
let toastTimer = 0;
const hideToast = () => { const t = $("#toast"); if (t) t.hidden = true; };
function toast(msg, undo) {
  const t = $("#toast");
  if (!t) { console.log("[newtab-lite]", msg); return; }
  t.replaceChildren(h("span", "", msg));
  if (undo) {
    const b = h("button", "btn", "Undo");
    b.type = "button";
    b.addEventListener("click", () => { hideToast(); undo(); });
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, undo ? 12000 : 6000);
}
async function removeItem(item, w) {
  if (!w) return;
  const idx = w.items.indexOf(item);
  if (idx < 0) return;
  w.items.splice(idx, 1);
  markDirty();
  await save();
  renderGrid(w);
  applyVisibility();
  applyLayout();
  toast("Removed “" + (item.title || (item.url ? hostOf(item.url) : "menu")) + "”", () => {
    w.items.splice(Math.min(idx, w.items.length), 0, item);
    save(); renderGrid(w); applyVisibility(); applyLayout();
  });
}
async function removeEntry(item, idx, w) {
  const gone = item.entries.splice(idx, 1)[0];
  markDirty();
  await save();
  renderGrid(w);
  toast("Removed “" + (gone.title || hostOf(gone.url)) + "” from " + item.title, () => {
    item.entries.splice(Math.min(idx, item.entries.length), 0, gone);
    save(); renderGrid(w);
  });
}
const ctx = $("#ctx");
const hideCtx = () => { if (ctx) { ctx.hidden = true; ctx.replaceChildren(); } };
function showCtx(x, y, entries) {
  if (!ctx) return;
  ctx.replaceChildren(...entries.map((entry) => {
    const b = h("button", "cmi" + (entry[2] ? " danger" : ""), entry[0]);
    b.type = "button";
    b.setAttribute("role", "menuitem");
    b.addEventListener("click", () => { hideCtx(); entry[1](); });
    return b;
  }));
  ctx.hidden = false;
  ctx.style.left = Math.max(8, Math.min(x, innerWidth - ctx.offsetWidth - 8)) + "px";
  ctx.style.top = Math.max(8, Math.min(y, innerHeight - ctx.offsetHeight - 8)) + "px";
  ctx.firstChild.focus();
}
document.addEventListener("pointerdown", (e) => { if (ctx && !ctx.hidden && !ctx.contains(e.target)) hideCtx(); });
addEventListener("blur", hideCtx);
if (popup) {
  popup.addEventListener("contextmenu", (e) => {
    const a = e.target.closest("a.plink"), w = widgetById(popupWidget);
    const item = w && w.items.find((i) => i.id === popupFor);
    if (!a || !item) return;
    e.preventDefault();
    const idx = [...popup.children].indexOf(a);
    const links = item.entries.filter((x) => x.kind === "link").length;
    showCtx(e.clientX, e.clientY, [
      ["Edit group…", () => openEditor(item, null, w)],
      links > 1 ? ["Remove from group", () => removeEntry(item, idx, w), true] : ["Delete group", () => removeItem(item, w), true],
    ]);
  });
}
const btnEdit = $("#btnEdit");
if (btnEdit) btnEdit.addEventListener("click", () => setEditing(!editing));

const customSheet = new CSSStyleSheet();
document.adoptedStyleSheets = [customSheet];
const darkMQ = () => matchMedia("(prefers-color-scheme: dark)");
const darkQuery = darkMQ();
function applyLook() {
  const l = S().look, root = document.documentElement;
  root.dataset.theme = l.theme === "auto" ? (darkMQ().matches ? "dark" : "light") : l.theme;
  root.dataset.font = l.font;
  const early = JSON.stringify({ theme: l.theme, bg: l.bg, color: l.color });
  if (early !== earlyJson) { earlyJson = early; try { localStorage.setItem(EARLY, early); } catch (err) { /* blocked */ } }
  root.style.setProperty("--scale", String(l.scale / 100));
  root.style.setProperty("--greet-k", String(l.greetingSize / 100));
  root.style.setProperty("--weather-k", String(l.weatherSize / 100));
  root.style.setProperty("--cal-k", String(l.calendarSize / 100));
  root.style.setProperty("--links-k", String(l.linksSize / 100));
  if (l.accent) {
    const n = parseInt(l.accent.slice(1), 16);
    const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    root.style.setProperty("--accent", l.accent);
    root.style.setProperty("--accent-fg", lum > 0.6 ? "#1a1a1a" : "#ffffff");
  } else { root.style.removeProperty("--accent"); root.style.removeProperty("--accent-fg"); }
  const bg = $("#bg"), dim = $("#dim");
  document.body.style.backgroundColor = l.bg === "color" ? l.color : "";
  const src = l.bg === "image" ? bgUrl : l.bg === "link" ? l.bgLink : "";
  const img = !!src;
  if (bg) {
    bg.style.backgroundImage = img ? 'url("' + src + '")' : "none";
    bg.style.filter = img && l.blur ? "blur(" + l.blur + "px)" : "none";
    bg.style.transform = img && l.blur ? "scale(1.06)" : "none";
  }
  if (dim) dim.style.background = img ? "rgb(0 0 0 / " + (l.dim / 100) + ")" : "none";
  try { customSheet.replaceSync(l.css); } catch (err) { customSheet.replaceSync(""); }
  scheduleFit();
}
const syncTheme = () => {
  if (S().look.theme !== "auto") return;
  const want = darkMQ().matches ? "dark" : "light";
  if (reconcile()) { applyAll(); buildSettings(); saveSoon(); }
  else if (document.documentElement.dataset.theme !== want) applyLook();
};
darkQuery.addEventListener("change", syncTheme);
addEventListener("pageshow", () => { syncTheme(); setTimeout(syncTheme, 300); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) syncTheme(); });

const panel = $("#settings"), rows = [];
const openSettings = () => { if (!panel) return; panel.inert = false; panel.classList.add("open"); syncLayoutEdit(); };
const closeSettings = () => { if (!panel) return; panel.classList.remove("open"); panel.inert = true; syncLayoutEdit(); };
function openSection(title) {
  openSettings();
  const d = $$("#setBody details.sec").find((x) => x.firstChild.textContent === title);
  if (!d) return;
  d.open = true;
  const rail = $(".rail");
  d.style.scrollMarginTop = (rail ? rail.offsetHeight + 8 : 0) + "px";
  requestAnimationFrame(() => d.scrollIntoView({ block: "start", behavior: "smooth" }));
}
function filterSettings(q) {
  q = q.trim().toLowerCase();
  $$("#setBody details.sec").forEach((d) => {
    const titleHit = !q || d.firstChild.textContent.toLowerCase().includes(q);
    let hits = 0;
    for (const k of d.children) {
      if (k.tagName === "SUMMARY") continue;
      const hit = !k.hidden && (titleHit || k.textContent.toLowerCase().includes(q));
      k.toggleAttribute("data-miss", !hit);
      if (hit) hits++;
    }
    d.toggleAttribute("data-miss", !!q && !hits);
    if (q) d.open = hits > 0;
  });
}
const setSearch = $("#setSearch");
if (setSearch) {
  setSearch.addEventListener("input", () => filterSettings(setSearch.value));
  setSearch.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && setSearch.value) { e.stopPropagation(); setSearch.value = ""; filterSettings(""); }
  });
}
const btnSettings = $("#btnSettings");
if (btnSettings) btnSettings.addEventListener("click", openSettings);
const btnClose = $("#btnSettingsClose");
if (btnClose) btnClose.addEventListener("click", closeSettings);

function changed(path) {
  const head = path.split(".")[0];
  if (path === "look.splitTheme") {
    const T = state.themes;
    if (S().look.splitTheme) {
      const o = orientNow();
      T.light = { landscape: null, portrait: null };
      T.dark = { landscape: null, portrait: null };
      T.light[o] = snapshotProfile();
      T.dark[o] = snapshotProfile();
      T.active = resolvedTheme(); T.ori = o;
    } else { T.light = null; T.dark = null; T.active = ""; T.ori = ""; }
  } else if (path === "look.theme" && reconcile()) {
    setTimeout(() => { applyAll(); buildSettings(); }, 0);
    saveSoon();
    return;
  }
  if (head === "layout") {
    if (path === "layout.cols") for (const w of state.widgets) if (Array.isArray(w.pos)) w.pos[1] = Math.min(w.pos[1], S().layout.cols - 1);
    packWidgets(state.widgets, S().layout, true);
    renderOverlays();
    renderWidgetsBlock();
  }
  applyVisibility();
  if (head === "clock" || head === "date" || head === "greeting") tick();
  if (path.indexOf("clock.locale") === 0) renderAllCalendars();
  if (head === "weather") loadAllWeather(/\.(mode|city|unit|locale|localeCustom)$/.test(path));
  if (path === "links.icons" || path === "links.newTab") renderAllGrids();
  if (head === "look") applyLook();
  applyLayout();
  updateVisibility();
  syncRail();
}
function commit(it, v) {
  if (it.fix) v = it.fix(String(v));
  set(S(), it.k, v);
  markDirty();
  saveSoon();
  changed(it.k);
  return v;
}
function commitAll() {
  state = sanitize(state);
  save();
  applyAll();
  buildSettings();
}
function control(it) {
  const row = h("div", "ctl"), cur = it.k ? get(S(), it.k) : null;
  const label = (text) => { const l = h("label"); l.append(h("span", "", text)); return l; };
  if (it.t === "toggle") {
    const l = h("label", "check"), i = h("input");
    i.type = "checkbox"; i.checked = !!cur;
    i.addEventListener("change", () => commit(it, i.checked));
    l.append(i, document.createTextNode(it.l));
    row.append(l);
  } else if (it.t === "select") {
    const l = label(it.l), s = h("select");
    for (const pair of it.o) { const o = h("option", "", pair[1]); o.value = pair[0]; s.append(o); }
    s.value = cur;
    s.addEventListener("change", () => commit(it, s.value));
    l.append(s); row.append(l);
  } else if (it.t === "text") {
    const l = label(it.l), i = h("input");
    i.type = "text"; i.value = cur; i.autocomplete = "off"; i.spellcheck = false;
    if (it.ph) i.placeholder = it.ph;
    i.addEventListener("change", () => { i.value = commit(it, i.value.trim()); });
    l.append(i); row.append(l);
  } else if (it.t === "textarea") {
    const l = label(it.l), i = h("textarea");
    i.rows = 4; i.value = cur; i.spellcheck = false;
    if (it.ph) i.placeholder = it.ph;
    i.addEventListener("change", () => commit(it, i.value));
    l.append(i); row.append(l);
  } else if (it.t === "range") {
    const l = label(it.l), i = h("input"), out = h("output", "", cur + it.unit);
    l.classList.add("range"); i.type = "range"; i.min = it.min; i.max = it.max; i.value = cur;
    if (it.step) i.step = String(it.step);
    i.addEventListener("input", () => { out.textContent = i.value + it.unit; commit(it, Number(i.value)); });
    l.title = "Double-click to reset";
    l.addEventListener("dblclick", () => {
      const d = get(DEFAULT_SETTINGS(), it.k);
      i.value = d; out.textContent = d + it.unit;
      commit(it, d);
    });
    l.firstChild.after(out); l.append(i); row.append(l);
    row._sync = () => { const v = get(S(), it.k); i.value = v; out.textContent = v + it.unit; };
  } else if (it.t === "color") {
    row.append(h("span", "", it.l));
    const line = h("div", "line"), i = h("input");
    i.type = "color"; i.value = cur || "#888888";
    i.addEventListener("input", () => commit(it, i.value));
    line.append(i);
    if (it.reset) {
      const b = h("button", "btn", "Use system accent");
      b.type = "button";
      b.addEventListener("click", () => { commit(it, ""); i.value = "#888888"; });
      line.append(b);
    }
    row.append(line);
  } else if (it.t === "image") {
    row.append(h("span", "", it.l));
    const line = h("div", "line"), pickBtn = h("button", "btn", "Choose image…"), clear = h("button", "btn", "Remove");
    pickBtn.type = clear.type = "button";
    pickBtn.addEventListener("click", () => $("#fileImage").click());
    clear.addEventListener("click", async () => { await setBg(""); await browser.storage.local.remove(IMG); applyLook(); });
    line.append(pickBtn, clear);
    row.append(line);
  } else if (it.t === "seg") {
    row.append(h("span", "", it.l));
    const g = h("div", "seg");
    for (const pair of it.o) {
      const v = pair[0];
      const b = h("button", "btn" + (v === cur ? " on" : ""), pair[1]);
      b.type = "button";
      b.dataset.v = String(v);
      b.addEventListener("click", () => { commit(it, v); for (const x of g.children) x.classList.toggle("on", x === b); });
      g.append(b);
    }
    row.append(g);
    row._sync = () => { const v = get(S(), it.k); for (const x of g.children) x.classList.toggle("on", x.dataset.v === String(v)); };
  } else if (it.t === "pair") {
    row.classList.add("pair");
    row.append(control(it.a), control(it.b));
  } else if (it.t === "note") {
    row.append(h("p", "note", it.l));
  } else if (it.t === "button") {
    const b = h("button", "btn", it.l);
    b.type = "button";
    b.addEventListener("click", it.run);
    row.append(b);
  }
  return row;
}
function syncRail() {
  for (const pair of rows) if (pair[1]._sync) pair[1]._sync();
  const sp = $(".railhead span");
  if (sp) { const L = S().layout; sp.textContent = L.cols + "\u00d7" + L.rows + " grid"; }
}
function buildRail() {
  const rail = h("div", "rail");
  const head = h("div", "railhead");
  const L = S().layout;
  head.append(h("b", "", "Quick actions"), h("span", "", L.cols + "\u00d7" + L.rows + " grid"));
  rail.append(head);
  const acts = h("div", "railacts");
  const mk = (label, fn, cls, title) => {
    const b = h("button", "btn " + (cls || ""), label);
    b.type = "button";
    if (title) b.title = title;
    b.addEventListener("click", fn);
    return b;
  };
  acts.append(
    mk("Reset", () => resetLayout(), "", "Stack every widget in one column"),
    mk("Randomise", () => randomizeLayout(), "", "Shuffle grid, spans and alignment"),
    mk("Save preset", () => openSection("Presets"), "primary", "Jump to presets"),
    mk("Export", () => exportData(), "", "Download a JSON backup"),
    mk("Self-test", () => { const r = selfTest(); toast(r.fail ? r.fail + " check(s) failed \u2014 see console" : "All " + r.pass + " checks passed"); }, "", "Run the built-in checks")
  );
  rail.append(acts);
  return rail;
}
function buildSettings() {
  const body = $("#setBody");
  if (!body) return;
  const prev = [...body.querySelectorAll("details.sec")];
  const open = new Set(prev.filter((d) => d.open).map((d) => d.firstChild.textContent));
  const first = prev.length === 0;
  const scroll = body.scrollTop;
  body.replaceChildren();
  rows.length = 0;
  wblock = null; pblock = null;
  body.append(buildRail());
  for (const sec of SCHEMA) {
    const d = h("details", "sec");
    d.open = open.has(sec.title);
    d.append(h("summary", "", sec.title));
    d.addEventListener("toggle", syncLayoutEdit);
    body.append(d);
    for (const it of sec.items) { const r = control(it); rows.push([it, r]); d.append(r); }
    if (sec.custom) {
      const box = h("div", "wblock");
      d.append(box);
      if (sec.title === "Layout") { wblock = box; renderWidgetsBlock(); }
      else renderPresets(box);
    }
  }
  updateVisibility();
  body.scrollTop = scroll;
  if (setSearch) filterSettings(setSearch.value);
  syncLayoutEdit();
}
function updateVisibility() { for (const pair of rows) pair[1].hidden = !!pair[0].if && !pair[0].if(S()); }
const fileImage = $("#fileImage");
if (fileImage) {
  fileImage.addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    const err = $("#setError");
    if (f.size > 8 * 1024 * 1024) { if (err) { err.textContent = "That image is over 8 MB."; err.hidden = false; } return; }
    if (err) err.hidden = true;
    const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(f); });
    await setBg(data);
    await browser.storage.local.set({ [IMG]: data });
    applyLook();
  });
}
function exportData() {
  const a = h("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
  a.download = "newtab-lite.json";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function widgetIdMap(from, to) {
  const map = {}, used = new Set();
  for (const a of from) {
    const hit = to.find((b) => b.id === a.id);
    if (hit) { map[a.id] = hit.id; used.add(hit.id); }
  }
  const pools = {};
  for (const b of to) if (!used.has(b.id)) (pools[b.type] = pools[b.type] || []).push(b);
  for (const a of from) {
    if (map[a.id]) continue;
    const pool = pools[a.type];
    if (pool && pool.length) { const b = pool.shift(); map[a.id] = b.id; used.add(b.id); }
  }
  return map;
}
function planImport(file, mode) {
  const local = state.presets.map((p) => ({ ...p, place: { ...p.place } }));
  const kept = remapPresets(local, widgetIdMap(state.widgets, file.widgets));
  const report = { kept: 0, refreshed: 0, added: 0, skipped: 0, discarded: [], orient: null, presets: null };
  if (mode === "replace") {
    report.presets = file.presets.map((p) => ({ ...p, place: { ...p.place } }));
    report.orient = { ...file.orient };
    report.added = file.presets.length;
    report.discarded = local.filter((p) => !file.presets.some((f) => f.id === p.id || normName(f.name) === normName(p.name))).map((p) => p.name);
    return report;
  }
  report.presets = kept;
  report.orient = { ...state.orient };
  report.kept = kept.length;
  if (mode === "keep") { report.skipped = file.presets.length; return report; }
  const out = kept.map((p) => ({ ...p, place: { ...p.place } }));
  const idRemap = {};
  for (const p of file.presets) {
    let i = out.findIndex((x) => x.id === p.id);
    if (i < 0) i = out.findIndex((x) => normName(x.name) === normName(p.name));
    if (i >= 0) { idRemap[p.id] = out[i].id; out[i] = { ...p, id: out[i].id, place: { ...p.place } }; report.refreshed++; report.kept--; }
    else if (out.length < MAX_PRESETS) { out.push({ ...p, place: { ...p.place } }); idRemap[p.id] = p.id; report.added++; }
    else report.skipped++;
  }
  report.kept = Math.max(0, report.kept);
  for (const k of ORIENTS) {
    if (report.orient[k]) continue;
    const mid = idRemap[file.orient[k]];
    if (mid && out.some((p) => p.id === mid)) report.orient[k] = mid;
  }
  report.presets = out;
  return report;
}
let importDlg = null, importFile = null, importMode = "merge";
function buildImportDialog() {
  if (importDlg) return importDlg;
  const d = h("dialog", "wide");
  d.id = "importDialog";
  d.append(h("h2", "", "Import settings"));
  const body = h("div", "dbody");
  d.append(body);
  const row = h("div", "row");
  const backup = h("button", "btn", "Export a backup first");
  backup.type = "button";
  backup.addEventListener("click", exportData);
  const cancel = h("button", "btn", "Cancel");
  cancel.type = "button";
  cancel.addEventListener("click", () => d.close());
  const go = h("button", "btn primary", "Import");
  go.type = "button";
  go.addEventListener("click", async () => {
    if (!importFile) return;
    const file = importFile, mode = importMode;
    d.close();
    await runImport(file, mode);
  });
  row.append(backup, h("span", "grow"), cancel, go);
  d.append(row);
  d.addEventListener("close", () => { importFile = null; });
  document.body.append(d);
  importDlg = d;
  d._body = body;
  d._go = go;
  return d;
}
function renderImportDialog(fileName) {
  const d = buildImportDialog();
  const file = importFile;
  const kids = [];
  kids.push(h("p", "dfile", fileName + " · layout, links and appearance always come from the file."));
  const sum = h("div", "isum");
  const stat = (n, label) => { const c = h("div"); c.append(h("b", "", String(n)), h("span", "", label)); return c; };
  sum.append(stat(file.widgets.length, "widgets"), stat(countLinks(file.widgets), "links"), stat(file.presets.length, "presets in file"), stat(state.presets.length, "presets you have"));
  kids.push(sum);
  const opts = h("div", "iopts");
  const modes = [
    ["merge", "Merge presets", "Keep every preset you have, refresh the ones the file also contains (matched by name), and add the rest. Your orientation assignments stay."],
    ["keep", "Keep my presets only", "Ignore the presets in the file. Your presets and assignments are untouched and re-pointed at the imported widgets."],
    ["replace", "Replace with the file's presets", "Discard your presets and use only the ones in the file, including its orientation assignments."],
  ];
  for (const m of modes) {
    const l = h("label", "iopt" + (importMode === m[0] ? " on" : ""));
    const i = h("input");
    i.type = "radio"; i.name = "importMode"; i.value = m[0]; i.checked = importMode === m[0];
    i.addEventListener("change", () => { importMode = m[0]; renderImportDialog(fileName); });
    const txt = h("span");
    txt.append(h("strong", "", m[1]), h("small", "", m[2]));
    l.append(i, txt);
    opts.append(l);
  }
  kids.push(opts);
  const plan = planImport(file, importMode);
  const nameOf = (id) => { const p = plan.presets.find((x) => x.id === id); return p ? p.name : "not assigned"; };
  const res = h("div", "ires");
  const line1 = h("div");
  line1.append(document.createTextNode("Result: "), h("b", "", plan.presets.length + " preset" + (plan.presets.length === 1 ? "" : "s")));
  const parts = [];
  if (plan.kept) parts.push(plan.kept + " kept");
  if (plan.refreshed) parts.push(plan.refreshed + " refreshed");
  if (plan.added) parts.push(plan.added + " added");
  if (plan.skipped) parts.push(plan.skipped + " skipped");
  if (parts.length) line1.append(document.createTextNode(" (" + parts.join(", ") + ")"));
  const line2 = h("div");
  line2.append(document.createTextNode("Landscape → "), h("b", "", nameOf(plan.orient.landscape)), document.createTextNode(" · Portrait → "), h("b", "", nameOf(plan.orient.portrait)));
  res.append(line1, line2);
  kids.push(res);
  if (plan.discarded.length) kids.push(h("div", "iwarn", "Will be discarded: " + plan.discarded.join(", ") + ". Undo is offered afterwards."));
  if (plan.skipped && importMode === "merge") kids.push(h("div", "iwarn", plan.skipped + " preset(s) from the file do not fit — the limit is " + MAX_PRESETS + "."));
  d._body.replaceChildren(...kids);
  d._go.textContent = importMode === "replace" ? "Replace and import" : "Import";
}
async function runImport(file, mode) {
  const before = clone(state);
  const plan = planImport(file, mode);
  state = sanitize({ settings: file.settings, widgets: file.widgets, presets: plan.presets, orient: plan.orient, themes: file.themes });
  widgetSig = "";
  presetDirty = false;
  clearTimeout(saveTimer); saveTimer = 0;
  await save();
  applyAll();
  buildSettings();
  const bits = [];
  if (plan.kept) bits.push(plan.kept + " kept");
  if (plan.refreshed) bits.push(plan.refreshed + " refreshed");
  if (plan.added) bits.push(plan.added + " added");
  if (plan.skipped) bits.push(plan.skipped + " skipped");
  toast("Imported " + state.widgets.length + " widgets · " + state.presets.length + " presets" + (bits.length ? " (" + bits.join(", ") + ")" : ""), () => {
    state = sanitize(before);
    widgetSig = "";
    presetDirty = false;
    save(); applyAll(); buildSettings();
    toast("Import undone");
  });
}
const fileImport = $("#fileImport");
if (fileImport) {
  fileImport.addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    const err = $("#setError");
    try {
      const parsed = JSON.parse(await f.text());
      if (!parsed || typeof parsed !== "object" || (!Array.isArray(parsed.items) && !Array.isArray(parsed.widgets))) throw new Error("no items");
      importFile = sanitize(parsed);
      importMode = "merge";
      if (err) err.hidden = true;
      renderImportDialog(f.name);
      buildImportDialog().showModal();
    } catch (ex) {
      if (err) { err.textContent = "That file is not a valid export."; err.hidden = false; }
      toast("Import failed — that file is not a valid export");
    }
  });
}
async function resetAll() {
  if (!confirm("Reset all settings, links and presets?")) return;
  const before = clone(state);
  state = sanitize(null);
  presetDirty = false;
  await setBg("");
  wCache = {};
  calView.clear();
  await browser.storage.local.remove([IMG, WKEY]);
  await save();
  applyAll();
  buildSettings();
  toast("Everything reset", () => {
    state = sanitize(before);
    widgetSig = "";
    save(); applyAll(); buildSettings();
  });
}

function diag(msg, detail) {
  let d = $("#diag");
  if (!d) { d = h("div"); d.id = "diag"; document.body.append(d); }
  d.replaceChildren(h("b", "", msg), h("span", "", detail));
  document.documentElement.dataset.ready = "1";
}
function selfTest() {
  const dirtyBefore = presetDirty;
  const out = [];
  const add = (test, pass, info) => out.push({ test, result: pass ? "PASS" : "FAIL", info: info || "" });
  const L = S().layout;
  const cs = getComputedStyle(stage);

  add("stylesheet loaded (#stage is grid)", cs.display === "grid", "display: " + cs.display);
  add("theme tokens resolved", !!cs.getPropertyValue("--ink").trim(), "--ink: " + (cs.getPropertyValue("--ink").trim() || "(empty)"));
  add("row tracks = " + L.rows, cs.gridTemplateRows.split(" ").filter(Boolean).length === L.rows, cs.gridTemplateRows);
  add("column tracks = " + L.cols, cs.gridTemplateColumns.split(" ").filter(Boolean).length === L.cols, cs.gridTemplateColumns);

  const shells = state.widgets.map((w) => shellOf(w.id)).filter(Boolean);
  add("shells exist", shells.length === state.widgets.length, shells.length + "/" + state.widgets.length);

  const live = shells.filter((e) => !e.hidden);
  const bad = live.filter((e) => { const s = getComputedStyle(e); return s.display !== "flex" || s.flexDirection !== "column"; });
  add("visible shells are flex columns", bad.length === 0,
    bad.length ? bad.map((e) => e.id + " → " + getComputedStyle(e).display).join(", ") : "all " + live.length + " visible");

  const hiddenShells = shells.filter((e) => e.hidden);
  const leaked = hiddenShells.filter((e) => getComputedStyle(e).display !== "none");
  add("hidden shells are display:none", leaked.length === 0,
    leaked.length ? leaked.map((e) => e.id).join(", ") : hiddenShells.length + " hidden, none laid out");

  const offHidden = state.widgets.filter((w) => w.on === false).every((w) => { const e = shellOf(w.id); return !e || e.hidden; });
  add("disabled widgets are hidden", offHidden, state.widgets.filter((w) => w.on === false).length + " off");
  const offPlaced = state.widgets.filter((w) => w.on === false && spanMap(state.widgets, L).has(w.id));
  add("disabled widgets occupy no cell", offPlaced.length === 0, offPlaced.length + " leaked");

  const areaRows = cs.gridTemplateAreas.split('"').filter((s) => s.trim()).map((s) => s.trim().split(/\s+/));
  let mismatch = 0;
  for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) {
    const occ = occupant(r, c);
    const cell = areaRows[r] && areaRows[r][c];
    const expect = occ ? "a" + state.widgets.indexOf(occ) : ".";
    if (cell !== expect) mismatch++;
  }
  add("position picker matches grid", mismatch === 0, mismatch + " mismatched cells");

  const snap = snapshot("Self-test", "selftest");
  const before = clone(state);
  const rowsBefore = L.rows;
  applyPreset(snap);
  const geoSame = state.widgets.every((w) => {
    const q = snap.place[w.id];
    if (!q) return w.on === false;
    return w.on === q.on && String(w.pos) === String(q.pos) && String(w.size) === String(q.size);
  });
  add("preset round-trip keeps every span and position", geoSame, geoSame ? "exact" : "drift detected");
  add("preset load does not grow the grid", S().layout.rows === rowsBefore, rowsBefore + " → " + S().layout.rows);
  const showSame = SHOW_KEYS.every((k) => get(S(), k) === get(before.settings, k));
  add("preset restores Show switches", showSame, SHOW_KEYS.filter((k) => get(S(), k) !== get(before.settings, k)).join(", ") || "all match");
  state = sanitize(before);
  widgetSig = "";
  applyAll();
  buildSettings();

  const partial = clone(snap);
  const victim = state.widgets[0];
  delete partial.place[victim.id];
  applyPreset(partial);
  add("widget absent from preset stays off", widgetById(victim.id).on === false, widgetLabel(victim));
  state = sanitize(before);
  widgetSig = "";
  applyAll();
  buildSettings();

  const rt = sanitize(clone(state));
  add("presets survive sanitize", rt.presets.length === state.presets.length, rt.presets.length + " presets");
  add("orient survives sanitize", ORIENTS.every((k) => rt.orient[k] === state.orient[k]), JSON.stringify(rt.orient));

  const probe = state.widgets.find((w) => w.on !== false && shellOf(w.id) && !shellOf(w.id).hidden);
  if (probe) {
    const e = shellOf(probe.id), savedAlign = { ...probe.align };
    const seen = new Set();
    for (const v of A) for (const hh of A) {
      probe.align.v = v; probe.align.h = hh; applyLayout();
      const s = getComputedStyle(e);
      seen.add(s.justifyContent + "|" + s.alignItems);
    }
    Object.assign(probe.align, savedAlign); applyLayout();
    add("9 align-box cells → 9 positions", seen.size === 9, seen.size + " distinct");
  }

  fitRows();
  const overflow = live.filter((e) => e.scrollWidth > e.clientWidth + 1);
  add("no horizontal overflow", overflow.length === 0, overflow.map((e) => e.id).join(", ") || "clean");

  const de = document.documentElement;
  const z = zoomMath(de.clientWidth, de.clientHeight, panel ? panel.offsetWidth : 392, 0, 0);
  const left = z.zx, right = z.zx + de.clientWidth * z.s;
  add("preview fits beside panel", left >= 27.5 && right <= de.clientWidth - (panel ? panel.offsetWidth : 392) - 27.5,
    "x " + left.toFixed(1) + "→" + right.toFixed(1));

  presetDirty = dirtyBefore;
  renderPresets();
  const fail = out.filter((r) => r.result === "FAIL").length;
  console.table(out);
  console.log(fail ? fail + " FAILED" : "All " + out.length + " checks passed");
  return { pass: out.length - fail, fail, results: out };
}
async function presetStorageTest() {
  const ok = await persistPresets();
  const back = await browser.storage.local.get(KEY);
  const stored = back && back[KEY];
  console.table([{ test: "presets + orient written to storage", result: ok ? "PASS" : "FAIL", info: JSON.stringify(stored && stored.orient) }]);
  console.log("presets:", (stored && stored.presets || []).map((p) => p.name + " (" + Object.keys(p.place).filter((k) => p.place[k].on).length + " on)"));
  return ok;
}
window.__newtabTest = selfTest;
window.__newtabPresetTest = presetStorageTest;

function applyAll() {
  applyLook();
  renderWidgets();
  tick();
  loadAllWeather();
}
document.addEventListener("pointerdown", (e) => {
  if (!panel || !panel.classList.contains("open")) return;
  if (importDlg && importDlg.open) return;
  if (editor && editor.open) return;
  const toolbar = $("#toolbar");
  if (panel.contains(e.target)) return;
  if (toolbar && toolbar.contains(e.target)) return;
  if (e.target.closest(".overlay, #toast, #ctx, #diag")) return;
  closeSettings();
});
function wake() { syncTheme(); tick(); loadAllWeather(); scheduleFit(); }
document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
addEventListener("pageshow", (e) => { if (e.persisted) renderWidgets(); wake(); });
addEventListener("focus", wake);
const typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
addEventListener("keydown", (e) => {
  if (e.key === "Escape" || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
  if ((editor && editor.open) || (importDlg && importDlg.open)) return;
  if (e.key === ",") { panel.classList.contains("open") ? closeSettings() : openSettings(); }
  else if (e.key === "e") setEditing(!editing);
  else if (e.key === "/") { e.preventDefault(); openSettings(); if (setSearch) setSearch.focus(); }
});
document.addEventListener("contextmenu", (e) => {
  if (e.shiftKey || e.target.closest("li.outer, #settings, #popup, #ctx, dialog, .overlay, input, textarea")) return;
  e.preventDefault();
  const add = (kind) => () => { const w = ensureLinksWidget(); if (w) openEditor(null, kind, w); };
  showCtx(e.clientX, e.clientY, [
    ["Add link\u2026", add("link")],
    ["Add group\u2026", add("group")],
    [editing ? "Done editing" : "Edit links", () => setEditing(!editing)],
    ["Settings", openSettings],
    ["Layout", () => openSection("Layout")],
    ["Sizing", () => openSection("Sizing")],
    ["Weather settings", () => openSection("Weather")],
  ]);
});
addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if ((editor && editor.open) || (importDlg && importDlg.open)) return;
  if (widgetDrag) endWidgetDrag();
  else if (ctx && !ctx.hidden) hideCtx();
  else if (popup && !popup.hidden) closePopup();
  else if (panel && panel.classList.contains("open")) closeSettings();
  else if (editing) setEditing(false);
});
browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes[KEY]) return;
  if (JSON.stringify(changes[KEY].newValue) === lastJson) return;
  state = sanitize(changes[KEY].newValue);
  widgetSig = "";
  presetDirty = false;
  applyAll();
  buildSettings();
});
(async () => {
  try {
    const stored = await browser.storage.local.get([KEY, IMG, WKEY]);
    state = sanitize(stored[KEY]);
    await setBg(typeof stored[IMG] === "string" ? stored[IMG] : "");
    const c = stored[WKEY];
    wCache = c && typeof c === "object" ? (c.key && c.now ? { [c.key]: c } : c) : {};
    pruneCache();
    const before = JSON.stringify(state);
    reconcile();
    if (!stored[KEY] || JSON.stringify(state) !== before) await save(); else lastJson = before;
    applyAll();
    buildSettings();
    const L = S().look, src = L.bg === "image" ? bgUrl : L.bg === "link" ? L.bgLink : "";
    if (src) {
      try {
        const im = new Image();
        im.src = src;
        await Promise.race([im.decode(), new Promise((r) => setTimeout(r, 800))]);
      } catch (err) { /* broken link */ }
    }
    requestAnimationFrame(() => {
      document.documentElement.dataset.ready = "1";
      fitRows();
      const cs = getComputedStyle(stage);
      if (cs.display !== "grid") {
        diag("newtab.css did not load correctly.", "#stage computes to display:" + cs.display + " instead of grid. Replace newtab.css with the clean file and reload.");
      } else if (location.hash === "#selftest") {
        const r = selfTest();
        if (r.fail) diag(r.fail + " self-test check(s) failed.", "Open the console for the table, or run __newtabTest() again.");
        else { const d = $("#diag"); if (d) d.remove(); }
      }
    });
  } catch (err) {
    console.error("[newtab-lite] startup failed:", err);
    diag("newtab.js failed during startup.", String((err && err.message) || err));
  }
})();
