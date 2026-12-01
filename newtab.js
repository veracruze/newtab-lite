"use strict";
// Newtab Links: a lightweight Bonjourr-style new tab. Original code; the ideas (grid-area layout with
// 1/2/3 column presets and per-widget alignment, hourly weather cache, greeting by time of day) follow Bonjourr (GPL-3).
//
// v0.5.0:
//  * The page never scrolls: rows are measured and the whole grid is resized (--fit) so any number of
//    added rows fits the viewport.
//  * Greeting overlay: any clock / weather / links / calendar widget can carry the greeting inside its
//    own cell ("Show greeting here"), using the standalone Greeting options.
//  * Calendar widget: month view with prev / next / back-to-today, locale-aware weekday and month names,
//    optional week numbers and Monday / Sunday / language-default week start.
//  * Localization: explicit language selects for Clock & date, Greeting and Weather (English by default,
//    never auto-assigned from the browser), plus a custom BCP-47 tag option. Calendar follows the clock language.
//
// v0.4.2:
//  * Link tiles are always bare favicons (Bonjourr with backgrounds off); folders keep their translucent
//    blurred look.
// v0.4.1:
//  * Favicons work like Bonjourr's: default source is Bonjourr's own icon service
//    (https://services.bonjourr.fr/favicon/blob/), per-source timeout + retry, then a letter fallback.
// v0.4:
//  * Blur fix: resolved theme written to <html data-theme> from JS, #bg only scaled while blurred,
//    look/clock/weather re-applied on pageshow (incl. bfcache) and focus.
//  * Widgets are instances on a 1-8 row x 1-3 column grid with per-clock time zones, per-weather cities
//    and per-collection tiles.

const KEY = "state", IMG = "bgImage", WKEY = "weather";
// ---- no first-paint hiccup -------------------------------------------------------------------------------
// storage.local is async, so the first frame would show default colours and an empty stage. The few look values
// that decide the first frame are mirrored into localStorage (synchronous) and applied right here; widgets stay
// hidden (html:not([data-ready]) in the CSS) until the real state is rendered and the wallpaper has decoded.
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
  } catch { /* first run, or storage blocked */ }
  setTimeout(() => { document.documentElement.dataset.ready = "1"; }, 2000); // never stay hidden if startup fails
})();
const ICON_SERVICE = "https://services.bonjourr.fr/favicon/blob/"; // Bonjourr's favicon-fetcher service
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const uid = () => crypto.randomUUID();
const get = (o, p) => p.split(".").reduce((a, k) => a?.[k], o);
const set = (o, p, v) => { const ks = p.split("."), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };

// ---- model --------------------------------------------------------------------------------------
const TYPES = ["time", "greeting", "weather", "links", "calendar"];
const TYPE_NAMES = { time: "Clock & date", greeting: "Greeting", weather: "Weather", links: "Quick links", calendar: "Calendar" };
const MAX_ROWS = 8, MAX_WIDGETS = 16;
const SHORT = { time: "Clock", greeting: "Greeting", weather: "Weather", links: "Links", calendar: "Calendar" };
const CELL = { time: "T", greeting: "G", weather: "W", links: "L", calendar: "C" }; // letters in the position picker
const A = ["start", "center", "end"];

const DEFAULT_SETTINGS = () => ({
  layout: { cols: 1, rows: 4, width: 1800, gap: 100, rowHeight: 100 }, // px page width; gap/rowHeight = % of default
  clock: { show: true, seconds: false, hour12: false, ampm: true, tz: "auto", size: 100, world: false, locale: "en-US", localeCustom: "en-US" },
  world: [
    { region: "Istanbul", tz: "Europe/Istanbul" }, { region: "Petersburg", tz: "Europe/Moscow" },
    { region: "UTC", tz: "UTC" }, { region: "Shanghai", tz: "Asia/Shanghai" },
  ],
  date: { show: true, format: "auto", custom: "%A, %B %e" },
  greeting: { show: true, name: "", custom: false, texts: { morning: "", afternoon: "", evening: "", night: "" }, locale: "en-US", localeCustom: "en-US" },
  weather: { show: true, mode: "city", city: "", unit: "metric", forecast: true, feels: true, symbol: false, locale: "en-US", localeCustom: "en-US" },
  links: { show: true, labels: true, newTab: false, icons: "auto", radius: 1.1 },
  look: { theme: "auto", bg: "none", bgLink: "", color: "#1c1c1f", dim: 30, blur: 0, accent: "", font: "sans", scale: 100, greetingSize: 100, weatherSize: 100, calendarSize: 100, linksSize: 100, css: "" },
});

// items = [ {id, type:"link", title, url} | {id, type:"group", title, entries:[{kind:"link"|"heading"|"sep", ...}]} ]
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
  id: uid(), type, pos: [i, 0], size: [1, 1], greet: false,
  align: { h: "center", v: "center", t: "center" },
  opts: defaultOpts(type),
  ...(type === "links" ? { items: DEFAULT_ITEMS() } : {}),
}));

const tzCache = new Map();
const tzOk = (tz) => { if (!tzCache.has(tz)) { try { new Intl.DateTimeFormat(undefined, { timeZone: tz }); tzCache.set(tz, true); } catch { tzCache.set(tz, false); } } return tzCache.get(tz); };
// Offsets such as "UTC+3", "GMT-5", "+05:30" or "-0330" are accepted next to IANA names and stored as "UTC+03:00".
const OFFSET = /^(?:UTC|GMT)?\s*([+-])\s*(\d{1,2})(?::?([0-5]\d))?$/i;
function parseOffset(v) {
  const m = OFFSET.exec(String(v).trim());
  if (!m) return null;
  const hh = +m[2], mm = +(m[3] || 0);
  if (hh > 14 || (hh === 14 && mm)) return null;
  return { min: (m[1] === "-" ? -1 : 1) * (hh * 60 + mm), label: `UTC${m[1]}${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}` };
}
const fixTz = (fallback) => (v) => {
  v = String(v).trim();
  if (!v) return fallback;
  if (v === "auto") return v;
  if (/^(?:UTC|GMT)?\s*[+-]/i.test(v)) return parseOffset(v)?.label || fallback; // looks like an offset: it must be a valid one
  return tzOk(v) ? v : fallback;
};

// ---- localization: explicit languages, English first, never auto-assigned -------------------------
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

// g = [morning, afternoon, evening, night, sweet dreams]; w = weather conditions; feels / hi / lo for the details line.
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
  } catch { return "en-US"; }
};
// English first: the stored choice is used as-is; nothing ever reads navigator.language for display.
const localeOf = (domain) => {
  const d = S()[domain];
  return d.locale === "custom" ? (d.localeCustom || "en-US") : d.locale;
};

// ---- settings schema: the settings panel, validation and defaults all come from this --------------
const SCHEMA = [
  { title: "Layout", items: [
    { k: "layout.cols", t: "seg", l: "Columns", o: [[1, "1"], [2, "2"], [3, "3"]] },
    { k: "layout.rows", t: "range", l: "Rows", min: 1, max: MAX_ROWS, unit: "" },
    { k: "layout.width", t: "range", l: "Page width", min: 600, max: 3000, unit: "px" },
    { k: "layout.gap", t: "range", l: "Spacing", min: 0, max: 200, unit: "%" },
    { k: "layout.rowHeight", t: "range", l: "Row height", min: 50, max: 200, unit: "%" },
    { k: "look.scale", t: "range", l: "Interface size", min: 70, max: 150, unit: "%" },
    { t: "button", l: "Reset layout", run: () => resetLayout() },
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
    { k: "clock.size", t: "range", l: "Clock size", min: 50, max: 200, unit: "%", if: (s) => s.clock.show },
    { k: "look.greetingSize", t: "range", l: "Greeting size", min: 50, max: 200, unit: "%" },
    { k: "look.weatherSize", t: "range", l: "Weather size", min: 50, max: 200, unit: "%" },
    { k: "look.calendarSize", t: "range", l: "Calendar size", min: 50, max: 150, unit: "%" },
    { k: "look.linksSize", t: "range", l: "Links size", min: 50, max: 200, unit: "%" },
    { k: "look.css", t: "textarea", l: "Custom CSS", ph: ".clock { font-weight: 700; }" },
  ] },
  // one card per widget instance: position, span, alignment, options, greeting overlay, add / remove
  { title: "Widgets", custom: true, items: [] },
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
      a: { k: `world.${i}.region`, t: "text", l: `Clock ${i + 1}`, ph: "Label" },
      b: { k: `world.${i}.tz`, t: "text", l: "Time zone (empty = skip)", ph: "Europe/Istanbul or UTC+3", fix: fixTz("") },
    })),
    { k: "date.show", t: "toggle", l: "Show date" },
    { k: "date.format", t: "select", l: "Date format", if: (s) => s.date.show,
      o: [["auto", "Automatic (language default)"], ["eu", "Weekday 5 March"], ["us", "Weekday, March 5"], ["cn", "March 5 Weekday"], ["custom", "Custom"]] },
    { k: "date.custom", t: "text", l: "Custom format: %a %A %d %e%o %j %V %b %B %m %y %Y", ph: "%A, %B %e", if: (s) => s.date.show && s.date.format === "custom" },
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
    { k: "links.radius", t: "range", l: "Icon corner radius", min: 0, max: 2, step: 0.1, unit: "em" },
  ] },
  { title: "Data", items: [
    { t: "button", l: "Export settings and links", run: () => exportData() },
    { t: "button", l: "Import…", run: () => $("#fileImport").click() },
    { t: "button", l: "Reset everything", run: () => resetAll() },
  ] },
];
const controls = () => SCHEMA.flatMap((s) => s.items.flatMap((i) => (i.t === "pair" ? [i.a, i.b] : i.k ? [i] : [])));

// ---- sanitising: everything from storage or an import file goes through here -----------------------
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
    cols: [1, 2, 3].includes(l?.cols) ? l.cols : 1,
    rows: Number.isInteger(l?.rows) ? Math.min(MAX_ROWS, Math.max(1, l.rows)) : 4,
    width: num(l?.width, 600, 3000, 1800),
    gap: num(l?.gap, 0, 200, 100),
    rowHeight: num(l?.rowHeight, 50, 200, 100),
  };
}
// Resolve positions: place each widget's [pos, size] box if it fits, otherwise shrink to 1x1 or find a free cell.
function packWidgets(ws, L) {
  const taken = new Set();
  const inGrid = (p) => Array.isArray(p) && Number.isInteger(p[0]) && p[0] >= 0 && p[0] < L.rows && Number.isInteger(p[1]) && p[1] >= 0 && p[1] < L.cols;
  const boxFree = (r0, c0, rs, cs) => {
    if (r0 + rs > L.rows || c0 + cs > L.cols) return false;
    for (let r = r0; r < r0 + rs; r++) for (let c = c0; c < c0 + cs; c++) if (taken.has(r + "," + c)) return false;
    return true;
  };
  const free = () => { for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) if (!taken.has(r + "," + c)) return [r, c]; return null; };
  const keep = [];
  for (const w of ws) {
    let p = w.pos;
    let rs = Math.max(1, Math.min(L.rows, w.size?.[0] || 1));
    let cs = Math.max(1, Math.min(L.cols, w.size?.[1] || 1));
    if (!inGrid(p)) { p = free(); rs = 1; cs = 1; }
    else if (!boxFree(p[0], p[1], rs, cs)) {
      if (boxFree(p[0], p[1], 1, 1)) { rs = 1; cs = 1; }
      else { p = free(); rs = 1; cs = 1; }
    }
    if (!p && L.rows < MAX_ROWS) { L.rows++; p = free(); rs = 1; cs = 1; }
    if (!p) continue; // grid is full: drop the overflow rather than crash
    for (let r = p[0]; r < p[0] + rs; r++) for (let c = p[1]; c < p[1] + cs; c++) taken.add(r + "," + c);
    w.pos = p;
    w.size = [rs, cs];
    keep.push(w);
  }
  ws.length = 0;
  ws.push(...keep);
}
function spanMap(ws, L, visibleOnly = false) {
  const map = new Map();
  for (const w of ws) {
    if (visibleOnly && !widgetShown(w) && !layoutEdit) continue;
    const [r0, c0] = w.pos;
    const [rs, cs] = w.size || [1, 1];
    map.set(w.id, [r0, Math.min(L.rows - 1, r0 + rs - 1), c0, Math.min(L.cols - 1, c0 + cs - 1)]);
  }
  return map;
}
const normUrl = (raw) => {
  raw = String(raw || "").trim();
  if (!raw) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = "https://" + raw;
  try { const u = new URL(raw); return u.protocol === "https:" || u.protocol === "http:" ? u.href : null; } catch { return null; }
};
function sanitizeEntries(list) {
  const out = [];
  for (const e of Array.isArray(list) ? list : []) {
    if (e?.kind === "sep") out.push({ kind: "sep" });
    else if (e?.kind === "heading" && e.title) out.push({ kind: "heading", title: String(e.title).slice(0, 80) });
    else if (e?.kind === "link") {
      const url = normUrl(e.url);
      if (url) out.push({ kind: "link", title: String(e.title || "").slice(0, 80), url });
    }
  }
  return out;
}
function sanitizeItems(list) {
  const items = [];
  for (const it of Array.isArray(list) ? list : []) {
    const id = String(it?.id || uid()), title = String(it?.title || "").slice(0, 80);
    if (it?.type === "link") { const url = normUrl(it.url); if (url) items.push({ id, type: "link", title, url }); }
    else if (it?.type === "group") items.push({ id, type: "group", title, entries: sanitizeEntries(it.entries) });
  }
  return items;
}
function sanitizeWidgets(raw, L) {
  // v0.3 migration: one widget per type, positions keyed by type, a single shared items list.
  let src = Array.isArray(raw?.widgets) ? raw.widgets : null;
  if (!src) {
    const old = raw?.settings?.layout || {};
    src = TYPES.filter((t) => t !== "calendar").map((type) => ({
      id: uid(), type,
      pos: old.pos?.[type], span: old.span?.[type], align: old.align?.[type],
      opts: {}, items: type === "links" ? raw?.items : undefined,
    }));
  }
  const seen = new Set(), ws = [];
  for (const r of src.slice(0, MAX_WIDGETS)) {
    if (!r || !TYPES.includes(r.type)) continue;
    let id = typeof r.id === "string" && r.id ? r.id : uid();
    if (seen.has(id)) id = uid();
    seen.add(id);
    const a = r.align || {};
    const w = {
      id, type: r.type,
      pos: Array.isArray(r.pos) ? [r.pos[0], r.pos[1]] : null,
      size: Array.isArray(r.size) && r.size.length === 2
        ? [Math.max(1, Math.min(MAX_ROWS, Math.trunc(r.size[0]) || 1)), Math.max(1, Math.min(3, Math.trunc(r.size[1]) || 1))]
        : [r.vspan ? L.rows : 1, r.span ? L.cols : 1],
      greet: r.type !== "greeting" && r.greet === true,
      align: {
        h: A.includes(a.h) ? a.h : "center",
        v: A.includes(a.v) ? a.v : "center",
        t: ["left", "center", "right"].includes(a.t) ? a.t : "center",
      },
      opts: r.type === "time"
        ? { region: String(r.opts?.region || "").slice(0, 40), tz: fixTz("")(r.opts?.tz || "") }
        : r.type === "weather"
          ? { city: String(r.opts?.city || "").slice(0, 80) }
          : r.type === "calendar"
            ? { weekStart: ["auto", "mon", "sun"].includes(r.opts?.weekStart) ? r.opts.weekStart : "auto", weekNums: r.opts?.weekNums === true }
            : {},
    };
    if (r.type === "links") w.items = sanitizeItems(r.items);
    ws.push(w);
  }
  if (!ws.length) ws.push(...DEFAULT_WIDGETS());
  packWidgets(ws, L);
  return ws;
}
function sanitize(raw) {
  if (!raw || typeof raw !== "object") {
    const settings = DEFAULT_SETTINGS(), widgets = DEFAULT_WIDGETS();
    packWidgets(widgets, settings.layout); // five default widgets may grow the grid past four rows
    return { settings, widgets };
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
  // v0.3 migration: the old "ddg" toggle becomes the icon-source select.
  const oldLinks = raw.settings?.links;
  if (oldLinks && typeof oldLinks.icons !== "string" && oldLinks.ddg === true) s.links.icons = "ddg";
  s.layout = sanitizeLayout(raw.settings?.layout);
  const widgets = sanitizeWidgets(raw, s.layout);
  return { settings: s, widgets };
}
const parseEntries = (text) => sanitizeEntries(
  text.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    if (/^-{3,}$/.test(line)) return { kind: "sep" };
    if (line.startsWith("# ")) return { kind: "heading", title: line.slice(2).trim() };
    const bar = line.indexOf("|");
    return bar < 0 ? { kind: "link", title: "", url: line } : { kind: "link", title: line.slice(0, bar).trim(), url: line.slice(bar + 1) };
  })
);
const stringifyEntries = (entries) => entries.map((e) =>
  e.kind === "sep" ? "---" : e.kind === "heading" ? "# " + e.title : (e.title ? e.title + " | " : "") + e.url).join("\n");

// ---- state and storage ----------------------------------------------------------------------------
let state = sanitize(null);
let bgImage = "";   // data URL as stored
let bgUrl = "";     // what CSS uses: a blob: URL made once, so slider drags don't re-parse a multi-MB data URL
async function setBg(v) {
  bgImage = v;
  if (bgUrl.startsWith("blob:")) URL.revokeObjectURL(bgUrl);
  bgUrl = v;
  if (!v) return;
  try { bgUrl = URL.createObjectURL(await (await fetch(v)).blob()); } catch { /* keep the data URL */ }
}
let lastJson = "";
let wCache = {}; // weather cache: key -> data, kept in memory so parallel widgets never race on storage
const S = () => state.settings;
const save = async () => { lastJson = JSON.stringify(state); await browser.storage.local.set({ [KEY]: state }); };
let saveTimer = 0;
const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveTimer = 0; save(); }, 250); };
// a change made in the last 250 ms before the tab closes or navigates away is flushed instead of lost
addEventListener("pagehide", () => { if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; save(); } });
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
const widgetById = (id) => state.widgets.find((w) => w.id === id);
const widgetsOf = (type) => state.widgets.filter((w) => w.type === type);

// ---- icons: favicons for links, line icons for the weather -------------------------------------------
// Bonjourr's pipeline: try the icon service, watch for images that never finish loading, retry, and
// fall back gracefully. We do the same per source, with a 6 s timeout per attempt and a letter tile
// as the last resort.
function favicon(url, title) {
  const wrap = h("span", "icon");
  let u = null;
  try { u = new URL(url); } catch { /* fall through to letter */ }
  const letter = () => {
    wrap.classList.add("letter");
    const base = (title || "").trim() || (u ? u.hostname.replace(/^www\./, "") : "");
    wrap.textContent = (base[0] || "?").toUpperCase();
  };
  if (!u) { letter(); return wrap; }
  const direct = `${u.origin}/favicon.ico`;
  const mode = S().links.icons;
  const queue =
    mode === "direct" ? [direct] :
    mode === "ddg" ? [`https://icons.duckduckgo.com/ip3/${u.hostname}.ico`, direct] :
    [ICON_SERVICE + u.origin + u.pathname, direct]; // origin+pathname, like Bonjourr's getDefaultIcon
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
      if (!wrap.isConnected) return; // tile was re-rendered; stop working on a detached node
      if (my === attempt && (!img.complete || img.naturalWidth === 0)) next();
    }, 6000);
  };
  img.addEventListener("load", () => {
    if (settled) return;
    clearTimeout(timer);
    if (img.naturalWidth === 0) next(); else settled = true; // 200 with an empty body counts as a miss
  });
  img.addEventListener("error", () => { if (!settled) next(); });
  wrap.append(img);
  next();
  return wrap;
}
const SVGNS = "http://www.w3.org/2000/svg";
const ICON_DEFS = { // Feather-style paths (MIT)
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
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(k, v);
  for (const [tag, attrs] of ICON_DEFS[name] || ICON_DEFS.cloud) {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    svg.append(e);
  }
  return svg;
}
function wmo(code, day = true) { // Open-Meteo / WMO weather codes -> translation key + icon
  if (code === 0) return ["clear", day ? "sun" : "moon"];
  if (code === 1) return ["mostly", day ? "sun" : "moon"];
  if (code === 2) return ["partly", "cloud"];
  if (code === 3) return ["overcast", "cloud"];
  if (code === 45 || code === 48) return ["fog", "fog"];
  if (code >= 51 && code <= 57) return ["drizzle", "rain"];
  if (code >= 61 && code <= 67) return [code === 66 || code === 67 ? "freezing" : "rain", "rain"];
  if (code >= 71 && code <= 77) return ["snow", "snow"];
  if (code >= 80 && code <= 82) return ["showers", "rain"];
  if (code === 85 || code === 86) return ["snowshowers", "snow"];
  if (code >= 95) return ["storm", "storm"];
  return ["cloudy", "cloud"];
}

// ---- widget shells and layout ----------------------------------------------------------------------
const stage = $("#stage");
const shellOf = (id) => $("#w-" + CSS.escape(id));
let editing = false, layoutEdit = false;

function widgetShown(w) {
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
  if (w.type !== "greeting") { // greeting overlay slot, filled by tick() when w.greet is on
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
    const overlays = $("#overlays");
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
function applyLayout() {
  const L = S().layout;
  const areas = Array.from({ length: L.rows }, () => Array(L.cols).fill("."));
  const spans = spanMap(state.widgets, L, true);
  state.widgets.forEach((w, i) => {
    const e = shellOf(w.id);
    if (!e) return;
    const name = "a" + i;
    const span = spans.get(w.id);
    if (span) {
      const [r0, r1, c0, c1] = span;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) areas[r][c] = name;
    }
    const jc = { left: "flex-start", center: "center", right: "flex-end" };
    e.style.gridArea = name;
    e.style.justifySelf = w.align.h;
    e.style.alignSelf = w.align.v;
    e.style.textAlign = w.align.t;
    e.style.setProperty("--jc", jc[w.align.t]);
  });
  stage.style.setProperty("--page-w", L.width + "px");
  stage.style.setProperty("--gap-k", String(L.gap / 100));
  stage.style.setProperty("--row-h", String(L.rowHeight / 100));
  stage.style.gridTemplateAreas = areas.map((r) => `"${r.join(" ")}"`).join(" ");
  stage.style.gridTemplateRows = areas.map((r) => (r.every((c) => c === ".") ? "calc(4em * var(--row-h, 1))" : "minmax(calc(6em * var(--row-h, 1)), auto)")).join(" ");
  stage.style.gridTemplateColumns = `repeat(${L.cols}, minmax(0, 1fr))`;
  scheduleFit();
}

// ---- fit: added rows resize the whole grid instead of scrolling the page ----------------------------
// Everything on the stage is em-based, so one font-size factor (--fit) shrinks clocks, tiles, calendar,
// gaps and overlays together. We measure the natural content height, solve for the factor that fits the
// viewport, then verify once more (a few fixed-px paddings do not scale, so the second pass converges).
let fitRaf = 0;
function scheduleFit() {
  if (fitRaf) return;
  fitRaf = requestAnimationFrame(() => { fitRaf = 0; fitRows(); });
}
function fitRows() {
  const L = S().layout;
  const scale = S().look.scale / 100;
  document.body.classList.toggle("scaled-over", scale > 1);
  for (let pass = 0; pass < 2; pass++) {
    const cur = parseFloat(stage.style.getPropertyValue("--fit")) || 1;
    const cs = getComputedStyle(stage);
    const emPx = parseFloat(cs.fontSize) || 16;
    const rh = L.rowHeight / 100;
    const spans = spanMap(state.widgets, L, true);
    const occ = new Array(L.rows).fill(false);
    const rowH = new Array(L.rows).fill(0);
    const multi = [];
    for (const w of state.widgets) {
      const e = shellOf(w.id);
      if (!e || e.hidden || !(w.pos[0] < L.rows)) continue;
      const [r0, r1] = spans.get(w.id) || [w.pos[0], w.pos[0]];
      for (let r = r0; r <= r1; r++) occ[r] = true;
      if (r0 === r1) rowH[r0] = Math.max(rowH[r0], e.offsetHeight);
      else multi.push([r0, r1, e.offsetHeight]);
    }
    for (let r = 0; r < L.rows; r++) {
      rowH[r] = Math.max(rowH[r], (occ[r] ? 6 : 4) * emPx * rh);
    }
    const gapY = parseFloat(cs.rowGap) || 0;
    for (const [r0, r1, hPx] of multi) {
      const spanCount = r1 - r0 + 1;
      const need = Math.max(0, hPx - gapY * (spanCount - 1));
      let curSum = 0;
      for (let r = r0; r <= r1; r++) curSum += rowH[r];
      if (need > curSum) {
        const extra = (need - curSum) / spanCount;
        for (let r = r0; r <= r1; r++) rowH[r] += extra;
      }
    }
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const content = rowH.reduce((a, b) => a + b, 0) + gapY * Math.max(0, L.rows - 1);
    const avail = document.documentElement.clientHeight - padY;
    const baseNatural = content / (cur * scale); // content height at --fit = 1 and --scale = 1
    const target = baseNatural > 0 ? Math.min(1, Math.max(0.18, avail / baseNatural)) : 1;
    if (Math.abs(target - cur) < 0.004) break;
    stage.style.setProperty("--fit", target.toFixed(4));
  }
  fitZoom();
}
if (document.fonts?.ready) document.fonts.ready.then(scheduleFit);

function freeCell() {
  const L = S().layout, taken = new Set();
  for (const [, [r0, r1, c0, c1]] of spanMap(state.widgets, L)) {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) taken.add(r + "," + c);
  }
  for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) if (!taken.has(r + "," + c)) return [r, c];
  return null;
}
function resetLayout() {
  state.settings.layout = DEFAULT_SETTINGS().layout;
  const L = S().layout;
  L.rows = Math.min(MAX_ROWS, Math.max(4, state.widgets.length));
  state.widgets.forEach((w, i) => { w.pos = [i, 0]; w.size = [1, 1]; w.align = { h: "center", v: "center", t: "center" }; });
  packWidgets(state.widgets, L);
  commitAll();
}

// ---- widgets: arranged and configured from the Settings panel (Layout and Widgets sections) -------------
let selected = null, wblock = null;
function occupant(r, c) {
  const spans = spanMap(state.widgets, S().layout);
  return state.widgets.find((w) => {
    const [r0, r1, c0, c1] = spans.get(w.id) || [w.pos[0], w.pos[0], w.pos[1], w.pos[1]];
    return r >= r0 && r <= r1 && c >= c0 && c <= c1;
  });
}
function clickCell(id, r, c) {
  const w = widgetById(id);
  if (!w) return;
  const [r0, c0] = w.pos, [rs, cs] = w.size || [1, 1];
  const r1 = r0 + rs - 1, c1 = c0 + cs - 1;
  // Inside own box: shrink from the clicked edge
  if (r >= r0 && r <= r1 && c >= c0 && c <= c1) {
    if (rs === 1 && cs === 1) return;
    if (r === r1 && rs > 1) w.size[0]--;
    else if (c === c1 && cs > 1) w.size[1]--;
    else if (r === r0 && rs > 1) { w.pos[0]++; w.size[0]--; }
    else if (c === c0 && cs > 1) { w.pos[1]++; w.size[1]--; }
    else if (rs > 1) w.size[0] = r - r0 + 1;
    else if (cs > 1) w.size[1] = c - c0 + 1;
    return;
  }
  // Empty cell adjacent to own box: grow bounding rectangle if all new cells are free
  if (r >= r0 - 1 && r <= r1 + 1 && c >= c0 - 1 && c <= c1 + 1) {
    const nr0 = Math.min(r0, r), nr1 = Math.max(r1, r);
    const nc0 = Math.min(c0, c), nc1 = Math.max(c1, c);
    let clear = true;
    for (let rr = nr0; rr <= nr1 && clear; rr++) {
      for (let cc = nc0; cc <= nc1 && clear; cc++) {
        const occ = occupant(rr, cc);
        if (occ && occ !== w) clear = false;
      }
    }
    if (clear) {
      w.pos = [nr0, nc0];
      w.size = [nr1 - nr0 + 1, nc1 - nc0 + 1];
      return;
    }
  }
  // Otherwise move or swap to (r, c)
  const old = [...w.pos], other = occupant(r, c);
  if (other && other !== w) { other.pos = old; other.size = [1, 1]; }
  w.pos = [r, c];
  w.size = [1, 1];
}
function widgetLabel(w) {
  const n = widgetsOf(w.type).indexOf(w) + 1;
  const extra = w.type === "time" && w.opts.tz ? " · " + (w.opts.region || w.opts.tz)
    : w.type === "weather" && w.opts.city.trim() ? " · " + w.opts.city.trim()
    : w.type === "links" ? " · " + w.items.length + " tiles" : "";
  return SHORT[w.type] + " " + n + extra;
}
function addWidget(type) {
  if (state.widgets.length >= MAX_WIDGETS) return toast("That is the maximum number of widgets.");
  const L = S().layout;
  let p = freeCell();
  if (!p && L.rows < MAX_ROWS) { L.rows++; p = freeCell(); }
  if (!p) return toast("No room left — add a row or a column in Layout first.");
  const w = { id: uid(), type, pos: p, size: [1, 1], greet: false, align: { h: "center", v: "center", t: "center" }, opts: defaultOpts(type) };
  if (type === "links") w.items = [];
  state.widgets.push(w);
  selected = w.id;
  renderWidgets();
  tick(); // fills clocks, greeting overlays and the calendar immediately
  buildSettings(); // the Rows range may have changed
  saveSoon();
}
function removeWidget(id) {
  const idx = state.widgets.findIndex((w) => w.id === id);
  if (idx < 0) return;
  const label = widgetLabel(state.widgets[idx]); // before it leaves the list, or the number reads 0
  const [gone] = state.widgets.splice(idx, 1);
  selected = null;
  renderWidgets();
  refreshWidgets();
  save();
  toast(`Removed ${label}`, () => {
    state.widgets.splice(Math.min(idx, state.widgets.length), 0, gone);
    packWidgets(state.widgets, S().layout);
    selected = gone.id;
    renderWidgets();
    refreshWidgets();
  });
}
function refreshWidgets() {
  packWidgets(state.widgets, S().layout);
  applyVisibility(); // a link collection counts as visible only when it has tiles (or while arranging)
  applyLayout();
  renderOverlays();
  renderWidgetsBlock();
  tick();
  loadAllWeather();
  saveSoon();
}

// While the Layout or Widgets section is open, each widget gets a dashed outline you can click to select it.
function renderOverlays() {
  const box = $("#overlays");
  box.replaceChildren();
  if (!layoutEdit) return;
  state.widgets.forEach((w, i) => {
    const b = h("button", "overlay" + (w.id === selected ? " selected" : ""), widgetLabel(w));
    b.type = "button";
    b.style.gridArea = "a" + i;
    b.addEventListener("click", () => {
      if (selected === w.id) selectWidget(null, false);
      else selectWidget(w.id, true);
    });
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
  const sec = $$("#setBody details.sec").find((d) => d.firstChild.textContent === "Widgets");
  if (sec) sec.open = true;
  $(".wcard.open", wblock)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
// layoutEdit = the panel is open on a section that is about arranging widgets
function syncLayoutEdit() {
  const want = panel.classList.contains("open") &&
    $$("#setBody details.sec[open]").some((d) => ["Layout", "Widgets"].includes(d.firstChild.textContent));
  if (want !== layoutEdit) {
    layoutEdit = want;
    document.body.classList.toggle("layout-edit", want);
    applyVisibility();
    applyLayout();
    renderOverlays();
  }
  fitZoom();
}

// While arranging, the whole page frame is scaled down to sit in the space left of the panel, so every row
// is visible at once. Only a transform changes (no layout work); the frame keeps its real size, so what you
// see is the page exactly as it will look, just smaller. A ResizeObserver re-fits when rows or content change.
function fitZoom() {
  const on = layoutEdit;
  document.body.classList.toggle("fit", on);
  if (!on) { for (const p of ["--zs", "--zx", "--zy"]) stage.style.removeProperty(p); return; }
  const pad = 28, aw = innerWidth - panel.offsetWidth - pad * 2, ah = innerHeight - pad * 2;
  const W = stage.offsetWidth, H = stage.offsetHeight;
  const s = Math.max(0.2, Math.min(1, aw / W, ah / H));
  document.documentElement.scrollTop = 0;
  stage.style.setProperty("--zs", s.toFixed(4));
  stage.style.setProperty("--zx", (pad + (aw - W * s) / 2 - stage.offsetLeft).toFixed(1) + "px");
  stage.style.setProperty("--zy", (pad + (ah - H * s) / 2 - stage.offsetTop).toFixed(1) + "px");
}
new ResizeObserver(fitZoom).observe(stage); // content-box size ignores transforms, so this cannot feed back on itself
addEventListener("resize", fitZoom);
addEventListener("resize", scheduleFit);

function widgetCard(w) {
  const L = S().layout, open = w.id === selected, card = h("div", "wcard" + (open ? " open" : ""));
  const head = h("button", "whead", widgetLabel(w));
  head.type = "button";
  head.title = widgetLabel(w);
  head.setAttribute("aria-expanded", String(open));
  head.addEventListener("click", () => { selected = open ? null : w.id; renderOverlays(); renderWidgetsBlock(); });
  card.append(head);
  if (!open) return card;

  const btn = (label, on, fn, cls = "") => {
    const b = h("button", "btn cell " + cls + (on ? " on" : ""), label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  };
  const group = (title, cls, kids) => { const d = h("div"); d.append(h("h3", "", title)); const g = h("div", "cells " + cls); g.append(...kids); d.append(g); return d; };
  const field = (text, ph, val, on) => {
    const l = h("label", "wfield"), i = h("input");
    i.type = "text"; i.placeholder = ph; i.value = val; i.autocomplete = "off"; i.spellcheck = false;
    i.addEventListener("change", () => on(i));
    l.append(h("span", "", text), i);
    return l;
  };
  const act = (label, fn, cls = "") => { const b = h("button", "btn " + cls, label); b.type = "button"; b.addEventListener("click", fn); return b; };
  const a = w.align, body = h("div", "wbody");

  // options that belong to this one widget
  if (w.type === "time") {
    body.append(
      field("Label (optional)", "e.g. Istanbul", w.opts.region, (i) => { w.opts.region = i.value.trim().slice(0, 40); saveSoon(); tick(); renderWidgetsBlock(); renderOverlays(); }),
      field("Time zone (empty = default from Clock & date)", "Europe/Istanbul or UTC+3", w.opts.tz, (i) => { w.opts.tz = fixTz("")(i.value); saveSoon(); tick(); renderWidgetsBlock(); renderOverlays(); }),
    );
  } else if (w.type === "weather") {
    body.append(field("City (empty = default from Weather)", "e.g. Izmir", w.opts.city, (i) => { w.opts.city = i.value.trim().slice(0, 80); saveSoon(); loadWeather(w, true); renderWidgetsBlock(); renderOverlays(); }));
  } else if (w.type === "calendar") {
    const sel = h("label", "wfield"), s = h("select");
    for (const [v, t] of [["auto", "Language default"], ["mon", "Monday"], ["sun", "Sunday"]]) { const o = h("option", "", t); o.value = v; s.append(o); }
    s.value = w.opts.weekStart;
    s.addEventListener("change", () => { w.opts.weekStart = s.value; renderCalendar(w); scheduleFit(); saveSoon(); });
    sel.append(h("span", "", "Week starts on"), s);
    const wl = h("label", "wcheck"), wi = h("input");
    wi.type = "checkbox"; wi.checked = w.opts.weekNums;
    wi.addEventListener("change", () => { w.opts.weekNums = wi.checked; renderCalendar(w); scheduleFit(); saveSoon(); });
    wl.append(wi, document.createTextNode("Show week numbers"));
    body.append(sel, wl, h("p", "note", "Weekday and month names follow the Clock & date language."));
  } else if (w.type === "links") {
    const row = h("div", "wactions");
    row.append(
      act("Add link…", () => { lastLinksId = w.id; openEditor(null, "link", w); }),
      act("Add group…", () => { lastLinksId = w.id; openEditor(null, "group", w); }),
      act("Edit tiles on the page", () => { lastLinksId = w.id; closeSettings(); setEditing(true); }),
    );
    body.append(row, h("p", "note", "This collection has its own tiles; drag tiles between collections while editing."));
  } else {
    body.append(h("p", "note", "Your name, language and custom greetings are in the Greeting section."));
  }

  // greeting overlay: share this cell instead of using a row of its own
  if (w.type !== "greeting") {
    const gl = h("label", "wcheck"), gi = h("input");
    gi.type = "checkbox"; gi.checked = !!w.greet;
    gi.addEventListener("change", () => { w.greet = gi.checked; refreshWidgets(); });
    gl.append(gi, document.createTextNode("Show greeting here (uses the Greeting settings)"));
    body.append(gl);
  }

  // where it sits
  const posCells = [];
  for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) {
    const occ = occupant(r, c);
    posCells.push(btn(occ ? CELL[occ.type] : "", occ === w, () => { clickCell(w.id, r, c); refreshWidgets(); }, occ && occ !== w ? "other" : ""));
  }
  const posGrid = group("Position (click adjacent to grow, inside to shrink)", "", posCells);
  posGrid.lastChild.style.gridTemplateColumns = `repeat(${L.cols}, 1fr)`;
  const boxCells = [];
  for (const v of A) for (const hh of A) boxCells.push(btn("", a.h === hh && a.v === v, () => { a.h = hh; a.v = v; refreshWidgets(); }));
  body.append(
    posGrid,
    group("Align box", "three", boxCells),
    group("Align text", "three", ["left", "center", "right"].map((t) => btn(t[0].toUpperCase() + t.slice(1), a.t === t, () => { a.t = t; refreshWidgets(); }))),
    act("Remove this widget", () => removeWidget(w.id), "danger"),
  );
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
  wblock.replaceChildren(add, ...(state.widgets.length ? state.widgets.map(widgetCard) : [h("p", "note", "No widgets yet. Add one above.")]));
}

// ---- clock, date, greeting ---------------------------------------------------------------------------
let clockTimer = 0;
// Intl formatters are costly to construct and the clocks ask for the same ones every second: cache them.
const dtfCache = new Map();
const dtf = (loc, o) => {
  const k = loc + "|" + JSON.stringify(o);
  let f = dtfCache.get(k);
  if (!f) dtfCache.set(k, f = new Intl.DateTimeFormat(loc, o));
  return f;
};
// Resolve a zone to something Intl can format: an IANA name as is, a fixed offset as UTC on a shifted instant.
function inZone(now, tz) {
  const off = tz && tz !== "auto" ? parseOffset(tz) : null;
  if (off) return { date: new Date(now.getTime() + off.min * 60000), zone: "UTC" };
  if (tz && tz !== "auto" && tzOk(tz)) return { date: now, zone: tz };
  return { date: now, zone: undefined };
}
// A Date whose local getters read the wall-clock time of `tz` (what strftime-style tokens need).
// The zone's numeric fields come from formatToParts (no locale-string parsing). The date is built at noon, which
// never falls into the local DST gap, and getHours() is overridden with the zone's real hour for the greeting.
const zoned = (now, tz) => {
  const z = inZone(now, tz);
  if (!z.zone) return now;
  const p = {};
  for (const x of dtf("en-US", { timeZone: z.zone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" }).formatToParts(z.date)) p[x.type] = +x.value;
  const d = new Date(p.year, p.month - 1, p.day, 12);
  d.setFullYear(p.year); // years 0-99 would otherwise be read as 1900-1999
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
    period: parts.find((p) => p.type === "dayPeriod")?.value || "",
  };
}
// Custom date tokens, a subset of strftime as in Bonjourr
const p2 = (n) => String(n).padStart(2, "0");
const dloc = (d, o) => d.toLocaleDateString(localeOf("clock"), o);
const TOKENS = {
  a: (d) => dloc(d, { weekday: "short" }), A: (d) => dloc(d, { weekday: "long" }),
  w: (d) => d.getDay(), u: (d) => d.getDay() || 7,
  d: (d) => p2(d.getDate()), e: (d) => d.getDate(),
  o: (d) => { const n = d.getDate(); return [11, 12, 13].includes(n % 100) ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"; },
  j: (d) => String(Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5)).padStart(3, "0"),
  V: (d) => p2(isoWeek(d)),
  b: (d) => dloc(d, { month: "short" }), B: (d) => dloc(d, { month: "long" }),
  m: (d) => p2(d.getMonth() + 1), y: (d) => p2(d.getFullYear() % 100), Y: (d) => d.getFullYear(),
};
function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}
const strftime = (d, f) => f.replace(/%([a-zA-Z%])/g, (m, t) => (t === "%" ? "%" : TOKENS[t] ? String(TOKENS[t](d)) : m));
function dateText(now, tz) {
  const d = S().date, z = inZone(now, tz), loc = localeOf("clock");
  const f = (o) => dtf(loc, z.zone ? { ...o, timeZone: z.zone } : o).format(z.date);
  const wd = f({ weekday: "long" }), day = f({ day: "numeric" }), m = f({ month: "long" });
  switch (d.format) {
    case "eu": return `${wd} ${day} ${m}`;
    case "us": return `${wd}, ${m} ${day}`;
    case "cn": return `${m} ${day} ${wd}`;
    case "custom": return strftime(zoned(now, tz), d.custom || "%A, %B %e");
    default: return f({ weekday: "long", month: "long", day: "numeric" });
  }
}
const SWEET = Math.random() > 0.8; // 1 in 5 page loads says "Sweet dreams" at night, like Bonjourr
function greetingText(hr) {
  const g = S().greeting;
  const p = hr < 3 ? "evening" : hr < 5 ? "night" : hr < 12 ? "morning" : hr < 18 ? "afternoon" : "evening";
  const custom = g.custom && g.texts[p];
  if (custom) return custom.replaceAll("$name", g.name).replace(/[\s,]+$/, "");
  const t = tr(localeOf("greeting")).g;
  const base = { morning: t[0], afternoon: t[1], evening: t[2], night: SWEET ? t[4] : t[3] }[p];
  return g.name ? `${base}, ${g.name}` : base;
}
function clockList(w) {
  const c = S().clock;
  if (w.opts.tz) return [{ region: w.opts.region || w.opts.tz, tz: w.opts.tz }];
  const list = c.world ? S().world.filter((x) => x.tz).map((x) => ({ region: x.region, tz: x.tz })) : [];
  if (!list.length) list.push({ region: "", tz: c.tz });
  return list;
}
// Clock text is drawn as one fixed-width cell per glyph, so the box never changes size when digits change,
// whatever the font (not every font ships `tnum`, and the serif/fallback fonts often do not).
// Only cells whose character changed are touched; --nd / --ns reserve the width of a full "HH:MM[:SS]" so a
// 12-hour "9:05" (one digit fewer) does not resize the widget either.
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
  const times = widgetsOf("time");
  for (const w of times) {
    const shell = shellOf(w.id);
    if (!shell) continue;
    const list = clockList(w), box = $(".clocks", shell), sig = JSON.stringify(list);
    if (box.dataset.sig !== sig) { // rebuild only when the set of clocks changes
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
      const { region, tz } = list[i], t = $(".clock", k), d = $(".date", k), r = $(".region", k);
      r.textContent = region; r.hidden = !region;
      t.hidden = !c.show; d.hidden = !s.date.show;
      if (c.show) {
        const p = clockParts(now, tz);
        setClockText($(".ct", t), p.text, c.seconds);
        $(".cp", t).textContent = c.hour12 && c.ampm ? p.period : "";
      }
      if (s.date.show) d.textContent = dateText(now, tz);
    });
  }
  // greeting: standalone widgets plus overlays riding inside other widgets' cells
  const g = s.greeting;
  const overlays = state.widgets.filter((w) => w.greet && w.type !== "greeting");
  if (g.show || overlays.length) {
    const drive = times.length ? clockList(times[0])[0].tz : c.tz;
    const driveHr = zoned(now, drive).getHours();
    if (g.show) for (const w of widgetsOf("greeting")) {
      const e = shellOf(w.id);
      if (!e) continue;
      const el = $(".greet", e), text = greetingText(driveHr);
      if (el.textContent !== text) { el.textContent = text; scheduleFit(); }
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
  // calendar: re-render when the day rolls over (initial render happens here too)
  const todayKey = now.toDateString();
  for (const w of widgetsOf("calendar")) {
    const box = $(".cal", shellOf(w.id) || document.createElement("i"));
    if (box && box.dataset.day !== todayKey) { renderCalendar(w); scheduleFit(); }
  }
  const wait = c.show && c.seconds ? 1000 - now.getMilliseconds() + 20 : 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50;
  clockTimer = setTimeout(tick, wait);
}

// ---- calendar -----------------------------------------------------------------------------------------
const calView = new Map(); // widget id -> {y, m}; absent = the current month
function weekStartOf(w) {
  if (w.opts.weekStart === "mon") return 1;
  if (w.opts.weekStart === "sun") return 0;
  try {
    const wi = new Intl.Locale(localeOf("clock")).getWeekInfo?.();
    if (wi) return wi.firstDay % 7; // 1 = Monday … 7 = Sunday -> 0
  } catch { /* fall through */ }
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
    const ref = new Date(2024, 0, 7 + ((ws + i) % 7)); // 7 Jan 2024 was a Sunday
    grid.append(h("span", "cal-dow", dowFmt.format(ref)));
  }
  const todayKey = now.toDateString();
  const thuOffset = (4 - ws + 7) % 7; // the Thursday of each row defines its ISO week
  for (let i = 0; i < weeks * 7; i++) {
    if (w.opts.weekNums && i % 7 === 0) {
      const th = new Date(start); th.setDate(start.getDate() + i + thuOffset);
      grid.append(h("span", "cal-wn", String(isoWeek(th))));
    }
    const d = new Date(start); d.setDate(start.getDate() + i);
    const cls = "cal-d" + (d.getMonth() !== view.m ? " out" : "") + ((d.getDay() === 0 || d.getDay() === 6) ? " wknd" : "") + (d.toDateString() === todayKey ? " today" : "");
    grid.append(h("span", cls, String(d.getDate())));
  }
  box.replaceChildren(head, grid);
  scheduleFit();
}
const renderAllCalendars = () => { for (const w of widgetsOf("calendar")) renderCalendar(w); };

// ---- weather (Open-Meteo: no key; results cached for 30 minutes, per city/unit/language) --------------
const wSeq = new Map();
const temp = (v) => Math.round(v) + "°" + (S().weather.symbol ? (S().weather.unit === "imperial" ? "F" : "C") : "");
function effectiveWeather(w) {
  const g = S().weather;
  const city = w.opts.city.trim();
  return { ...g, mode: city ? "city" : g.mode, city: city || g.city };
}
async function geocode(name, lang) {
  const u = new URL("https://geocoding-api.open-meteo.com/v1/search");
  u.searchParams.set("name", name);
  u.searchParams.set("count", "1");
  u.searchParams.set("language", lang); // explicit choice, English by default — never the browser language
  const r = await fetch(u, { signal: AbortSignal.timeout(10000) }); // never hang on a dead connection
  if (!r.ok) throw new Error("geocoding " + r.status);
  const hit = (await r.json()).results?.[0];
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
  const r = await fetch(u, { signal: AbortSignal.timeout(10000) }); // never hang on a dead connection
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
  if (!shell) return;
  const main = $(".w-main", shell);
  if (!main) return;
  const p = h("p", "w-msg", text + (action ? " " : ""));
  if (action) { const b = h("button", "", action); b.type = "button"; b.addEventListener("click", openSettings); p.append(b); }
  main.replaceChildren(p);
  scheduleFit();
}
function renderWeather(w, d) {
  const shell = shellOf(w.id);
  if (!shell) return;
  const main = $(".w-main", shell);
  if (!main) return;
  const cfg = effectiveWeather(w), loc = localeOf("weather"), t = tr(loc);
  const [key, icon] = wmo(d.now.code, d.now.day);
  const now = h("div", "w-now");
  now.append(svgIcon(icon), h("span", "w-temp", temp(d.now.temp)));
  const bits = [t.w[key] || t.w.cloudy];
  if (cfg.feels) bits.push(t.feels + " " + temp(d.now.feels), `${t.hi} ${temp(d.daily[0].max)} · ${t.lo} ${temp(d.daily[0].min)}`);
  if (d.place) bits.push(d.place);
  const desc = h("div", "w-desc", bits.join(" · "));
  desc.dir = "auto";
  const kids = [now, desc];
  if (cfg.forecast) {
    const fc = h("div", "w-forecast");
    const dayFmt = dtf(loc, { weekday: "short" });
    for (const day of d.daily.slice(1, 4)) {
      const cell = h("div", "w-day");
      cell.append(h("span", "", dayFmt.format(new Date(day.date + "T12:00"))), svgIcon(wmo(day.code)[1]), h("span", "", `${temp(day.max)} / ${temp(day.min)}`));
      fc.append(cell);
    }
    kids.push(fc);
  }
  main.replaceChildren(...kids);
  scheduleFit();
}
function pruneCache() {
  const entries = Object.entries(wCache).filter(([, d]) => d && d.now && Date.now() - d.t < 6 * 3600e3);
  entries.sort((a, b) => b[1].t - a[1].t);
  wCache = Object.fromEntries(entries.slice(0, 12));
}
async function loadWeather(w, force = false) {
  if (!S().weather.show || !shellOf(w.id)) return;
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
    console.warn("[newtab-links] weather:", err);
    if (seq === wSeq.get(w.id) && !cached) weatherMessage(w, cfg.mode === "geo" ? "Location is blocked or unavailable." : "Weather unavailable.", "Check Settings");
  }
}
const loadAllWeather = (force = false) => { for (const w of widgetsOf("weather")) loadWeather(w, force); };

// ---- quick links: one collection per links widget -----------------------------------------------------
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
  const rm = h("button", "rm", "×"); // shown in edit mode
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
  ul.replaceChildren(...w.items.map((it) => tile(it, w)));
  if (editing) ul.append(addTile("link", w), addTile("group", w));
  scheduleFit();
}
const renderAllGrids = () => { for (const w of widgetsOf("links")) renderGrid(w); };
function setEditing(on) {
  editing = on;
  document.body.classList.toggle("editing", editing);
  $("#btnEdit").setAttribute("aria-pressed", String(editing));
  $("#btnEdit").hidden = !editing;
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
  // keyboard users: hand focus back to the group tile that opened the menu
  const tile = popupFor && popup.contains(document.activeElement) ? $(`li.outer[data-id="${CSS.escape(popupFor)}"] .tile`) : null;
  popup.hidden = true; popup.replaceChildren(); popupFor = null; popupWidget = null;
  tile?.focus();
}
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
function togglePopup(item, li, w) {
  if (popupFor === item.id) return closePopup();
  popup.replaceChildren(...item.entries.map(entryNode));
  popup.hidden = false;
  popupFor = item.id; popupWidget = w.id;
  const r = li.getBoundingClientRect(), pw = popup.offsetWidth, ph = popup.offsetHeight;
  const below = innerHeight - r.bottom - 12 >= ph;
  popup.style.left = Math.max(8, Math.min(r.left + r.width / 2 - pw / 2, innerWidth - pw - 8)) + "px";
  popup.style.top = (below ? r.bottom + 6 : Math.max(8, r.top - ph - 6)) + "px";
  popup.querySelector("a")?.focus();
}
document.addEventListener("click", (e) => { if (!popup.hidden && !popup.contains(e.target)) closePopup(); });
addEventListener("resize", closePopup);
addEventListener("scroll", closePopup, { passive: true });

// Drag to reorder within a collection, or to move a tile into another collection.
let drag = null; // {id, from: widgetId}
function attachGridEvents(ul, widgetId) {
  ul.addEventListener("dragstart", (e) => {
    const li = e.target.closest?.("li");
    if (!li || !editing || !li.dataset.id) return;
    drag = { id: li.dataset.id, from: widgetId };
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", li.dataset.id);
    li.classList.add("dragging");
  });
  ul.addEventListener("dragover", (e) => { if (drag) e.preventDefault(); });
  ul.addEventListener("drop", async (e) => {
    e.preventDefault();
    if (!drag) return;
    const from = widgetById(drag.from), to = widgetById(widgetId);
    if (!from || !to) return;
    const fi = from.items.findIndex((i) => i.id === drag.id);
    if (fi < 0) return;
    const li = e.target.closest?.("li");
    let ti = li && li.dataset.id ? to.items.findIndex((i) => i.id === li.dataset.id) : to.items.length;
    if (ti < 0) ti = to.items.length;
    if (from === to && fi === ti) return;
    const [item] = from.items.splice(fi, 1);
    if (from === to && fi < ti) ti--;
    to.items.splice(ti, 0, item);
    drag = null;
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
    showCtx(e.clientX, e.clientY, [["Edit…", () => openEditor(item, null, w)], [item.type === "link" ? "Delete link" : "Delete group", () => removeItem(item, w), true]]);
  });
}

// ---- link editor ---------------------------------------------------------------------------------------
const editor = $("#editor");
let editTarget = null, editType = "link", editWidget = null;
function activeLinksWidget() {
  return widgetById(lastLinksId) || widgetsOf("links")[0] || null;
}
function ensureLinksWidget() {
  let w = activeLinksWidget();
  if (!w) {
    const L = S().layout;
    let p = freeCell();
    if (!p && L.rows < MAX_ROWS) { L.rows++; p = freeCell(); }
    if (!p) return null;
    w = { id: uid(), type: "links", pos: p, size: [1, 1], greet: false, align: { h: "center", v: "center", t: "center" }, opts: {}, items: [] };
    state.widgets.push(w);
    renderWidgets();
    saveSoon();
  }
  if (!S().links.show) { S().links.show = true; applyVisibility(); applyLayout(); saveSoon(); }
  return w;
}
function openEditor(item, type, w) {
  editTarget = item || null;
  editWidget = w || activeLinksWidget();
  editType = item ? item.type : (type || "link");
  $("#edTitle").textContent = (item ? "Edit " : "Add ") + (editType === "link" ? "link" : "menu group");
  $("#edName").value = item?.title || "";
  $("#edUrl").value = item?.url || "";
  $("#edEntries").value = item?.entries ? stringifyEntries(item.entries) : "";
  $("#edUrlRow").hidden = editType !== "link";
  $("#edEntriesRow").hidden = $("#edHint").hidden = editType !== "group";
  $("#edDelete").hidden = !item;
  $("#edError").hidden = true;
  editor.showModal();
  $("#edName").focus();
}
$("#editForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = $("#edName").value.trim();
  const fail = (msg) => { $("#edError").textContent = msg; $("#edError").hidden = false; };
  const w = editWidget || ensureLinksWidget();
  if (!w) return fail("No room on the grid — add a row in Settings → Layout first.");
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
  if (editTarget) Object.assign(editTarget, rec); else w.items.push({ id: uid(), ...rec });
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
// Removal is immediate with an Undo toast (no confirm() dialog to get blocked or ignored).
let toastTimer = 0;
const hideToast = () => { $("#toast").hidden = true; };
function toast(msg, undo) {
  const t = $("#toast");
  t.replaceChildren(h("span", "", msg));
  if (undo) {
    const b = h("button", "btn", "Undo");
    b.type = "button";
    b.addEventListener("click", async () => { undo(); hideToast(); await save(); renderWidgets(); tick(); });
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 7000);
}
async function removeItem(item, w) {
  if (!w) return;
  const idx = w.items.indexOf(item);
  if (idx < 0) return;
  w.items.splice(idx, 1);
  await save();
  renderGrid(w);
  applyVisibility();
  applyLayout();
  toast(`Removed “${item.title || (item.url ? hostOf(item.url) : "menu")}”`, () => w.items.splice(Math.min(idx, w.items.length), 0, item));
}
async function removeEntry(item, idx, w) {
  const [gone] = item.entries.splice(idx, 1);
  await save();
  renderGrid(w);
  toast(`Removed “${gone.title || hostOf(gone.url)}” from ${item.title}`, () => item.entries.splice(Math.min(idx, item.entries.length), 0, gone));
}
// Right-click menu on entries inside an open group.
const ctx = $("#ctx");
const hideCtx = () => { ctx.hidden = true; ctx.replaceChildren(); };
function showCtx(x, y, entries) {
  ctx.replaceChildren(...entries.map(([label, fn, danger]) => {
    const b = h("button", "cmi" + (danger ? " danger" : ""), label);
    b.type = "button";
    b.setAttribute("role", "menuitem");
    b.addEventListener("click", () => { hideCtx(); fn(); });
    return b;
  }));
  ctx.hidden = false;
  ctx.style.left = Math.max(8, Math.min(x, innerWidth - ctx.offsetWidth - 8)) + "px";
  ctx.style.top = Math.max(8, Math.min(y, innerHeight - ctx.offsetHeight - 8)) + "px";
  ctx.firstChild.focus();
}
document.addEventListener("pointerdown", (e) => { if (!ctx.hidden && !ctx.contains(e.target)) hideCtx(); });
addEventListener("blur", hideCtx);
popup.addEventListener("contextmenu", (e) => {
  const a = e.target.closest("a.plink"), w = widgetById(popupWidget);
  const item = w && w.items.find((i) => i.id === popupFor);
  if (!a || !item) return;
  e.preventDefault();
  const idx = [...popup.children].indexOf(a), links = item.entries.filter((x) => x.kind === "link").length;
  showCtx(e.clientX, e.clientY, [
    ["Edit group…", () => openEditor(item, null, w)],
    links > 1 ? ["Remove from group", () => removeEntry(item, idx, w), true] : ["Delete group", () => removeItem(item, w), true],
  ]);
});
$("#btnEdit").addEventListener("click", () => setEditing(!editing));

// ---- appearance ------------------------------------------------------------------------------------------
const customSheet = new CSSStyleSheet();
document.adoptedStyleSheets = [customSheet];
// A fresh MediaQueryList is read on every resolve: a list created at startup goes stale when the page sits in
// bfcache while something (e.g. a per-site prefers-color-scheme override in userChrome) flips the tab's scheme.
const darkMQ = () => matchMedia("(prefers-color-scheme: dark)");
const darkQuery = darkMQ();
function applyLook() {
  const l = S().look, root = document.documentElement;
  // Blur fix: resolve the theme here and write it explicitly, so restored (bfcache) pages
  // never keep a stale light-dark() resolution with a white glow on a dark backdrop.
  root.dataset.theme = l.theme === "auto" ? (darkMQ().matches ? "dark" : "light") : l.theme;
  root.dataset.font = l.font;
  const early = JSON.stringify({ theme: l.theme, bg: l.bg, color: l.color });
  if (early !== earlyJson) { earlyJson = early; try { localStorage.setItem(EARLY, early); } catch { /* storage blocked */ } }
  root.style.setProperty("--scale", String(l.scale / 100));
  root.style.setProperty("--greet-k", String(l.greetingSize / 100));
  root.style.setProperty("--weather-k", String(l.weatherSize / 100));
  root.style.setProperty("--cal-k", String(l.calendarSize / 100));
  root.style.setProperty("--links-k", String(l.linksSize / 100));
  if (l.accent) {
    const n = parseInt(l.accent.slice(1), 16), lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    root.style.setProperty("--accent", l.accent);
    root.style.setProperty("--accent-fg", lum > 0.6 ? "#1a1a1a" : "#ffffff");
  } else { root.style.removeProperty("--accent"); root.style.removeProperty("--accent-fg"); }
  const bg = $("#bg"), dim = $("#dim");
  document.body.style.backgroundColor = l.bg === "color" ? l.color : "";
  const src = l.bg === "image" ? bgUrl : l.bg === "link" ? l.bgLink : "";
  const img = !!src;
  bg.style.backgroundImage = img ? `url("${src}")` : "none";
  // Blur fix: no permanent scale transform on a full-viewport fixed layer; only scale while blurring.
  bg.style.filter = img && l.blur ? `blur(${l.blur}px)` : "none";
  bg.style.transform = img && l.blur ? "scale(1.06)" : "none";
  dim.style.background = img ? `rgb(0 0 0 / ${l.dim / 100})` : "none";
  try { customSheet.replaceSync(l.css); } catch { customSheet.replaceSync(""); }
  scheduleFit();
}
// Re-resolve the scheme only; a full applyLook() is needed just when the resolved theme actually differs.
const syncTheme = () => {
  if (S().look.theme !== "auto") return;
  const want = darkMQ().matches ? "dark" : "light";
  if (document.documentElement.dataset.theme !== want) applyLook();
};
darkQuery.addEventListener("change", syncTheme);
// Back/forward restores never fire "change" for the scheme the page missed while frozen, so re-resolve then
// (twice: an override reset by the browser can land a moment after pageshow).
addEventListener("pageshow", () => { syncTheme(); setTimeout(syncTheme, 300); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) syncTheme(); });

// ---- settings panel ---------------------------------------------------------------------------------------
const panel = $("#settings"), rows = [];
const openSettings = () => { panel.inert = false; panel.classList.add("open"); syncLayoutEdit(); };
const closeSettings = () => { panel.classList.remove("open"); panel.inert = true; syncLayoutEdit(); };
$("#btnSettings").addEventListener("click", openSettings);
$("#btnSettingsClose").addEventListener("click", closeSettings);
function changed(path) {
  const head = path.split(".")[0];
  if (head === "layout") {
    if (path === "layout.cols") for (const w of state.widgets) w.pos[1] = Math.min(w.pos[1], S().layout.cols - 1);
    packWidgets(state.widgets, S().layout);
    renderOverlays();
    renderWidgetsBlock();
  }
  applyVisibility();
  if (head === "clock" || head === "date" || head === "greeting") tick();
  if (path.startsWith("clock.locale")) renderAllCalendars(); // calendar follows the clock language
  if (head === "weather") loadAllWeather(/\.(mode|city|unit|locale|localeCustom)$/.test(path)); // display toggles re-render from the cache
  // labels / radius are CSS-only (applyVisibility); only source and target need a rebuild
  if (path === "links.icons" || path === "links.newTab") renderAllGrids();
  if (head === "look") applyLook();
  applyLayout();
  updateVisibility();
}
function commit(it, v) {
  if (it.fix) v = it.fix(String(v));
  set(S(), it.k, v);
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
    for (const [v, t] of it.o) { const o = h("option", "", t); o.value = v; s.append(o); }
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
    l.firstChild.after(out); l.append(i); row.append(l);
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
    for (const [v, t] of it.o) {
      const b = h("button", "btn" + (v === cur ? " on" : ""), t);
      b.type = "button";
      b.addEventListener("click", () => { commit(it, v); for (const x of g.children) x.classList.toggle("on", x === b); });
      g.append(b);
    }
    row.append(g);
  } else if (it.t === "pair") {
    row.classList.add("pair");
    row.append(control(it.a), control(it.b));
  } else if (it.t === "button") {
    const b = h("button", "btn", it.l);
    b.type = "button";
    b.addEventListener("click", it.run);
    row.append(b);
  }
  return row;
}
function buildSettings() {
  const body = $("#setBody"), open = new Set([...body.querySelectorAll("details[open] > summary")].map((s) => s.textContent));
  body.replaceChildren();
  rows.length = 0;
  for (const sec of SCHEMA) {
    const d = h("details", "sec");
    d.open = open.has(sec.title);
    d.append(h("summary", "", sec.title));
    d.addEventListener("toggle", syncLayoutEdit);
    if (sec.custom) { wblock = h("div", "wblock"); d.append(wblock); renderWidgetsBlock(); }
    for (const it of sec.items) { const r = control(it); rows.push([it, r]); d.append(r); }
    body.append(d);
  }
  updateVisibility();
  syncLayoutEdit();
}
function updateVisibility() { for (const [it, row] of rows) row.hidden = !!it.if && !it.if(S()); }
$("#fileImage").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  const err = $("#setError");
  if (f.size > 8 * 1024 * 1024) { err.textContent = "That image is over 8 MB."; err.hidden = false; return; }
  err.hidden = true;
  const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(f); });
  await setBg(data);
  await browser.storage.local.set({ [IMG]: data });
  applyLook();
});
function exportData() {
  const a = h("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
  a.download = "newtab-links.json";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$("#fileImport").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    const parsed = JSON.parse(await f.text());
    if (!parsed || (!Array.isArray(parsed.items) && !Array.isArray(parsed.widgets))) throw new Error("no items");
    state = sanitize(parsed);
    $("#setError").hidden = true;
    await save();
    applyAll();
    buildSettings();
  } catch {
    $("#setError").textContent = "That file is not a valid export.";
    $("#setError").hidden = false;
  }
});
async function resetAll() {
  if (!confirm("Reset all settings and links?")) return;
  state = sanitize(null);
  await setBg("");
  wCache = {};
  calView.clear();
  await browser.storage.local.remove([IMG, WKEY]);
  await save();
  applyAll();
  buildSettings();
}

// ---- start ----------------------------------------------------------------------------------------------------
function applyAll() {
  applyLook();
  renderWidgets();
  tick();
  loadAllWeather();
}
document.addEventListener("pointerdown", (e) => { // click outside the panel closes it (Bonjourr does the same)
  if (panel.classList.contains("open") && !panel.contains(e.target) && !$("#toolbar").contains(e.target) && !e.target.closest(".overlay, #toast, #ctx") && !editor.open) closeSettings();
});
// Blur fix: returning from a followed link (often via bfcache) re-applies theme, clock and weather,
// flushing any stale raster/styles the browser kept for the page.
function wake() { syncTheme(); tick(); loadAllWeather(); scheduleFit(); }
document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
addEventListener("pageshow", (e) => { if (e.persisted) { renderWidgets(); } wake(); });
addEventListener("focus", wake);
addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || editor.open) return;
  if (!ctx.hidden) hideCtx();
  else if (!popup.hidden) closePopup();
  else if (panel.classList.contains("open")) closeSettings();
  else if (editing) setEditing(false);
});
browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes[KEY]) return;
  if (JSON.stringify(changes[KEY].newValue) === lastJson) return; // our own write
  state = sanitize(changes[KEY].newValue); // edited in another tab
  widgetSig = "";
  applyAll();
  buildSettings();
});
(async () => {
  const stored = await browser.storage.local.get([KEY, IMG, WKEY]);
  state = sanitize(stored[KEY]);
  await setBg(typeof stored[IMG] === "string" ? stored[IMG] : "");
  const c = stored[WKEY];
  wCache = c && typeof c === "object" ? (c.key && c.now ? { [c.key]: c } : c) : {}; // accept the old single-entry cache
  pruneCache();
  if (!stored[KEY]) await save(); else lastJson = JSON.stringify(state);
  applyAll();
  buildSettings();
  // wait (briefly) for the wallpaper so it never pops in after the widgets
  const L = S().look, src = L.bg === "image" ? bgUrl : L.bg === "link" ? L.bgLink : "";
  if (src) {
    try { const im = new Image(); im.src = src; await Promise.race([im.decode(), new Promise((r) => setTimeout(r, 800))]); }
    catch { /* broken link: show the page anyway */ }
  }
  requestAnimationFrame(() => { document.documentElement.dataset.ready = "1"; });
})();
