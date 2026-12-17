import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import './styles.css';
import { supabase, type SharedAppData } from './supabase';

type Recipe = {
  id: number;
  name: string;
  emoji: string;
  color: string;
  imageUrl?: string;
  time: string;
  tag: string;
  ingredients: [string, string][];
};
type Item = { name: string; done: boolean; qty?: string; cat?: string; auto?: boolean; key?: string };
type ModalMode = 'view' | 'edit' | 'new' | null;
type AppTheme = 'light' | 'dark' | 'draft';
const isPreview = import.meta.env.DEV;

const defaults: Recipe[] = [
  { id: 1, name: 'Zitronen-Ricotta-Pasta', emoji: '', color: '#b5c5e8', time: '25 min', tag: 'Vegetarisch', ingredients: [['Pasta', '300 g'], ['Ricotta', '150 g'], ['Zitrone', '1 Stück'], ['Babyspinat', '100 g'], ['Parmesan', '50 g']] },
  { id: 2, name: 'Crispy Tofu Bowl', emoji: '', color: '#ffb28f', time: '30 min', tag: 'Vegan', ingredients: [['Tofu', '250 g'], ['Jasminreis', '200 g'], ['Avocado', '1 Stück'], ['Gurke', '½ Stück'], ['Sojasauce', '2 EL']] },
  { id: 3, name: 'Ofen-Tomaten & Burrata', emoji: '', color: '#aec8fb', time: '35 min', tag: 'Vegetarisch', ingredients: [['Cherrytomaten', '400 g'], ['Burrata', '1 Stück'], ['Sauerteigbrot', '1 Laib'], ['Basilikum', '1 Bund']] },
  { id: 4, name: 'Grüne Shakshuka', emoji: '', color: '#eca9c4', time: '20 min', tag: 'Einfach', ingredients: [['Eier', '4 Stück'], ['Babyspinat', '150 g'], ['Erbsen', '100 g'], ['Feta', '100 g'], ['Brot', '1 Laib']] },
  { id: 5, name: 'Gnocchi aus der Pfanne', emoji: '', color: '#c9b99f', time: '20 min', tag: 'Comfort food', ingredients: [['Gnocchi', '500 g'], ['Butter', '60 g'], ['Salbei', '1 Bund'], ['Haselnüsse', '40 g']] },
  { id: 6, name: 'Bunte Mezze-Platte', emoji: '', color: '#b4b6c2', time: '15 min', tag: 'Zum Teilen', ingredients: [['Hummus', '200 g'], ['Fladenbrot', '2 Stück'], ['Gurke', '1 Stück'], ['Paprika', '2 Stück'], ['Oliven', '100 g']] },
];
const dayNames = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const monthShort = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
const colors = ['#b5c5e8', '#ffb28f', '#aec8fb', '#eca9c4', '#c9b99f', '#b4b6c2'];
const shoppingCategoryOrder = ['Obst & Gemüse', 'Kühlregal', 'Vorrat', 'Sonstiges'];
const BrandLogo = ({ loginIcon = false }: { loginIcon?: boolean }) => <span className="brand-lockup" aria-label="mealy"><span className={`brand-logo-symbol${loginIcon ? ' brand-logo-app-icon' : ''}`} aria-hidden="true"><img src={`${import.meta.env.BASE_URL}${loginIcon ? 'mealy-app-icon-cropped.png' : 'mealy-logo.png'}`} alt="" /></span><span className="brand-wordmark">mealy</span></span>;
const LoginConstellation = () => <svg className="login-constellation" viewBox="0 0 310 240" aria-hidden="true" focusable="false">
  <ellipse className="login-constellation-orbit login-constellation-orbit-one" cx="155" cy="119" rx="106" ry="66" />
  <ellipse className="login-constellation-orbit login-constellation-orbit-two" cx="155" cy="119" rx="70" ry="108" transform="rotate(-31 155 119)" />
  <circle className="login-constellation-halo" cx="155" cy="119" r="54" />
  <circle className="login-constellation-core" cx="155" cy="119" r="42" />
  <path className="login-constellation-bowl" d="M132 108h46c-2 22-11 32-23 32s-21-10-23-32Z" />
  <path className="login-constellation-bowl-line" d="M128 104h54M146 96h18" />
  <g className="login-constellation-token login-constellation-lemon"><circle cx="72" cy="86" r="19" /><path d="M68 76c8 2 12 8 12 15" /></g>
  <g className="login-constellation-token login-constellation-tomato"><circle cx="228" cy="64" r="18" /><path d="m228 47 4 7 8 1-6 5 1 8-7-4-7 4 1-8-6-5 8-1 2-7Z" /></g>
  <g className="login-constellation-token login-constellation-cart"><rect x="59" y="155" width="35" height="27" rx="9" /><path d="M65 162h24l-3 10H68l-3-14h-6M70 178h.01M84 178h.01" /></g>
  <g className="login-constellation-token login-constellation-leaf"><path d="M224 155c18-8 29-1 30 3-4 15-18 22-32 18-4-8-3-15 2-21Z" /><path d="m222 176 25-18" /></g>
  <circle className="login-constellation-spark login-constellation-spark-one" cx="111" cy="41" r="5" />
  <circle className="login-constellation-spark login-constellation-spark-two" cx="254" cy="121" r="4" />
  <path className="login-constellation-spark login-constellation-spark-three" d="m107 184 4 8 8 4-8 4-4 8-4-8-8-4 8-4 4-8Z" />
</svg>;
type ViewId = 'plan' | 'recipes' | 'shopping';
type RecipeLayout = 'list' | 'card';
const NavIcon = ({ view }: { view: ViewId }) => <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  {view === 'plan' && <><rect x="3.5" y="5.5" width="17" height="15" rx="2" /><path d="M7.5 3.5v4M16.5 3.5v4M3.5 9.5h17M7.5 13h.01M12 13h.01M16.5 13h.01M7.5 16.5h.01M12 16.5h.01" /></>}
  {view === 'recipes' && <><path d="M6 3.5v7M3.5 3.5v4a2.5 2.5 0 0 0 5 0v-4M6 10v10.5M13.5 3.5v17M13.5 3.5c2.8 2.4 3.8 5.6 3.1 8.5H13.5" /></>}
  {view === 'shopping' && <><path d="m3.5 6 1.5 1.5L7.5 5M10 6h10M3.5 12l1.5 1.5L7.5 11M10 12h10M3.5 18l1.5 1.5L7.5 17M10 18h10" /></>}
</svg>;
const RecipeLayoutIcon = ({ layout }: { layout: RecipeLayout }) => <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  {layout === 'list' && <><circle cx="5" cy="6" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="5" cy="18" r="1"/><path d="M9 6h10M9 12h10M9 18h10"/></>}
  {layout === 'card' && <><rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/></>}
</svg>;
const PencilIcon = () => <svg className="pencil-icon" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><rect x="5.5" y="10" width="24" height="24" rx="3.5" fill="none" stroke="currentColor" strokeWidth="3.2" /><path d="m19 21 13-13 4 4-13 13-5 1z" fill="currentColor" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /><path d="m29.5 7.5 4 4" stroke="#fff" strokeWidth="1.5" /></svg>;
const WeekActionIcon = ({ action }: { action: 'add' | 'remove' }) => <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={action === 'add' ? 'M12 5v14M5 12h14' : 'm7 7 10 10M17 7 7 17'} /></svg>;
const SearchIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.8" cy="10.8" r="5.8" /><path d="m15.2 15.2 4 4" /></svg>;
const ShareIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7.25 10v8.1a2.65 2.65 0 0 0 2.65 2.65h4.2a2.65 2.65 0 0 0 2.65-2.65V10" /><path d="M12 14.25V3.5M8.55 6.95 12 3.5l3.45 3.45" /></svg>;
const TrashIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.5 7.5h15M9.25 4.5h5.5M8 7.5l.7 11h6.6l.7-11M10 11v4.5M14 11v4.5" /></svg>;
const PhotoIcon = () => <svg className="camera-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>;
const DiceIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 3.5h13l2.5 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-12l2.5-4Z"/><path d="M3.5 7.5h17M10 5.5h4"/><circle cx="7.5" cy="16.5" r=".8" fill="currentColor"/><circle cx="12" cy="12" r=".8" fill="currentColor"/><circle cx="16.5" cy="9.5" r=".8" fill="currentColor"/><circle cx="16.5" cy="15.5" r=".8" fill="currentColor"/></svg>;
const EmptyShoppingIllustration = () => <svg className="shopping-empty-illustration" viewBox="0 0 240 164" aria-hidden="true" focusable="false">
  <ellipse className="shopping-empty-shadow" cx="120" cy="143" rx="74" ry="9" />
  <path className="shopping-empty-sprig" d="M51 113c-14-8-18-23-12-35 13 5 20 17 17 30M49 96c-8-5-15-4-21 2 7 7 15 8 23 4" />
  <circle className="shopping-empty-lemon" cx="68" cy="97" r="13" />
  <path className="shopping-empty-bag" d="M80 69h80l-7 68H87z" />
  <path className="shopping-empty-handle" d="M103 72V58a17 17 0 0 1 34 0v14" />
  <path className="shopping-empty-receipt" d="M129 38h34v54l-5-4-5 4-5-4-5 4-5-4-5 4z" />
  <path className="shopping-empty-receipt-lines" d="M138 54h16M138 64h16M138 74h10" />
  <path className="shopping-empty-bottle" d="M171 74h19l4 59h-27zM176 61h10v13h-10z" />
  <path className="shopping-empty-bowl" d="M96 100h42c-2 20-12 29-21 29s-19-9-21-29Z" />
  <path className="shopping-empty-bowl-line" d="M92 97h50" />
</svg>;
// Ab dieser Strecke löst das seitliche Ziehen einer Tageskachel die Aktion aus.
const DAY_SWIPE_TRIGGER = 96;
const scrambleCharacters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const HyperText = ({ text }: { text: string }) => {
  const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [displayedText, setDisplayedText] = useState(() => prefersReducedMotion() ? text : text.replace(/\S/g, () => scrambleCharacters[Math.floor(Math.random() * scrambleCharacters.length)]));
  useEffect(() => {
    if (prefersReducedMotion()) { setDisplayedText(text); return; }
    let frame = 0;
    const startedAt = performance.now();
    const animate = (now: number) => {
      const progress = Math.min((now - startedAt) / 700, 1);
      const revealedCharacters = Math.floor(text.length * progress);
      setDisplayedText([...text].map((character, index) => character === ' ' || index < revealedCharacters ? character : scrambleCharacters[Math.floor(Math.random() * scrambleCharacters.length)]).join(''));
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [text]);
  return <span className="hyper-text" aria-label={text}><span aria-hidden="true">{displayedText}</span></span>;
};
const initial = <T,>(key: string, fallback: T): T => {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback; }
  catch { return fallback; }
};
const dateText = (date: Date) => `${date.getDate()}. ${monthShort[date.getMonth()]}`;
const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const normalizeSearch = (value: string) => value.trim().toLocaleLowerCase('de-DE').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const categoryFor = (name: string) => {
  const n = name.toLocaleLowerCase('de-DE');
  if (/zitrone|spinat|avocado|gurke|tomat|basilikum|erbse|paprika|salbei/.test(n)) return 'Obst & Gemüse';
  if (/ricotta|tofu|burrata|feta|butter|parmesan|\beier?\b|hummus/.test(n)) return 'Kühlregal';
  if (/pasta|reis|brot|gnocchi|haselnuss|oliv|sojasauce/.test(n)) return 'Vorrat';
  return 'Sonstiges';
};
const mondayOf = (date: Date) => { const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate()); monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7); return monday; };
// ISO-8601: Die Woche mit dem ersten Donnerstag des Jahres ist KW 1.
const isoWeek = (date: Date) => {
  const thursday = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 3 - (date.getDay() + 6) % 7);
  const firstThursday = new Date(thursday.getFullYear(), 0, 4);
  return 1 + Math.round(((thursday.getTime() - firstThursday.getTime()) / 86400000 - 3 + (firstThursday.getDay() + 6) % 7) / 7);
};
const timeLevels = ['schnell', 'mittel', 'lang'] as const;
// Ältere Rezepte speichern Minuten („25 min“), neue eine Stufe.
const timeLevelOf = (time: string) => {
  const level = timeLevels.indexOf(time.toLocaleLowerCase('de-DE') as typeof timeLevels[number]);
  if (level >= 0) return level;
  const minutes = parseInt(time, 10) || 25;
  return minutes <= 20 ? 0 : minutes <= 35 ? 1 : 2;
};
const parseQuantity = (raw: string) => {
  const match = raw.trim().match(/^(\d+(?:[.,]\d+)?|[¼½¾])\s*(.*)$/);
  if (!match) return null;
  const amount = ({ '¼': 0.25, '½': 0.5, '¾': 0.75 } as Record<string, number>)[match[1]] ?? Number(match[1].replace(',', '.'));
  return { amount, unit: match[2].trim() };
};
const sameValue = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);
function mergeRecord<T extends Record<string, unknown>>(base: T | undefined, local: T | undefined, remote: T | undefined): T | undefined {
  if (sameValue(local, base)) return remote;
  if (sameValue(remote, base) || sameValue(local, remote)) return local;
  if (!local || !remote) return local;
  const merged: Record<string, unknown> = {};
  const keys = new Set([...Object.keys(base || {}), ...Object.keys(local), ...Object.keys(remote)]);
  for (const key of keys) {
    const b = base?.[key]; const l = local[key]; const r = remote[key];
    const chosen = sameValue(l, b) ? r : sameValue(r, b) || sameValue(l, r) ? l : l;
    if (chosen !== undefined) merged[key] = chosen;
  }
  return merged as T;
}
function mergeKeyedArrays<T extends Record<string, unknown>>(base: T[], local: T[], remote: T[], keyOf: (item: T, index: number) => string): T[] {
  const toMap = (items: T[]) => new Map(items.map((item, index) => [keyOf(item, index), item]));
  const b = toMap(base); const l = toMap(local); const r = toMap(remote);
  const keys = new Set([...r.keys(), ...l.keys(), ...b.keys()]);
  const result: T[] = [];
  for (const key of keys) {
    const value = mergeRecord(b.get(key), l.get(key), r.get(key));
    if (value) result.push(value);
  }
  return result;
}
function mergePlans(base: Record<string, number[]>, local: Record<string, number[]>, remote: Record<string, number[]>): Record<string, number[]> {
  const result: Record<string, number[]> = {};
  for (const date of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
    const b = base[date] || []; const l = local[date] || []; const r = remote[date] || [];
    const ids = new Set([...r, ...l, ...b]);
    const merged = [...ids].filter(id => l.includes(id) !== b.includes(id) ? l.includes(id) : r.includes(id));
    if (merged.length) result[date] = merged;
  }
  return result;
}
function mergeLockedDays(base: Record<string, true> = {}, local: Record<string, true> = {}, remote: Record<string, true> = {}): Record<string, true> {
  const result: Record<string, true> = {};
  for (const date of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
    const b = Boolean(base[date]); const l = Boolean(local[date]); const r = Boolean(remote[date]);
    const locked = l === b ? r : r === b || l === r ? l : l;
    if (locked) result[date] = true;
  }
  return result;
}
const toSharedData = (raw: unknown): SharedAppData => {
  const next = (raw || {}) as Partial<SharedAppData>;
  return { recipes: Array.isArray(next.recipes) ? next.recipes : defaults, plans: next.plans || {}, lockedDays: next.lockedDays || {}, items: Array.isArray(next.items) ? next.items : [], drugstoreItems: Array.isArray(next.drugstoreItems) ? next.drugstoreItems : [] };
};
function mergeSharedData(base: SharedAppData, local: SharedAppData, remote: SharedAppData): SharedAppData {
  return {
    recipes: mergeKeyedArrays(base.recipes as Record<string, unknown>[], local.recipes as Record<string, unknown>[], remote.recipes as Record<string, unknown>[], recipe => String(recipe.id)),
    plans: mergePlans(base.plans, local.plans, remote.plans),
    lockedDays: mergeLockedDays(base.lockedDays, local.lockedDays, remote.lockedDays),
    items: mergeKeyedArrays(base.items as unknown as Record<string, unknown>[], local.items as unknown as Record<string, unknown>[], remote.items as unknown as Record<string, unknown>[], (item, index) => String(item.key || `legacy:${item.name}:${index}`)) as unknown as Item[],
    drugstoreItems: mergeKeyedArrays(base.drugstoreItems, local.drugstoreItems, remote.drugstoreItems, (item, index) => String(item.key || `legacy:${item.name}:${index}`)),
  };
}

type ArcLayout = { center: { x: number; y: number }; items: { x: number; y: number }[] };
// Pinterest-artig: Einträge im Bogen um den Finger, der Bogen zeigt zur Displaymitte.
function arcLayout(anchor: { x: number; y: number }, count: number): ArcLayout {
  const margin = 44;
  const center = { x: Math.max(margin, Math.min(anchor.x, window.innerWidth - margin)), y: Math.max(margin, Math.min(anchor.y, window.innerHeight - margin)) };
  const towardX = window.innerWidth / 2 - center.x;
  const towardY = window.innerHeight / 2 - center.y;
  const facing = Math.hypot(towardX, towardY) < 40 ? -Math.PI / 2 : Math.atan2(towardY, towardX);
  // Wenige Einträge stehen weiter auseinander, sonst berühren sie sich.
  const step = (count >= 5 ? 26 : 44) * Math.PI / 180;
  const radius = 112;
  const items = Array.from({ length: count }, (_, index) => {
    const angle = facing + (index - (count - 1) / 2) * step;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });
  // Erster Eintrag links (bzw. oben), egal in welche Richtung der Bogen zeigt.
  const first = items[0]; const last = items[items.length - 1];
  const horizontal = Math.abs(last.x - first.x) >= Math.abs(last.y - first.y);
  if (horizontal ? first.x > last.x : first.y > last.y) items.reverse();
  // In den Ecken reicht der Bogen sonst über den Rand: dann das ganze Menü nach innen schieben.
  const pad = 34;
  const xs = items.map(item => center.x + item.x); const ys = items.map(item => center.y + item.y);
  center.x += Math.max(0, pad - Math.min(...xs)) - Math.max(0, Math.max(...xs) - (window.innerWidth - pad));
  center.y += Math.max(0, pad - Math.min(...ys)) - Math.max(0, Math.max(...ys) - (window.innerHeight - pad));
  return { center, items };
}
function nearestArcItem(layout: ArcLayout, x: number, y: number): number | null {
  let nearest: number | null = null;
  let nearestDistance = 46;
  layout.items.forEach((offset, index) => {
    const distance = Math.hypot(x - layout.center.x - offset.x, y - layout.center.y - offset.y);
    if (distance < nearestDistance) { nearest = index; nearestDistance = distance; }
  });
  return nearest;
}
export default function App() {
  const [view, setView] = useState<ViewId>(() => {
    const savedView = initial<string>('tellerView', 'plan');
    return (['plan', 'recipes', 'shopping'] as const).includes(savedView as ViewId) ? savedView as ViewId : 'plan';
  });
  useEffect(() => { localStorage.setItem('tellerView', view); }, [view]);
  const [recipeLayout, setRecipeLayout] = useState<RecipeLayout>(() => {
    const savedLayout = initial<string>('tellerRecipeLayout', 'card');
    return (['list', 'card'] as const).includes(savedLayout as RecipeLayout) ? savedLayout as RecipeLayout : 'card';
  });
  useEffect(() => { localStorage.setItem('tellerRecipeLayout', recipeLayout); }, [recipeLayout]);
  const [recipes, setRecipes] = useState<Recipe[]>(() => initial('tellerRecipes', defaults));
  const [plans, setPlans] = useState<Record<string, number[]>>(() => initial('tellerPlans', {}));
  const [lockedDays, setLockedDays] = useState<Record<string, true>>(() => initial('tellerLockedDays', {}));
  const [items, setItems] = useState<Item[]>(() => initial('tellerList', []));
  const [drugstoreItems, setDrugstoreItems] = useState<Pick<Item, 'name' | 'done' | 'key'>[]>(() => initial('tellerDrugstoreList', []));
  const [query, setQuery] = useState('');
  const [recipeFilter, setRecipeFilter] = useState('Alle');
  const [filterOpen, setFilterOpen] = useState(false);
  const [toolbarActionsExpanded, setToolbarActionsExpanded] = useState(false);
  const recipeToolbarRef = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<AppTheme>(() => {
    const savedTheme = (() => {
      try { return localStorage.getItem('tellerTheme')?.replace(/^"|"$/g, '') as AppTheme | null; }
      catch { return null; }
    })();
    if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'draft') return savedTheme;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('tellerTheme', theme);
  }, [theme]);
  const [newItem, setNewItem] = useState('');
  const [shoppingAddEditing, setShoppingAddEditing] = useState(false);
  const [latestShoppingItemKey, setLatestShoppingItemKey] = useState<string | null>(null);
  const shoppingAddInputRef = useRef<HTMLInputElement>(null);
  const [newDrugstoreItem, setNewDrugstoreItem] = useState('');
  const [drugstoreAddEditing, setDrugstoreAddEditing] = useState(false);
  const [latestDrugstoreItemKey, setLatestDrugstoreItemKey] = useState<string | null>(null);
  const drugstoreAddInputRef = useRef<HTMLInputElement>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [weekOffset, setWeekOffset] = useState(0);
  const [weekDirection, setWeekDirection] = useState<1 | -1>(1);
  const weekSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const dockSwipeStartRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const dockSwipeConsumedRef = useRef(false);
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setToday(current => localDateKey(current) === localDateKey(new Date()) ? current : new Date());
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    const interval = window.setInterval(refresh, 60000);
    return () => { document.removeEventListener('visibilitychange', refresh); window.removeEventListener('focus', refresh); window.clearInterval(interval); };
  }, []);
  const shoppingMonday = useMemo(() => mondayOf(today), [today]);
  const monday = useMemo(() => { const date = new Date(shoppingMonday); date.setDate(date.getDate() + weekOffset * 7); return date; }, [shoppingMonday, weekOffset]);
  function weekDate(index: number) { const date = new Date(monday); date.setDate(date.getDate() + index); return date; }
  const [targetDay, setTargetDay] = useState<number | null>(null);
  const [scheduleNotice, setScheduleNotice] = useState('');
  const [randomMealAnimation, setRandomMealAnimation] = useState<{ date: string; recipeId: number; id: number } | null>(null);
  const [dayPickerRecipe, setDayPickerRecipe] = useState<Recipe | null>(null);
  const [dragRecipe, setDragRecipe] = useState<Recipe | null>(null);
  const [dragPoint, setDragPoint] = useState<{ x: number; y: number } | null>(null);
  const [dragAnchor, setDragAnchor] = useState<{ x: number; y: number } | null>(null);
  const [dragDay, setDragDay] = useState<number | null>(null);
  const [dropConfirm, setDropConfirm] = useState<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdPointerRef = useRef<{ id: number; x: number; y: number; recipe: Recipe; element: HTMLElement } | null>(null);
  const [daySwipe, setDaySwipe] = useState<{ index: number; dx: number } | null>(null);
  const daySwipeActiveRef = useRef(false);
  const daySwipePointerRef = useRef<{ id: number; x: number; y: number; index: number; element: HTMLElement } | null>(null);
  const suppressDayMealClickRef = useRef(false);
  const holdActiveRef = useRef(false);
  const suppressRecipeClickRef = useRef(false);
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [sheetDragOffset, setSheetDragOffset] = useState(0);
  const [sheetIsDragging, setSheetIsDragging] = useState(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const sheetDragRef = useRef<{ id: number; y: number; element: HTMLElement } | null>(null);
  const [activeRecipe, setActiveRecipe] = useState<Recipe | null>(null);
  const [formName, setFormName] = useState('');
  const [formTimeLevel, setFormTimeLevel] = useState(1);
  const [formIngredients, setFormIngredients] = useState<[string, string][]>([['', '']]);
  const ingredientInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const ingredientQuantityRefs = useRef<Array<HTMLInputElement | null>>([]);
  const pendingIngredientFocusRef = useRef<{ index: number; field: 'name' | 'quantity' } | null>(null);
  const [formImage, setFormImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [recipeSaving, setRecipeSaving] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [loginStep, setLoginStep] = useState<'welcome' | 'form'>('welcome');
  const [displayName, setDisplayName] = useState('');
  const [onlineUsers, setOnlineUsers] = useState<{ id: string; name: string }[]>([]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [dataError, setDataError] = useState('');
  const [loaded, setLoaded] = useState(!supabase);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [syncMenuOpen, setSyncMenuOpen] = useState(false);
  const syncTriggerRef = useRef<HTMLButtonElement>(null);
  const syncMenuRef = useRef<HTMLDivElement>(null);
  const currentDataRef = useRef(JSON.stringify({ recipes, plans, lockedDays, items, drugstoreItems }));
  const persistedDataRef = useRef<string | null>(null);
  // Versionsnummer der Datenbankzeile; null = Zeile existiert noch nicht.
  const versionRef = useRef<number | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingSavesRef = useRef(0);
  const userId = session?.user.id;
  useEffect(() => {
    if (!receiptOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setReceiptOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [receiptOpen]);
  useEffect(() => {
    if (!toolbarActionsExpanded) return;
    const closeToolbar = (event: PointerEvent) => {
      if (!recipeToolbarRef.current?.contains(event.target as Node)) {
        setToolbarActionsExpanded(false);
        setFilterOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setToolbarActionsExpanded(false);
        setFilterOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeToolbar);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeToolbar);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [toolbarActionsExpanded]);
  const applySharedData = (data: SharedAppData) => {
    currentDataRef.current = JSON.stringify(data);
    setRecipes(data.recipes as Recipe[]);
    setPlans(data.plans);
    setLockedDays(data.lockedDays);
    setItems(data.items as Item[]);
    setDrugstoreItems(data.drugstoreItems);
  };
  // Speichert nur, wenn die Zeile noch die bekannte Version hat. Hat jemand anderes
  // zwischendurch gespeichert, werden beide Stände zusammengeführt und erneut gespeichert.
  const writeSharedData = async (client: SupabaseClient, initial: SharedAppData): Promise<SharedAppData> => {
    let data = initial;
    for (let attempt = 0; attempt < 5; attempt++) {
      const version = versionRef.current;
      const updatedAt = new Date().toISOString();
      const result = version === null
        ? await client.from('app_state').insert({ id: 1, payload: data, version: 1, updated_at: updatedAt }).select('version')
        : await client.from('app_state').update({ payload: data, version: version + 1, updated_at: updatedAt }).eq('id', 1).eq('version', version).select('version');
      if (result.error && result.error.code !== '23505') {
        throw new Error(result.error.code === '42703' ? 'In der Datenbank fehlt die Spalte „version“. Bitte supabase/setup.sql erneut ausführen.' : result.error.message);
      }
      if (!result.error && result.data.length) {
        versionRef.current = Number(result.data[0].version);
        persistedDataRef.current = JSON.stringify(data);
        return data;
      }
      const { data: row, error } = await client.from('app_state').select('payload, version').eq('id', 1).maybeSingle();
      if (error) throw new Error(error.message);
      if (!row) { versionRef.current = null; continue; }
      const remote = toSharedData(row.payload);
      const base = persistedDataRef.current ? JSON.parse(persistedDataRef.current) as SharedAppData : remote;
      const merged = mergeSharedData(base, data, remote);
      persistedDataRef.current = JSON.stringify(remote);
      versionRef.current = Number(row.version) || 0;
      applySharedData(merged);
      if (sameValue(merged, remote)) return merged;
      data = merged;
    }
    throw new Error('Zu viele gleichzeitige Änderungen. Bitte gleich noch einmal versuchen.');
  };

  useEffect(() => {
    if (!scheduleNotice) return;
    const timeout = window.setTimeout(() => setScheduleNotice(''), 2800);
    return () => window.clearTimeout(timeout);
  }, [scheduleNotice]);

  useEffect(() => {
    if (!randomMealAnimation) return;
    const timeout = window.setTimeout(() => setRandomMealAnimation(null), 750);
    return () => window.clearTimeout(timeout);
  }, [randomMealAnimation]);

  useEffect(() => {
    if (modalMode) return;
    setSheetDragOffset(0);
    setSheetIsDragging(false);
    setSheetExpanded(false);
    sheetDragRef.current = null;
  }, [modalMode]);

  useEffect(() => {
    if (syncMenuOpen) requestAnimationFrame(() => syncMenuRef.current?.querySelector<HTMLElement>('[role="menuitem"],[role="menuitemcheckbox"]')?.focus());
  }, [syncMenuOpen]);

  const handleSyncMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const menuItems = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"],[role="menuitemcheckbox"]'));
    const currentIndex = menuItems.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      setSyncMenuOpen(false);
      syncTriggerRef.current?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      menuItems[(currentIndex + direction + menuItems.length) % menuItems.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault(); menuItems[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault(); menuItems.at(-1)?.focus();
    }
  };

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setDisplayName(String(data.session?.user.user_metadata?.display_name || ''));
    }).finally(() => setAuthReady(true));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      // Token-Erneuerungen liefern ein neues Session-Objekt; neu geladen wird nur bei Nutzerwechsel (Effekte hängen an userId).
      setSession(nextSession);
      setDisplayName(String(nextSession?.user.user_metadata?.display_name || ''));
      setAuthReady(true);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client || !session) { setOnlineUsers([]); return; }
    const name = displayName.trim() || session.user.email?.split('@')[0] || 'Mitglied';
    const channel = client.channel('mealy-online-household', { config: { presence: { key: session.user.id } } });
    const refresh = () => {
      const state = channel.presenceState<{ display_name?: string }>();
      const users = Object.entries(state).flatMap(([id, presences]) => {
        const current = presences[presences.length - 1];
        return current ? [{ id, name: current.display_name || 'Mitglied' }] : [];
      });
      setOnlineUsers(users);
    };
    channel.on('presence', { event: 'sync' }, refresh)
      .subscribe(status => {
        if (status === 'SUBSCRIBED') void channel.track({ display_name: name });
      });
    return () => { void client.removeChannel(channel); };
  }, [userId, displayName]);

  useEffect(() => {
    const client = supabase;
    if (!client || !session) return;
    let cancelled = false;
    const abortController = new AbortController();
    const timeout = window.setTimeout(() => abortController.abort(), 10000);
    setLoaded(false);
    const load = async () => {
      setDataError('');
      setLoadFailed(false);
      try {
        const { data, error } = await client.from('app_state').select('payload, version').eq('id', 1).abortSignal(abortController.signal).maybeSingle();
        if (cancelled) return;
        if (error) {
          setLoadFailed(true);
          setDataError(abortController.signal.aborted ? 'Supabase antwortet gerade nicht. Prüfe die Verbindung und versuche es erneut.' : `Datenbankzugriff fehlgeschlagen: ${error.message}`);
        } else if (data?.payload) {
          const loadedData = toSharedData(data.payload);
          versionRef.current = Number(data.version) || 0;
          applySharedData(loadedData);
          persistedDataRef.current = currentDataRef.current;
        } else {
          versionRef.current = null;
          persistedDataRef.current = JSON.stringify({ recipes: defaults, plans: {}, lockedDays: {}, items: [], drugstoreItems: [] });
        }
      } catch (error) {
        if (cancelled) return;
        setLoadFailed(true);
        setDataError(abortController.signal.aborted ? 'Supabase antwortet gerade nicht. Prüfe die Verbindung und versuche es erneut.' : `Datenbankzugriff fehlgeschlagen: ${error instanceof Error ? error.message : 'Unbekannter Netzwerkfehler'}`);
      } finally {
        window.clearTimeout(timeout);
        if (!cancelled) setLoaded(true);
      }
    };
    void load();
    const channel = client.channel('shared-app-state')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_state', filter: 'id=eq.1' }, payload => {
        const row = payload.new as { payload?: SharedAppData; version?: number };
        if (!row.payload) return;
        const incomingVersion = Number(row.version) || 0;
        // Verspätetes Echo einer älteren Speicherung ignorieren.
        if (versionRef.current !== null && incomingVersion < versionRef.current) return;
        const incoming = toSharedData(row.payload);
        const current = JSON.parse(currentDataRef.current) as SharedAppData;
        const previous = persistedDataRef.current ? JSON.parse(persistedDataRef.current) as SharedAppData : incoming;
        persistedDataRef.current = JSON.stringify(incoming);
        versionRef.current = incomingVersion;
        applySharedData(mergeSharedData(previous, current, incoming));
      })
      .subscribe();
    return () => { cancelled = true; window.clearTimeout(timeout); abortController.abort(); void client.removeChannel(channel); };
  }, [userId, loadAttempt]);

  useEffect(() => {
    if (!loaded || loadFailed) return;
    const snapshot: SharedAppData = { recipes, plans, lockedDays, items, drugstoreItems };
    const serialized = JSON.stringify(snapshot);
    currentDataRef.current = serialized;
    // Die lokale Vite-Vorschau darf nie die gemeinsame, veröffentlichte Liste überschreiben.
    if (isPreview) return;
    const client = supabase;
    if (!client || !userId) {
      localStorage.setItem('tellerRecipes', JSON.stringify(recipes));
      localStorage.setItem('tellerPlans', JSON.stringify(plans));
      localStorage.setItem('tellerLockedDays', JSON.stringify(lockedDays));
      localStorage.setItem('tellerList', JSON.stringify(items));
      localStorage.setItem('tellerDrugstoreList', JSON.stringify(drugstoreItems));
      return;
    }
    if (persistedDataRef.current === null) {
      persistedDataRef.current = serialized;
      return;
    }
    if (serialized === persistedDataRef.current) return;
    const timer = window.setTimeout(() => {
      pendingSavesRef.current += 1;
      setSaving(true);
      const saveLatest = async () => {
        try {
          const latest = JSON.parse(currentDataRef.current) as SharedAppData;
          if (JSON.stringify(latest) === persistedDataRef.current) return;
          await writeSharedData(client, latest);
          setDataError('');
        } catch (error) {
          setDataError(`Speichern fehlgeschlagen: ${error instanceof Error ? error.message : 'Unbekannter Fehler'}`);
        } finally {
          pendingSavesRef.current -= 1;
          setSaving(pendingSavesRef.current > 0);
        }
      };
      saveQueueRef.current = saveQueueRef.current.then(saveLatest, saveLatest);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [recipes, plans, lockedDays, items, drugstoreItems, userId, loaded, loadFailed]);

  useEffect(() => {
    if (!loaded || loadFailed) return;
    const totals = new Map<string, { name: string; unit: string; amount: number | null; raw: string | null }>();
    const currentWeekKeys = new Set(Array.from({ length: 7 }, (_, day) => {
      const date = new Date(shoppingMonday); date.setDate(date.getDate() + day); return localDateKey(date);
    }));
    const historicalRecipeIngredients = new Set<string>();
    for (const [dateKey, recipeIds] of Object.entries(plans)) {
      if (currentWeekKeys.has(dateKey)) continue;
      for (const recipeId of recipeIds) {
        const recipe = recipes.find(item => item.id === recipeId);
        recipe?.ingredients.forEach(([name]) => historicalRecipeIngredients.add(normalizeSearch(name)));
      }
    }
    for (let day = 0; day < 7; day++) {
      const date = new Date(shoppingMonday); date.setDate(date.getDate() + day);
      for (const recipeId of plans[localDateKey(date)] || []) {
        const recipe = recipes.find(item => item.id === recipeId);
        if (!recipe) continue;
        for (const [name, quantity] of recipe.ingredients) {
          const parsed = parseQuantity(quantity);
          const key = `${name.trim().toLocaleLowerCase('de-DE')}|${parsed?.unit.toLocaleLowerCase('de-DE') || quantity.toLocaleLowerCase('de-DE')}`;
          const current = totals.get(key);
          if (!current) totals.set(key, { name, unit: parsed?.unit || '', amount: parsed?.amount ?? null, raw: parsed ? null : quantity });
          else if (parsed && current.amount !== null) current.amount += parsed.amount;
        }
      }
    }
    setItems(previous => {
      const manual = previous.filter(item => !item.auto && !(item.qty !== undefined && historicalRecipeIngredients.has(normalizeSearch(item.name))));
      const checked = new Map(previous.filter(item => item.auto && item.done).map(item => [item.key, true]));
      const generated: Item[] = [...totals.entries()].map(([key, value]) => ({
        auto: true, key, name: value.name, cat: categoryFor(value.name),
        qty: value.amount === null ? value.raw || '' : `${Number.isInteger(value.amount) ? value.amount : String(Math.round(value.amount * 100) / 100).replace('.', ',')}${value.unit ? ` ${value.unit}` : ''}`,
        done: checked.get(key) || false,
      }));
      const next = [...manual, ...generated];
      return JSON.stringify(next) === JSON.stringify(previous) ? previous : next;
    });
  // The list is derived from plans and recipes; exclude items to prevent a state loop.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipes, plans, shoppingMonday, loaded, loadFailed]);

  const normalizedQuery = normalizeSearch(query);
  const recipeFilters = ['Alle', 'schnell', 'mittel', 'lang'];
  const visibleRecipes = recipes.filter(recipe => normalizeSearch([recipe.name, ...recipe.ingredients.flatMap(([name, amount]) => [name, amount])].join(' ')).includes(normalizedQuery) && (recipeFilter === 'Alle' || timeLevels[timeLevelOf(recipe.time)] === recipeFilter));
  const currentWeekItems = items;
  const doneItemCount = currentWeekItems.filter(item => item.done).length;
  const visibleShoppingItems = currentWeekItems.map((item, index) => ({ item, index }));
  const shoppingGroups = [...shoppingCategoryOrder, ...new Set(visibleShoppingItems.map(({ item }) => item.cat || 'Sonstiges'))]
    .filter((category, index, categories) => categories.indexOf(category) === index)
    .map(category => ({ category, items: visibleShoppingItems.filter(({ item }) => (item.cat || 'Sonstiges') === category) }))
    .filter(group => group.items.length);
  const visibleDrugstoreItems = drugstoreItems.map((item, index) => ({ item, index }));
  const userInitial = (displayName.trim().charAt(0) || session?.user.email?.trim().charAt(0) || '?').toLocaleUpperCase('de-DE');
  const title = view === 'plan' ? 'WOCHENPLAN' : view === 'recipes' ? 'KOCHBUCH' : 'EINKAUFSLISTE';
  const dragPicker = useMemo(() => dragAnchor ? arcLayout(dragAnchor, dayNames.length) : null, [dragAnchor]);
  const pickerDayAt = (x: number, y: number) => dragPicker ? nearestArcItem(dragPicker, x, y) : null;

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setAuthError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) { setAuthError(error.message); return; }
    const chosenName = displayName.trim();
    if (chosenName) {
      const { error: profileError } = await supabase.auth.updateUser({ data: { display_name: chosenName } });
      if (profileError) setDataError(`Name konnte nicht gespeichert werden: ${profileError.message}`);
      else localStorage.setItem(`komiDisplayName:${email.trim().toLocaleLowerCase('de-DE')}`, chosenName);
    }
  };
  const addMeal = (recipe: Recipe, day: number) => {
    const key = localDateKey(weekDate(day));
    if (lockedDays[key]) return;
    setPlans(previous => {
      const dayPlans = previous[key] || [];
      return dayPlans.includes(recipe.id) ? previous : { ...previous, [key]: [...dayPlans, recipe.id] };
    });
    setScheduleNotice(`„${recipe.name}“ wurde für ${dayNames[day]} eingeplant.`);
    setTargetDay(null);
    setDayPickerRecipe(null);
    setDragRecipe(null); setDragPoint(null); setDragAnchor(null); setDragDay(null);
    setModalMode(null);
  };
  const removeMeal = (date: string, index: number) => setPlans(previous => {
    const next = { ...previous, [date]: [...(previous[date] || [])] };
    const removedRecipeId = next[date][index];
    if (removedRecipeId === undefined) return previous;
    next[date] = next[date].filter(recipeId => recipeId !== removedRecipeId);
    if (!next[date].length) delete next[date];
    return next;
  });
  const openRecipe = (recipe: Recipe) => { setActiveRecipe(recipe); setModalMode('view'); };
  const startSheetDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, input, label')) return;
    sheetDragRef.current = { id: event.pointerId, y: event.clientY, element: event.currentTarget };
    event.currentTarget.setPointerCapture(event.pointerId);
    setSheetIsDragging(true);
  };
  const moveSheetDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = sheetDragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const distance = (event.clientY - drag.y) * .82;
    setSheetDragOffset(Math.max(-140, Math.min(340, distance)));
  };
  const endSheetDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = sheetDragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const distance = event.clientY - drag.y;
    if (drag.element.hasPointerCapture(event.pointerId)) drag.element.releasePointerCapture(event.pointerId);
    sheetDragRef.current = null;
    setSheetIsDragging(false);
    if (distance < -8) setSheetExpanded(true);
    else if (distance > 120) {
      if (sheetExpanded) setSheetExpanded(false);
      else setModalMode(null);
    }
    setSheetDragOffset(0);
  };
  const startDaySwipe = (event: ReactPointerEvent<HTMLElement>, index: number) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('.weekday-remove')) return;
    if (target.closest('.weekday-add')) return;
    daySwipePointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, index, element: event.currentTarget };
  };
  const moveDaySwipe = (event: ReactPointerEvent<HTMLElement>) => {
    const pointer = daySwipePointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!daySwipeActiveRef.current && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      // Seitliches Ziehen wie in Apple Mail: die Kachel folgt dem Finger.
      daySwipeActiveRef.current = true;
      try { pointer.element.setPointerCapture(pointer.id); } catch { /* Pointer capture can be unavailable in older Safari versions. */ }
    }
    if (daySwipeActiveRef.current) {
      event.preventDefault();
      const dayLocked = Boolean(lockedDays[localDateKey(weekDate(pointer.index))]);
      const allowed = dx < 0 ? !dayLocked && recipes.length > 0 : weekOffset === 0;
      // Über die Auslöse-Strecke hinaus und bei nicht möglicher Aktion wird es zäh.
      const limited = !allowed ? dx * .18 : Math.abs(dx) <= DAY_SWIPE_TRIGGER ? dx : Math.sign(dx) * (DAY_SWIPE_TRIGGER + (Math.abs(dx) - DAY_SWIPE_TRIGGER) * .35);
      const wasArmed = Math.abs(daySwipe?.dx ?? 0) >= DAY_SWIPE_TRIGGER;
      if (allowed && wasArmed !== Math.abs(limited) >= DAY_SWIPE_TRIGGER) navigator.vibrate?.(10);
      setDaySwipe({ index: pointer.index, dx: limited });
      return;
    }
    // Senkrecht bewegt: Die Seite scrollt, kein Wischen.
    if (Math.hypot(dx, dy) > 12) daySwipePointerRef.current = null;
  };
  const endDaySwipe = (event: ReactPointerEvent<HTMLElement>) => {
    if (daySwipePointerRef.current?.id !== event.pointerId) return;
    const index = daySwipePointerRef.current.index;
    daySwipePointerRef.current = null;
    if (!daySwipeActiveRef.current) return;
    daySwipeActiveRef.current = false;
    const dx = daySwipe?.index === index ? daySwipe.dx : 0;
    setDaySwipe(null);
    suppressDayMealClickRef.current = true;
    window.setTimeout(() => { suppressDayMealClickRef.current = false; }, 300);
    if (dx <= -DAY_SWIPE_TRIGGER) randomizeDay(index);
    else if (dx >= DAY_SWIPE_TRIGGER) toggleDayLock(index);
  };
  const randomizeDay = (index: number) => {
    const recipe = recipes[Math.floor(Math.random() * recipes.length)];
    if (recipe) {
      addMeal(recipe, index);
      setRandomMealAnimation({ date: localDateKey(weekDate(index)), recipeId: recipe.id, id: Date.now() });
    }
  };
  const toggleDayLock = (index: number) => {
    if (weekOffset !== 0) return;
    const key = localDateKey(weekDate(index));
    setLockedDays(previous => {
      if (!previous[key]) return { ...previous, [key]: true };
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };
  const clearHoldTimer = () => { if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current); holdTimerRef.current = null; };
  const startRecipeHold = (event: ReactPointerEvent<HTMLElement>, recipe: Recipe) => {
    if (targetDay !== null) return;
    if ((event.target as HTMLElement).closest('.recipe-actions button')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    clearHoldTimer();
    holdActiveRef.current = false;
    holdPointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, recipe, element: event.currentTarget };
    holdTimerRef.current = window.setTimeout(() => {
      const pointer = holdPointerRef.current;
      if (!pointer || pointer.id !== event.pointerId) return;
      holdActiveRef.current = true;
      try { pointer.element.setPointerCapture(pointer.id); } catch { /* Pointer capture can be unavailable in older Safari versions. */ }
      setDragRecipe(recipe); setDragDay(null); setDragPoint({ x: event.clientX, y: event.clientY }); setDragAnchor({ x: event.clientX, y: event.clientY });
      if (navigator.vibrate) navigator.vibrate(18);
    }, 480);
  };
  const moveRecipeHold = (event: ReactPointerEvent<HTMLElement>) => {
    const pointer = holdPointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    if (!holdActiveRef.current && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 12) {
      clearHoldTimer(); holdPointerRef.current = null; return;
    }
    if (!holdActiveRef.current) return;
    event.preventDefault();
    setDragPoint({ x: event.clientX, y: event.clientY });
    const day = pickerDayAt(event.clientX, event.clientY);
    if (day !== dragDay && day !== null) navigator.vibrate?.(8);
    setDragDay(day);
  };
  const endRecipeHold = (event: ReactPointerEvent<HTMLElement>) => {
    const pointer = holdPointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    clearHoldTimer();
    if (holdActiveRef.current) {
      suppressRecipeClickRef.current = true;
      window.setTimeout(() => { suppressRecipeClickRef.current = false; }, 700);
      const day = pickerDayAt(event.clientX, event.clientY);
      setDragPoint(null); setDragDay(day);
      if (day !== null) confirmDrop(pointer.recipe, day);
      else { setDragRecipe(null); setDragAnchor(null); setDragDay(null); }
    }
    holdActiveRef.current = false;
    holdPointerRef.current = null;
  };
  const cancelRecipeHold = (event: ReactPointerEvent<HTMLElement>) => {
    const pointer = holdPointerRef.current;
    if (pointer?.id !== event.pointerId) return;
    clearHoldTimer();
    const day = holdActiveRef.current ? pickerDayAt(event.clientX, event.clientY) : null;
    holdPointerRef.current = null;
    holdActiveRef.current = false;
    if (day !== null) {
      suppressRecipeClickRef.current = true;
      window.setTimeout(() => { suppressRecipeClickRef.current = false; }, 700);
      confirmDrop(pointer.recipe, day);
      return;
    }
    setDragPoint(null); setDragAnchor(null); setDragRecipe(null); setDragDay(null);
  };
  const closeDragSheet = () => { clearHoldTimer(); holdPointerRef.current = null; holdActiveRef.current = false; setDragRecipe(null); setDragPoint(null); setDragAnchor(null); setDragDay(null); };
  // Kurz die Auswahl zeigen (Tag springt, Rest fliegt ein), dann einplanen.
  const confirmDrop = (recipe: Recipe, day: number) => {
    if (dropConfirm !== null) return;
    setDropConfirm(day); setDragDay(day);
    navigator.vibrate?.(15);
    window.setTimeout(() => { setDropConfirm(null); addMeal(recipe, day); }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320);
  };
  const dragPointerActive = Boolean(dragRecipe && dragPoint);
  useEffect(() => {
    if (!dragPointerActive) return;
    const stopPageScroll = (event: TouchEvent) => event.preventDefault();
    document.addEventListener('touchmove', stopPageScroll, { passive: false });
    return () => document.removeEventListener('touchmove', stopPageScroll);
  }, [dragPointerActive]);
  const openNewRecipe = () => {
    setFormName(''); setFormTimeLevel(1); setFormIngredients([['', '']]); setFormImage(null); setImagePreview(''); setActiveRecipe(null); setModalMode('new');
  };
  const openEditRecipe = (recipe: Recipe) => {
    setActiveRecipe(recipe); setFormName(recipe.name); setFormTimeLevel(timeLevelOf(recipe.time));
    setFormIngredients(recipe.ingredients.length ? recipe.ingredients.map(item => [...item] as [string, string]) : [['', '']]);
    setFormImage(null); setImagePreview(recipe.imageUrl || '');
    setModalMode('edit');
  };
  const addIngredientAfter = (index: number, field: 'name' | 'quantity' = 'name') => {
    pendingIngredientFocusRef.current = { index: index + 1, field };
    setFormIngredients(previous => [...previous.slice(0, index + 1), ['', ''], ...previous.slice(index + 1)]);
  };
  const advanceIngredientInput = (index: number) => {
    if (index < formIngredients.length - 1) {
      ingredientInputRefs.current[index + 1]?.focus();
      return;
    }
    addIngredientAfter(index);
  };
  const advanceIngredientQuantity = (index: number) => {
    if (index < formIngredients.length - 1) {
      ingredientQuantityRefs.current[index + 1]?.focus();
      return;
    }
    addIngredientAfter(index, 'quantity');
  };
  useEffect(() => {
    const pendingFocus = pendingIngredientFocusRef.current;
    if (pendingFocus === null) return;
    pendingIngredientFocusRef.current = null;
    window.requestAnimationFrame(() => (pendingFocus.field === 'quantity' ? ingredientQuantityRefs.current[pendingFocus.index] : ingredientInputRefs.current[pendingFocus.index])?.focus());
  }, [formIngredients]);
  const saveRecipe = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = formName.trim();
    if (!name) return;
    const ingredients = formIngredients.map(([ingredient, amount]) => [ingredient.trim(), amount.trim()] as [string, string]).filter(item => item[0]);
    const timeLabel = (['schnell', 'mittel', 'lang'] as const)[formTimeLevel];
    const id = modalMode === 'edit' && activeRecipe ? activeRecipe.id : Date.now() * 1000 + Math.floor(Math.random() * 1000);
    let imageUrl = modalMode === 'edit' && activeRecipe ? activeRecipe.imageUrl : undefined;
    setRecipeSaving(true);
    try {
      if (formImage && (!supabase || !session)) throw new Error('Bitte melde dich an, um ein Rezeptfoto hochzuladen.');
      if (formImage && supabase && session) {
        const extension = formImage.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        const path = `${session.user.id}/${id}-${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from('recipe-images').upload(path, formImage, { contentType: formImage.type, upsert: false });
        if (uploadError) throw new Error(`Bild-Upload fehlgeschlagen: ${uploadError.message}. Prüfe, ob das SQL-Setup für den Bucket „recipe-images“ ausgeführt wurde.`);
        imageUrl = supabase.storage.from('recipe-images').getPublicUrl(path).data.publicUrl;
      }
      let nextRecipes: Recipe[];
      let savedRecipe: Recipe;
      if (modalMode === 'edit' && activeRecipe) {
        savedRecipe = { ...activeRecipe, name, time: timeLabel, ingredients, imageUrl };
        nextRecipes = recipes.map(recipe => recipe.id === activeRecipe.id ? savedRecipe : recipe);
      } else {
        savedRecipe = { id, name, emoji: '', color: colors[(id - 1) % colors.length], time: timeLabel, tag: 'Eigenes Rezept', ingredients, imageUrl };
        nextRecipes = [...recipes, savedRecipe];
      }
      if (supabase && session) {
        const current = JSON.parse(currentDataRef.current) as SharedAppData;
        let written: SharedAppData;
        try { written = await writeSharedData(supabase, { ...current, recipes: nextRecipes }); }
        catch (error) { throw new Error(`Rezept konnte nicht in der Datenbank gespeichert werden: ${error instanceof Error ? error.message : 'Unbekannter Fehler'}`); }
        nextRecipes = written.recipes as Recipe[];
      }
      setDataError('');
      setRecipes(nextRecipes);
      if (modalMode === 'edit') { setActiveRecipe(savedRecipe); setModalMode('view'); }
      else if (targetDay !== null) {
        const dateKey = localDateKey(weekDate(targetDay));
        setPlans(previous => ({ ...previous, [dateKey]: [...(previous[dateKey] || []), savedRecipe.id] }));
        setScheduleNotice(`„${savedRecipe.name}“ wurde für ${dayNames[targetDay]} eingeplant.`);
        setTargetDay(null); setModalMode(null);
      } else { setActiveRecipe(savedRecipe); setModalMode('view'); }
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'Rezept oder Foto konnte nicht gespeichert werden.');
    } finally { setRecipeSaving(false); }
  };
  const deleteRecipe = (recipe: Recipe) => {
    if (!window.confirm(`„${recipe.name}“ wirklich löschen?`)) return;
    setRecipes(previous => previous.filter(item => item.id !== recipe.id));
    setPlans(previous => Object.fromEntries(Object.entries(previous).map(([date, ids]) => [date, ids.filter(id => id !== recipe.id)]).filter(([, ids]) => (ids as number[]).length)));
    setModalMode(null); setActiveRecipe(null);
  };
  const addShoppingItem = (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const name = newItem.trim();
    if (!name) {
      setShoppingAddEditing(false);
      return;
    }
    const key = `manual:${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    setItems(previous => [...previous, { name, done: false, cat: categoryFor(name), auto: false, key }]);
    setLatestShoppingItemKey(key);
    setNewItem('');
    setShoppingAddEditing(true);
    requestAnimationFrame(() => shoppingAddInputRef.current?.focus());
  };
  const openShoppingAdd = () => {
    setShoppingAddEditing(true);
    requestAnimationFrame(() => shoppingAddInputRef.current?.focus());
  };
  const handleShoppingAddTrigger = () => {
    if (shoppingAddEditing && newItem.trim()) { addShoppingItem(); return; }
    openShoppingAdd();
  };
  const toggleItem = (index: number) => setItems(previous => previous.map((item, i) => i === index ? { ...item, done: !item.done } : item));
  const removeItem = (index: number) => setItems(previous => previous.filter((item, i) => i !== index || item.auto));
  const clearDoneItems = () => setItems(previous => previous.filter(item => !item.done));
  const addDrugstoreItem = (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const name = newDrugstoreItem.trim();
    if (!name) {
      setDrugstoreAddEditing(false);
      return;
    }
    const key = `drugstore:${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    setDrugstoreItems(previous => [...previous, { name, done: false, key }]);
    setLatestDrugstoreItemKey(key);
    setNewDrugstoreItem('');
    setDrugstoreAddEditing(true);
    requestAnimationFrame(() => drugstoreAddInputRef.current?.focus());
  };
  const openDrugstoreAdd = () => {
    setDrugstoreAddEditing(true);
    requestAnimationFrame(() => drugstoreAddInputRef.current?.focus());
  };
  const handleDrugstoreAddTrigger = () => {
    if (drugstoreAddEditing && newDrugstoreItem.trim()) { addDrugstoreItem(); return; }
    openDrugstoreAdd();
  };
  const toggleDrugstoreItem = (index: number) => setDrugstoreItems(previous => previous.map((item, i) => i === index ? { ...item, done: !item.done } : item));
  const removeDrugstoreItem = (index: number) => setDrugstoreItems(previous => previous.filter((_, i) => i !== index));
  const clearDoneDrugstoreItems = () => setDrugstoreItems(previous => previous.filter(item => !item.done));
  const changeWeek = (direction: 1 | -1) => {
    setWeekDirection(direction);
    setWeekOffset(value => value + direction);
  };
  const openCurrentWeek = () => {
    setWeekDirection(weekOffset < 0 ? 1 : -1);
    setWeekOffset(0);
    setView('plan');
    setTargetDay(null);
  };
  const exportReceiptImage = () => {
    const scale = 2;
    const width = 720;
    const padding = 54;
    const itemsToExport = currentWeekItems;
    const height = Math.max(580, 310 + itemsToExport.length * 48 + 112);
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.scale(scale, scale);
    context.fillStyle = '#fffdf6';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#5968ad';
    context.font = '800 18px system-ui, -apple-system, sans-serif';
    context.textAlign = 'center';
    context.fillText('M E A L Y', width / 2, 62);
    context.fillStyle = '#20242a';
    context.font = '700 38px system-ui, -apple-system, sans-serif';
    context.fillText('Wocheneinkauf', width / 2, 112);
    context.fillStyle = '#747983';
    context.font = '16px ui-monospace, SFMono-Regular, Menlo, monospace';
    context.fillText(`KW ${String(isoWeek(monday)).padStart(2, '0')} · ${dateText(monday)}`, width / 2, 143);
    const line = (y: number) => { context.strokeStyle = '#a9adb4'; context.setLineDash([6, 6]); context.beginPath(); context.moveTo(padding, y); context.lineTo(width - padding, y); context.stroke(); context.setLineDash([]); };
    line(178);
    context.textAlign = 'left';
    let y = 218;
    if (itemsToExport.length) itemsToExport.forEach(item => {
      const maxNameWidth = width - padding * 2 - 140;
      let name = item.name;
      while (context.measureText(name).width > maxNameWidth && name.length > 1) name = `${name.slice(0, -2)}…`;
      context.fillStyle = item.done ? '#92969d' : '#30343a';
      context.font = '16px ui-monospace, SFMono-Regular, Menlo, monospace';
      context.fillText(name, padding, y);
      context.textAlign = 'right';
      context.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
      context.fillText(item.qty || '–', width - padding, y);
      if (item.done) { context.strokeStyle = '#92969d'; context.beginPath(); context.moveTo(padding, y - 6); context.lineTo(padding + context.measureText(name).width, y - 6); context.stroke(); }
      context.textAlign = 'left';
      y += 48;
    });
    else { context.fillStyle = '#777c84'; context.font = '16px ui-monospace, SFMono-Regular, Menlo, monospace'; context.textAlign = 'center'; context.fillText('Noch keine Einträge', width / 2, y + 16); y += 62; context.textAlign = 'left'; }
    line(y + 2);
    context.fillStyle = '#50555e';
    context.font = '16px ui-monospace, SFMono-Regular, Menlo, monospace';
    context.fillText(`${itemsToExport.length} Artikel`, padding, y + 46);
    context.textAlign = 'right';
    context.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    context.fillText(`${itemsToExport.filter(item => item.done).length} erledigt`, width - padding, y + 46);
    canvas.toBlob(async blob => {
      if (!blob) return;
      const filename = `mealy-wochen-einkauf-kw-${String(isoWeek(monday)).padStart(2, '0')}.png`;
      const receiptFile = new File([blob], filename, { type: 'image/png' });
      const canOpenShareSheet = typeof navigator.share === 'function' && (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [receiptFile] }));
      if (canOpenShareSheet) {
        try {
          await navigator.share({ files: [receiptFile], title: 'Mealy Wocheneinkauf', text: 'Wocheneinkauf aus Mealy' });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
        }
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  };
  const startWeekSwipe = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0) || (event.target as HTMLElement).closest('button,input,.weekday-card')) return;
    weekSwipeStartRef.current = { x: event.clientX, y: event.clientY };
  };
  const finishWeekSwipe = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = weekSwipeStartRef.current;
    weekSwipeStartRef.current = null;
    if (!start || (event.target as HTMLElement).closest('button,input')) return;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) > 56 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) changeWeek(deltaX < 0 ? 1 : -1);
  };
  const handleDockPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    event.currentTarget.querySelectorAll<HTMLElement>('.mobile-nav-item').forEach(item => {
      const rect = item.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const distance = Math.abs(event.clientX - center);
      const influence = Math.max(0, 1 - distance / 190);
      item.style.setProperty('--dock-scale', String(1 + influence * 0.18));
      item.style.setProperty('--dock-y', `${-influence * 5}px`);
      item.style.zIndex = String(2 + Math.round(influence * 3));
    });
  };
  const resetDockPointer = (event: ReactPointerEvent<HTMLElement>) => {
    event.currentTarget.querySelectorAll<HTMLElement>('.mobile-nav-item').forEach(item => {
      item.style.setProperty('--dock-scale', '1');
      item.style.setProperty('--dock-y', '0px');
      item.style.zIndex = '';
    });
  };
  const startDockSwipe = (event: ReactPointerEvent<HTMLElement>) => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    dockSwipeStartRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const finishDockSwipe = (event: ReactPointerEvent<HTMLElement>) => {
    const start = dockSwipeStartRef.current;
    dockSwipeStartRef.current = null;
    if (!start || start.id !== event.pointerId) return;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) < 42 || Math.abs(deltaX) <= Math.abs(deltaY) * 1.25) return;
    const mobileViews: ViewId[] = ['plan', 'recipes', 'shopping'];
    const currentIndex = Math.max(0, mobileViews.indexOf(view));
    const nextIndex = (currentIndex + (deltaX < 0 ? 1 : -1) + mobileViews.length) % mobileViews.length;
    dockSwipeConsumedRef.current = true;
    setView(mobileViews[nextIndex]);
    setTargetDay(null);
  };

  if (import.meta.env.PROD && !supabase) return <div className="shell"><main className="main"><section className="panel auth-panel">
    <div className="brand"><BrandLogo /></div><h1>Supabase noch nicht verbunden</h1>
    <p>Die Live-App braucht ihre Supabase-Projektwerte, bevor Anmeldung und gemeinsame Speicherung verfügbar sind.</p>
    <ol className="setup-steps"><li>Im Repository unter <b>Settings → Secrets and variables → Actions → Variables</b> die Projekt-URL als <code>VITE_SUPABASE_URL</code> eintragen.</li><li>Den Supabase-Publishable-Key als <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> eintragen.</li><li>Den Workflow <b>Deploy to GitHub Pages</b> erneut ausführen.</li></ol>
    <p className="setup-note">Im Client darf nur der Publishable-Key stehen, niemals ein Service-Role-Key.</p>
  </section></main></div>;

  if (supabase && !authReady) return <div className="shell auth-shell"><main className="main auth-main"><span className="auth-restore" role="status">Bitte einen Moment …</span></main></div>;

  if (supabase && !session) return <div className="shell auth-shell"><main className="main auth-main"><section className={`auth-panel login-panel login-panel-${loginStep}`}>
    {loginStep === 'welcome' ? <div className="login-intro login-welcome-intro">
      <div className="brand login-brand"><BrandLogo loginIcon /></div>
      <LoginConstellation />
      <p className="login-eyebrow">Gemeinsam planen</p>
      <h1>Willkommen bei mealy</h1>
      <p className="login-copy">Plant eure Lieblingsgerichte und behaltet den Haushalt ganz entspannt im Blick.</p>
      <button className="login-start-button" type="button" onClick={() => setLoginStep('form')}>Los geht’s <b aria-hidden="true">→</b></button>
    </div> : <div className="login-form-step">
      <button className="login-back-button" type="button" onClick={() => setLoginStep('welcome')} aria-label="Zurück zur Startseite">← <span>Zurück</span></button>
      <div className="login-form-heading"><div className="brand login-brand"><BrandLogo loginIcon /></div><h1>Willkommen zurück</h1><p>Melde dich an und plane die nächsten Lieblingsgerichte.</p></div>
      <form className="auth-form" onSubmit={signIn}>
        <label>Dein Name<input type="text" autoComplete="nickname" maxLength={40} required value={displayName} onChange={event => setDisplayName(event.target.value)} placeholder="z. B. Alex" /></label>
        <label>E-Mail-Adresse<input type="email" autoComplete="username" required value={email} onChange={event => { const value = event.target.value; setEmail(value); const savedName = localStorage.getItem(`komiDisplayName:${value.trim().toLocaleLowerCase('de-DE')}`); if (savedName) setDisplayName(savedName); }} /></label>
        <label>Passwort<input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label>
        <button className="login-submit" type="submit"><span>Anmelden</span><b aria-hidden="true">→</b></button>
      </form>{authError && <p role="alert" className="error-message">{authError}</p>}
    </div>}
  </section></main></div>;
  if (supabase && session && !loaded) return <div className="shell loading-shell" aria-busy="true">
    <aside className="sidebar loading-sidebar" aria-hidden="true"><i className="skeleton skeleton-brand" /><div className="loading-nav">{Array.from({ length: 4 }, (_, index) => <i className="skeleton skeleton-nav-item" key={index} />)}</div></aside>
    <main className="main loading-main">
      <span className="loading-status" role="status">Wochenplan wird geladen …</span>
      <header className="loading-header" aria-hidden="true"><i className="skeleton skeleton-eyebrow" /><i className="skeleton skeleton-title" /></header>
      {view === 'recipes' ? <><div className="toolbar loading-recipe-toolbar" aria-hidden="true"><i className="skeleton skeleton-search" /><i className="skeleton skeleton-toolbar-button" /><i className="skeleton skeleton-toolbar-button" /></div>
        <section className="recipegrid loading-recipe-grid" aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <article className="recipe-card loading-recipe-card" key={index}><i className="skeleton skeleton-recipe-art" /><div className="recipe-copy loading-recipe-copy"><i className="skeleton skeleton-recipe-name" /><i className="skeleton skeleton-recipe-detail" /></div></article>)}</section>
      </> : <><div className="weekbar loading-weekbar" aria-hidden="true"><i className="skeleton skeleton-weeklabel" /><i className="skeleton skeleton-nav" /><i className="skeleton skeleton-nav" /></div>
        <section className="weekday-grid loading-week-grid" aria-hidden="true">{dayNames.map(day => <article className="weekday-card loading-day-card" key={day}>
          <div className="weekday-title loading-day-title"><i className="skeleton skeleton-day-name" /><i className="skeleton skeleton-date" /></div>
          <div className="weekday-row loading-day-row"><i className="skeleton skeleton-meal" /><i className="skeleton skeleton-action" /></div>
        </article>)}</section>
      </>}
    </main>
  </div>;

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><BrandLogo /></div>
      <nav className="nav">
        {(['plan', 'recipes', 'shopping'] as const).map((id, index) => <button key={id} data-view={id} className={view === id ? 'active' : ''} onClick={() => { if (id === 'plan') openCurrentWeek(); else { setView(id); setTargetDay(null); } }}>
          <span className="ico"><NavIcon view={id} /></span><span className="nav-label">{['Wochenplan', 'Kochbuch', 'Einkaufsliste'][index]}</span>
        </button>)}
      </nav>
      <div className="household"><div className="avatar">{session ? userInitial : 'M'}</div><div><b>Unser Zuhause</b><small>Mit euch geteilt</small></div></div>
    </aside>
    <main className="main">
      <header className="top"><div><h1 id="title">{title}</h1></div>
        <div className={`topright${view === 'plan' ? ' plan-topright' : ''}`}>{supabase ? <div className="sync-menu-wrap">
          <button ref={syncTriggerRef} className="share sync-trigger" aria-label="Angemeldete Personen und Abmelden" aria-haspopup="menu" aria-expanded={syncMenuOpen} onClick={() => setSyncMenuOpen(open => !open)}>
            <span className="stack"><span className="avatar">{userInitial}</span><span className="avatar plus">+</span></span>
          </button>
          {syncMenuOpen && <button className="sync-dismiss" aria-label="Menü schließen" tabIndex={-1} onClick={() => setSyncMenuOpen(false)} />}
          <div ref={syncMenuRef} className={`sync-popover${syncMenuOpen ? ' is-open' : ''}`} role="menu" aria-label="Konto und Synchronisierung" aria-hidden={!syncMenuOpen} onKeyDown={handleSyncMenuKeyDown}>
            <div className="sync-popover-status" role="status" aria-live="polite" aria-label={saving ? 'Änderungen werden gespeichert' : 'Änderungen werden automatisch gespeichert'}><span className={`sync-status-dot${saving ? ' is-saving' : ''}`} /><span>Automatisches Speichern aktiv</span></div>
            <div className="theme-mode-row">
              <span className="theme-mode-label">Ansicht</span>
              <div className="theme-slider" data-theme={theme} role="radiogroup" aria-label="Farbdarstellung">
                <span className="theme-slider-thumb" aria-hidden="true" />
                {([['light', 'Hell'], ['dark', 'Dunkel'], ['draft', 'Pink']] as const).map(([value, label]) => <button key={value} type="button" role="radio" tabIndex={-1} className={theme === value ? 'is-active' : ''} aria-checked={theme === value} onClick={() => setTheme(value)}>{label}</button>)}
              </div>
            </div>
            <div className="sync-people-heading" role="presentation">Angemeldet</div>
            <div className="sync-people">{onlineUsers.length ? onlineUsers.map(person => <div className="sync-person" role="menuitem" aria-disabled="true" tabIndex={-1} key={person.id}><span className="sync-person-avatar">{person.name.trim().charAt(0).toLocaleUpperCase('de-DE')}</span><span>{person.name}</span><i aria-label="Online" /></div>) : <div className="sync-empty" role="presentation">Niemand sonst gerade online</div>}</div>
            <div className="sync-separator" role="separator" />
            <button className="signout" role="menuitem" tabIndex={-1} onClick={() => { setSyncMenuOpen(false); void supabase?.auth.signOut(); }}>Abmelden</button>
          </div>
        </div> : <div className="share"><div className="stack"><span className="avatar">M</span><span className="avatar plus">+</span></div>Lokal gespeichert</div>}</div>
      </header>
      {dataError && <p role="alert" className="error-message">{dataError}</p>}
      {loadFailed && <section className="panel"><p>{dataError || 'Der Zugriff auf die gemeinsame Datenbank ist fehlgeschlagen.'} Prüfe die Verbindung und die Mitgliedschaft in `app_members`.</p><button className="primary" onClick={() => setLoadAttempt(attempt => attempt + 1)}>Erneut versuchen</button></section>}

      {view === 'plan' && <section className="view visible">
        <div className="weekbar"><button type="button" className="weeklabel" aria-label="Zur aktuellen Woche springen" onClick={openCurrentWeek}>Wochenplan · KW {String(isoWeek(monday)).padStart(2, '0')}</button><button className="week-nav-button week-nav-button-prev" aria-label="Vorherige Woche" onClick={() => changeWeek(-1)}><span className="week-nav-chevron" aria-hidden="true" /></button><button className="week-nav-button week-nav-button-next" aria-label="Nächste Woche" onClick={() => changeWeek(1)}><span className="week-nav-chevron week-nav-chevron-next" aria-hidden="true" /></button></div>
        <div key={weekOffset} className={`weekday-grid week-swipe-in ${weekDirection === 1 ? 'from-next-week' : 'from-previous-week'}`} onPointerDown={startWeekSwipe} onPointerUp={finishWeekSwipe} onPointerCancel={() => { weekSwipeStartRef.current = null; }}>{dayNames.map((day, index) => {
          const date = weekDate(index); const key = localDateKey(date); const isToday = key === localDateKey(today); const dayMeals = (plans[key] || []).map(id => recipes.find(recipe => recipe.id === id)).filter((recipe): recipe is Recipe => Boolean(recipe)); const dayLocked = Boolean(lockedDays[key]);
          const swipeDx = daySwipe?.index === index ? daySwipe.dx : 0;
          return <div className="weekday-swipe" key={day}>
            {swipeDx > 0 && <div className={`weekday-swipe-action swipe-lock${swipeDx >= DAY_SWIPE_TRIGGER ? ' is-armed' : ''}`} aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="2"/><path d={dayLocked ? 'M8 10V7a4 4 0 0 1 7.4-2.2' : 'M8 10V7a4 4 0 0 1 8 0v3'} /></svg></div>}
            {swipeDx < 0 && <div className={`weekday-swipe-action swipe-random${swipeDx <= -DAY_SWIPE_TRIGGER ? ' is-armed' : ''}`} aria-hidden="true"><DiceIcon /></div>}
            <article className={`weekday-card${dayLocked ? ' day-locked' : ''}${daySwipe?.index === index ? ' is-swiping' : ''}`} style={swipeDx ? { transform: `translateX(${swipeDx}px)` } : undefined} data-drop-day={index} onPointerDown={event => startDaySwipe(event, index)} onPointerMove={moveDaySwipe} onPointerUp={endDaySwipe} onPointerCancel={endDaySwipe} onContextMenu={event => event.preventDefault()}>
            <div className="weekday-title">{isToday && <span className="today-mark today-mark-current" role="img" aria-label="Heute" />}<strong>{day}</strong><span>{dateText(date)}</span>{weekOffset === 0 && index === 0 && <span className="today-mark">DIESE WOCHE</span>}</div>
            <div className="weekday-row"><div className="weekday-content">{dayMeals.length ? dayMeals.map((recipe, mealIndex) => <div className="weekday-meal" style={{ background: recipe.color }} key={`${recipe.id}-${mealIndex}`}>
              <button className="meal-open" onClick={event => { if (suppressDayMealClickRef.current) { event.preventDefault(); suppressDayMealClickRef.current = false; return; } openRecipe(recipe); }}>{randomMealAnimation?.date === key && randomMealAnimation.recipeId === recipe.id ? <HyperText key={randomMealAnimation.id} text={recipe.name} /> : recipe.name}</button>
              <button className="weekday-remove" style={{ '--meal-color': recipe.color } as CSSProperties} aria-label={`${recipe.name} entfernen`} onClick={() => removeMeal(key, mealIndex)}><WeekActionIcon action="remove" /></button>
            </div>) : <div className="weekday-empty">{dayLocked ? 'Kein Essen benötigt' : 'Noch nichts geplant'}</div>}</div>
            {dayMeals.length === 0 && !dayLocked && <button className="weekday-add" aria-label={`${day}: Rezept auswählen`} onClick={() => { setTargetDay(index); setView('recipes'); setQuery(''); }}><span className="weekday-add-icon" aria-hidden="true" /></button>}</div>
          </article></div>;
        })}</div>
      </section>}

      {view === 'recipes' && <section className="view visible">
        <div className="toolbar" ref={recipeToolbarRef}><label className="recipe-search"><SearchIcon /><input className="search" aria-label="Rezepte durchsuchen" value={query} onChange={event => setQuery(event.target.value)} placeholder="Rezept oder Zutat suchen …" /></label><div className={`recipe-toolbar-actions${toolbarActionsExpanded ? ' is-expanded' : ''}`} inert={!toolbarActionsExpanded}><button className="pill recipe-add-button" aria-label="Rezept hinzufügen" onClick={openNewRecipe}><WeekActionIcon action="add" /></button><div className="recipe-filter-wrap"><button className={`pill recipe-filter-button${filterOpen || recipeFilter !== 'Alle' ? ' is-active' : ''}`} aria-label="Rezepte filtern" aria-expanded={filterOpen} onClick={() => setFilterOpen(open => !open)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M7 12h10m-7 5h4" /></svg></button>{filterOpen && <div className="recipe-filter-menu" role="group" aria-label="Rezeptkategorie filtern">{recipeFilters.map(filter => <button type="button" key={filter} className={recipeFilter === filter ? 'selected' : ''} onClick={() => { setRecipeFilter(filter); setFilterOpen(false); }}>{filter}{recipeFilter === filter && <span aria-hidden="true">✓</span>}</button>)}</div>}</div>{/* Adapted from ViewToggle by Saivion Hayes; license notice is retained in styles.css. */}<div className="recipe-layout-switch" data-layout={recipeLayout} role="tablist" aria-label="Darstellung der Rezepte"><span className="recipe-layout-switch-pill" aria-hidden="true" />{([{ id: 'card', label: 'Kachelansicht' }, { id: 'list', label: 'Listenansicht' }] as const).map(option => <button type="button" role="tab" key={option.id} aria-label={option.label} title={option.label} aria-selected={recipeLayout === option.id} className={recipeLayout === option.id ? 'active' : ''} onClick={() => setRecipeLayout(option.id)}><RecipeLayoutIcon layout={option.id} /></button>)}</div></div><button type="button" className={`recipe-toolbar-toggle${toolbarActionsExpanded || recipeFilter !== 'Alle' ? ' is-active' : ''}`} aria-label={toolbarActionsExpanded ? 'Werkzeuge einklappen' : 'Werkzeuge ausklappen'} aria-expanded={toolbarActionsExpanded} onClick={() => { setToolbarActionsExpanded(expanded => !expanded); if (toolbarActionsExpanded) setFilterOpen(false); }}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></svg></button></div>
        {targetDay !== null && <p className="eyebrow">Wähle ein Gericht für {dayNames[targetDay]}.</p>}
        <div className={`recipegrid recipe-reveal-grid recipe-layout-${recipeLayout}`}>{visibleRecipes.length ? visibleRecipes.map(recipe => <article className={`recipe-card recipe-card-reveal ${dragRecipe?.id === recipe.id && dragPoint ? 'long-press-active' : ''}`} key={recipe.id} onPointerDown={event => startRecipeHold(event, recipe)} onPointerMove={moveRecipeHold} onPointerUp={endRecipeHold} onPointerCancel={cancelRecipeHold} onContextMenu={event => event.preventDefault()} onDragStart={event => event.preventDefault()}>
          <button className="recipe-card-open" onClick={event => { if (suppressRecipeClickRef.current) { event.preventDefault(); suppressRecipeClickRef.current = false; return; } targetDay !== null ? addMeal(recipe, targetDay) : openRecipe(recipe); }}><div className="recipe-art recipe-art-solid" style={{ background: recipe.color }}>{recipe.imageUrl && <img draggable="false" src={recipe.imageUrl} alt={`Foto von ${recipe.name}`} />}</div><span className="recipe-card-gradient" aria-hidden="true" /><div className="recipe-copy recipe-card-reveal-copy"><h3>{recipe.name}</h3><p>{recipe.ingredients.length} Zutaten</p></div></button>
        </article>) : <div className="empty">Keine passenden Rezepte gefunden.</div>}</div>
      </section>}

      {view === 'shopping' && <section className="shopping-list">
        <header className="shopping-header"><div><h2>Aktueller Wocheneinkauf</h2></div><div className="shopping-header-actions"><button type="button" className="shopping-clear-items" onClick={clearDoneItems} disabled={!doneItemCount} aria-label="Alle erledigten Einträge löschen" title="Alle erledigten Einträge löschen"><TrashIcon /></button><button type="button" className="shopping-share" onClick={() => setReceiptOpen(true)} aria-label="Einkaufsliste teilen" aria-haspopup="dialog"><ShareIcon /></button><span className="shopping-count"><b>{doneItemCount}</b> / {currentWeekItems.length}</span></div></header>
        <div className="shopping-progress" aria-label={`${doneItemCount} von ${currentWeekItems.length} erledigt`}><i style={{ width: `${currentWeekItems.length ? doneItemCount / currentWeekItems.length * 100 : 0}%` }} /></div>
        {shoppingGroups.length ? <div className="shopping-groups">{shoppingGroups.map(group => <section className="shopping-group" key={group.category}>
          <h3>{group.category}</h3><div className="shopping-group-items">{group.items.map(({ item, index }) => <label className={`shopping-item${item.done ? ' done' : ''}${item.key === latestShoppingItemKey ? ' is-new' : ''}`} key={`${item.key || item.name}-${index}`}>
            <input type="checkbox" checked={item.done} onChange={() => toggleItem(index)} /><span className="shopping-item-name">{item.name}</span><span className="shopping-item-qty">{item.qty || ''}</span>{!item.auto && <button type="button" className="shopping-item-remove" aria-label={`${item.name} entfernen`} onClick={event => { event.preventDefault(); removeItem(index); }}><WeekActionIcon action="remove" /></button>}
          </label>)}</div>
        </section>)}</div> : <div className="shopping-empty-state"><EmptyShoppingIllustration /><p>Deine Liste ist noch leer.</p><span>Füge Zutaten hinzu, damit ihr nichts vergesst.</span></div>}
        <form className={`shopping-inline-add${shoppingAddEditing ? ' is-editing' : ''}`} onSubmit={addShoppingItem} onClick={() => { if (!shoppingAddEditing) openShoppingAdd(); }}>
          <button type="button" className="shopping-inline-add-trigger" aria-label="Artikel hinzufügen" onClick={handleShoppingAddTrigger}><WeekActionIcon action="add" /></button>
          <div className="shopping-inline-add-copy">{shoppingAddEditing ? <input ref={shoppingAddInputRef} aria-label="Artikel hinzufügen" value={newItem} onChange={event => setNewItem(event.target.value)} onBlur={() => { if (!newItem.trim()) setShoppingAddEditing(false); }} onKeyDown={event => { if (event.key === 'Escape') { setNewItem(''); setShoppingAddEditing(false); event.currentTarget.blur(); } }} placeholder="Artikel hinzufügen" /> : <span>Artikel hinzufügen</span>}</div>
        </form>
        <section className="drugstore-list" aria-labelledby="drugstore-list-title">
          <header className="shopping-header"><div><h2 id="drugstore-list-title">Drogerieliste</h2></div><span className="shopping-count"><b>{drugstoreItems.filter(item => item.done).length}</b> / {drugstoreItems.length}</span></header>
          {visibleDrugstoreItems.length ? <div className="shopping-group-items">{visibleDrugstoreItems.map(({ item, index }) => <label className={`shopping-item${item.done ? ' done' : ''}${item.key === latestDrugstoreItemKey ? ' is-new' : ''}`} key={item.key || `${item.name}-${index}`}>
            <input type="checkbox" checked={item.done} onChange={() => toggleDrugstoreItem(index)} /><span className="shopping-item-name">{item.name}</span><button type="button" className="shopping-item-remove" aria-label={`${item.name} entfernen`} onClick={event => { event.preventDefault(); removeDrugstoreItem(index); }}><WeekActionIcon action="remove" /></button>
          </label>)}</div> : <p className="shopping-empty">Noch leer…</p>}
          {drugstoreItems.some(item => item.done) && <button type="button" className="shopping-clear-done" onClick={clearDoneDrugstoreItems}>Erledigte Einträge entfernen</button>}
          <form className={`shopping-inline-add${drugstoreAddEditing ? ' is-editing' : ''}`} onSubmit={addDrugstoreItem} onClick={() => { if (!drugstoreAddEditing) openDrugstoreAdd(); }}>
            <button type="button" className="shopping-inline-add-trigger" aria-label="Drogerieartikel hinzufügen" onClick={handleDrugstoreAddTrigger}><WeekActionIcon action="add" /></button>
            <div className="shopping-inline-add-copy">{drugstoreAddEditing ? <input ref={drugstoreAddInputRef} aria-label="Drogerieartikel hinzufügen" value={newDrugstoreItem} onChange={event => setNewDrugstoreItem(event.target.value)} onBlur={() => { if (!newDrugstoreItem.trim()) setDrugstoreAddEditing(false); }} onKeyDown={event => { if (event.key === 'Escape') { setNewDrugstoreItem(''); setDrugstoreAddEditing(false); event.currentTarget.blur(); } }} placeholder="Drogerieartikel hinzufügen" /> : <span>Drogerieartikel hinzufügen</span>}</div>
          </form>
        </section>
      </section>}
    </main>
    <nav className="mobile-nav" onPointerDown={startDockSwipe} onPointerUp={finishDockSwipe} onPointerCancel={() => { dockSwipeStartRef.current = null; }} onPointerMove={handleDockPointerMove} onPointerLeave={resetDockPointer}>{(['plan', 'recipes', 'shopping'] as const).map((id, index) => <button key={id} data-view={id} className={`mobile-nav-item${view === id ? ' active' : ''}`} onClick={() => { if (dockSwipeConsumedRef.current) { dockSwipeConsumedRef.current = false; return; } if (id === 'plan') openCurrentWeek(); else { setView(id); setTargetDay(null); } }}><b className="dock-icon"><NavIcon view={id} /></b>{['Woche', 'Kochbuch', 'Liste'][index]}</button>)}</nav>

    {receiptOpen && <div className="receipt-backdrop" role="presentation" onClick={() => setReceiptOpen(false)}><section className="receipt-dialog" role="dialog" aria-modal="true" aria-labelledby="receipt-title" onClick={event => event.stopPropagation()}>
      <div className="receipt-printer" aria-hidden="true"><span /><i /><span /></div>
      <article className="receipt-paper">
        <header className="receipt-head"><p>MEALY</p><h2 id="receipt-title">Wocheneinkauf</h2><span>KW {String(isoWeek(monday)).padStart(2, '0')} · {dateText(monday)}</span></header>
        <div className="receipt-rule" aria-hidden="true" />
        <ul className="receipt-items">{currentWeekItems.length ? currentWeekItems.map((item, index) => <li className={item.done ? 'is-done' : ''} key={`${item.key || item.name}-${index}`} style={{ '--receipt-order': index } as CSSProperties}><span>{item.name}</span><b>{item.qty || '–'}</b></li>) : <li className="receipt-empty">Noch keine Einträge</li>}</ul>
        <div className="receipt-rule" aria-hidden="true" />
        <footer className="receipt-foot"><span>{currentWeekItems.length} Artikel</span><b>{currentWeekItems.filter(item => item.done).length} erledigt</b></footer>
      </article>
      <div className="receipt-actions"><button type="button" className="receipt-cancel" onClick={() => setReceiptOpen(false)}>Schließen</button><button type="button" className="receipt-export" onClick={exportReceiptImage}><ShareIcon />Exportieren</button></div>
    </section></div>}

    {scheduleNotice && <div className="schedule-toast" role="status" aria-live="polite"><span className="schedule-toast-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4.2 4.2L19 6.5" /></svg></span><span>{scheduleNotice}</span></div>}

    {dragRecipe && dragPicker && <div className={`recipe-week-picker-backdrop${dropConfirm !== null ? ' is-confirming' : ''}`} onClick={closeDragSheet}>
      <p className="recipe-week-picker-caption" aria-live="polite"><b>{dragRecipe.name}</b><span>{dragDay !== null ? dayNames[dragDay] : 'Auf einen Tag ziehen'}</span></p>
      <section className="recipe-week-picker" style={{ left: dragPicker.center.x, top: dragPicker.center.y, '--chosen-x': `${dropConfirm !== null ? dragPicker.items[dropConfirm].x : 0}px`, '--chosen-y': `${dropConfirm !== null ? dragPicker.items[dropConfirm].y : 0}px` } as CSSProperties} role="dialog" aria-modal="true" aria-label={`Wochentag für ${dragRecipe.name} auswählen`} onClick={event => event.stopPropagation()}>
        <div className={`recipe-week-picker-center${dragDay !== null ? ' is-aiming' : ''}`} style={{ background: dragRecipe.color }}>{dragRecipe.imageUrl ? <img draggable="false" src={dragRecipe.imageUrl} alt="" /> : <NavIcon view="recipes" />}</div>
        {dayNames.map((day, index) => {
          const offset = dragPicker.items[index];
          const dayHasRecipe = (plans[localDateKey(weekDate(index))] || []).some(id => recipes.some(recipe => recipe.id === id));
          return <button type="button" key={day} style={{ '--x': `${offset.x}px`, '--y': `${offset.y}px`, '--order': index } as CSSProperties} className={`recipe-week-picker-day${dayHasRecipe ? ' has-recipe' : ''}${dragDay === index ? ' is-selected' : ''}${dropConfirm === index ? ' is-chosen' : ''}`} aria-label={`${day}${dayHasRecipe ? ', schon ein Gericht geplant' : ''}`} onClick={() => confirmDrop(dragRecipe, index)}>{day.slice(0, 2)}</button>;
        })}
      </section>
    </div>}

    {modalMode && <div className={`modalback open recipe-dialog-backdrop${modalMode === 'new' || modalMode === 'edit' ? ' editor-modal-backdrop' : ''}${modalMode === 'view' ? ' recipe-detail-backdrop' : ''}`} onClick={() => setModalMode(null)}><section className={`modal recipe-dialog-modal${modalMode === 'new' || modalMode === 'edit' ? ' editor-modal' : ''}${modalMode === 'view' ? ' recipe-detail-modal' : ''}${sheetIsDragging ? ' is-sheet-dragging' : ''}${sheetExpanded ? ' is-sheet-expanded' : ''}`} style={sheetDragOffset ? { transform: `translateY(${sheetDragOffset}px)` } : undefined} role="dialog" aria-modal="true" aria-label={modalMode === 'new' ? 'Neues Rezept' : modalMode === 'edit' ? 'Rezept bearbeiten' : undefined} aria-labelledby={modalMode === 'view' ? 'recipe-detail-title' : undefined} onClick={event => event.stopPropagation()}><div className="modal-scroll-area">
      {modalMode === 'view' && activeRecipe && <>
        <div className="recipe-detail-grab" aria-hidden="true" onPointerDown={startSheetDrag} onPointerMove={moveSheetDrag} onPointerUp={endSheetDrag} onPointerCancel={endSheetDrag} />
        <header className="recipe-detail-head" onPointerDown={startSheetDrag} onPointerMove={moveSheetDrag} onPointerUp={endSheetDrag} onPointerCancel={endSheetDrag}><div className="recipe-detail-top-actions"><button className="detail-icon-button recipe-detail-close" onClick={() => openEditRecipe(activeRecipe)} aria-label="Rezept bearbeiten"><PencilIcon /></button><button className="detail-icon-button recipe-detail-close" onClick={() => setModalMode(null)} aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button></div><div className="recipe-detail-summary"><div className="recipe-detail-icon" style={{ background: activeRecipe.color }}>{activeRecipe.imageUrl ? <img src={activeRecipe.imageUrl} alt={`Foto von ${activeRecipe.name}`} /> : <NavIcon view="recipes" />}</div><div className="recipe-detail-copy"><p className="recipe-detail-kicker">Rezept</p><h2 id="recipe-detail-title">{activeRecipe.name}</h2><p>{activeRecipe.time} · {activeRecipe.ingredients.length} Zutaten</p></div></div></header>
        <section className="recipe-detail-section"><h3>Zutaten</h3>{activeRecipe.ingredients.map(([name, amount]) => <div className="ingredient" key={`${name}-${amount}`}>{name}<span>{amount}</span></div>)}</section>
      </>}
      {(modalMode === 'new' || modalMode === 'edit') && <>
        <div className="recipe-editor-grab" aria-hidden="true" onPointerDown={startSheetDrag} onPointerMove={moveSheetDrag} onPointerUp={endSheetDrag} onPointerCancel={endSheetDrag} />
        <header className="recipe-detail-head recipe-editor-detail-head" onPointerDown={startSheetDrag} onPointerMove={moveSheetDrag} onPointerUp={endSheetDrag} onPointerCancel={endSheetDrag}><div className="recipe-detail-top-actions"><button className="detail-icon-button recipe-detail-close" onClick={() => setModalMode(null)} aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button></div><label className={`recipe-detail-icon recipe-editor-photo-icon${imagePreview ? ' has-image' : ''}`} aria-label="Rezeptfoto auswählen">{imagePreview ? <img src={imagePreview} alt="Vorschau des Rezeptfotos" /> : <PhotoIcon />}<input className="recipe-photo-input" type="file" accept="image/*" aria-label="Rezeptfoto auswählen" onChange={event => { const file = event.target.files?.[0]; if (!file) return; if (!file.type.startsWith('image/')) { setDataError('Bitte wähle eine Bilddatei.'); return; } if (file.size > 8 * 1024 * 1024) { setDataError('Das Bild darf höchstens 8 MB groß sein.'); return; } setFormImage(file); setImagePreview(URL.createObjectURL(file)); }} /><span className="recipe-editor-photo-edit" aria-hidden="true"><PhotoIcon /></span></label><label className="recipe-detail-name-field"><input form="recipe-editor-form" className="recipe-name-input" required value={formName} onChange={event => setFormName(event.target.value)} placeholder="Rezeptname" aria-label="Rezeptname" /></label><p>{(['schnell', 'mittel', 'lang'] as const)[formTimeLevel]} · {formIngredients.filter(([name]) => name.trim()).length} Zutaten</p></header>
        <form id="recipe-editor-form" className="recipe-form recipe-detail-editor-form" onSubmit={saveRecipe}>
          <fieldset className="time-slider-field recipe-editor-time"><legend className="eyebrow">ZUBEREITUNGSZEIT</legend><div className={`adaptive-time-slider level-${formTimeLevel}`}><div className="time-slider-dots" aria-hidden="true"><i /><i /><i /></div><input aria-label="Zubereitungszeit" type="range" min="0" max="2" step="1" value={formTimeLevel} onChange={event => setFormTimeLevel(Number(event.target.value))} /><span className="time-slider-thumb" aria-hidden="true"><i /></span></div><div className="time-slider-labels" aria-hidden="true"><span>schnell</span><span>mittel</span><span>lang</span></div></fieldset>
          <section className="recipe-detail-section recipe-editor-ingredients"><h3>Zutaten</h3><div className="ingredient-edit-list">{formIngredients.map(([name, amount], index) => <div className="ingredient-edit-row" key={index}>
            <input ref={element => { ingredientInputRefs.current[index] = element; }} className="ingredient-name" aria-label={`Zutat ${index + 1}`} placeholder="Zutat" value={name} onChange={event => setFormIngredients(previous => previous.map((row, i) => i === index ? [event.target.value, row[1]] : row))} onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); advanceIngredientInput(index); } }} />
            <input ref={element => { ingredientQuantityRefs.current[index] = element; }} className="ingredient-quantity" aria-label={`Menge für ${name || `Zutat ${index + 1}`}`} placeholder="Menge" value={amount} onChange={event => setFormIngredients(previous => previous.map((row, i) => i === index ? [row[0], event.target.value] : row))} onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); advanceIngredientQuantity(index); } }} />
            <button type="button" aria-label={`${name || 'Zutat'} entfernen`} onClick={() => setFormIngredients(previous => previous.length === 1 ? [['', '']] : previous.filter((_, i) => i !== index))}>×</button>
          </div>)}</div><button type="button" className="add-ingredient" onClick={() => addIngredientAfter(formIngredients.length - 1)}>＋ Zutat hinzufügen</button></section>
          <footer className="recipe-editor-actions"><button className="primary" type="submit" disabled={recipeSaving}>{recipeSaving ? 'Wird gespeichert …' : modalMode === 'new' ? 'Rezept speichern' : 'Änderungen speichern'}</button>
            {modalMode === 'edit' && activeRecipe && <button type="button" className="delete-recipe" onClick={() => deleteRecipe(activeRecipe)}>Rezept löschen</button>}</footer>
        </form>
      </>}
    </div></section></div>}
    {dayPickerRecipe && <div className="day-picker-backdrop open" onClick={() => setDayPickerRecipe(null)}><section className="day-picker" role="dialog" aria-modal="true" onClick={event => event.stopPropagation()}>
      <div className="day-picker-head"><h2>Zu welchem Tag hinzufügen?</h2><button aria-label="Schließen" onClick={() => setDayPickerRecipe(null)}>×</button></div>
      <div className="day-picker-list">{dayNames.map((day, index) => {
        const locked = Boolean(lockedDays[localDateKey(weekDate(index))]);
        return <button className="day-choice" key={day} disabled={locked} onClick={() => addMeal(dayPickerRecipe, index)}>{day}<span>{locked ? 'Kein Essen benötigt' : dateText(weekDate(index))}</span></button>;
      })}</div>
    </section></div>}
  </div>;
}
