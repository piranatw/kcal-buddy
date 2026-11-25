import type { Nutrients, SavedFood } from '../../shared/types';

/**
 * Catalog of familiar Thai dishes (plus a few everyday basics) for quick adding.
 *
 * IMPORTANT: every number below is an APPROXIMATE, rounded figure for one "typical" serving, written from
 * general nutrition knowledge (not from a lab or a specific restaurant). Real plates vary a lot with
 * portion size, oil, sugar and coconut milk. The UI always presents these as editable estimates.
 */
export interface CatalogFood extends Nutrients {
  id: string;
  /** English name */
  name: string;
  nameTh: string;
  /** Human-readable typical serving */
  portion: string;
  /** Extra search terms (romanised Thai spellings, synonyms). Lower-case. */
  aliases?: string[];
}

export const THAI_FOODS: CatalogFood[] = [
  { id: 'khao-man-gai', name: 'Hainanese chicken rice', nameTh: 'ข้าวมันไก่', portion: '1 plate', kcal: 590, proteinG: 28, carbsG: 68, fatG: 22, aliases: ['khao man gai', 'chicken rice', 'kao man kai'] },
  { id: 'pad-kra-pao-egg', name: 'Pad kra pao pork with fried egg on rice', nameTh: 'ผัดกะเพราหมูสับไข่ดาวราดข้าว', portion: '1 plate', kcal: 650, proteinG: 28, carbsG: 62, fatG: 32, aliases: ['pad kra pao', 'pad kaprao', 'gaprao', 'basil pork', 'krapow', 'kra phao'] },
  { id: 'pad-kra-pao-chicken', name: 'Pad kra pao chicken on rice', nameTh: 'ผัดกะเพราไก่ราดข้าว', portion: '1 plate', kcal: 560, proteinG: 28, carbsG: 62, fatG: 21, aliases: ['pad kra pao gai', 'basil chicken'] },
  { id: 'khao-pad', name: 'Thai fried rice (pork)', nameTh: 'ข้าวผัด', portion: '1 plate', kcal: 560, proteinG: 18, carbsG: 75, fatG: 20, aliases: ['khao pad', 'fried rice', 'khao phat'] },
  { id: 'pad-thai', name: 'Pad Thai with shrimp', nameTh: 'ผัดไทยกุ้งสด', portion: '1 plate', kcal: 540, proteinG: 22, carbsG: 70, fatG: 18, aliases: ['pad thai', 'phad thai', 'padthai'] },
  { id: 'pad-see-ew', name: 'Pad see ew', nameTh: 'ผัดซีอิ๊ว', portion: '1 plate', kcal: 580, proteinG: 22, carbsG: 80, fatG: 22, aliases: ['pad si ew', 'pad see iew', 'soy sauce noodles'] },
  { id: 'rad-na', name: 'Rad na (noodles in gravy)', nameTh: 'ราดหน้า', portion: '1 plate', kcal: 480, proteinG: 20, carbsG: 60, fatG: 17, aliases: ['rad nah', 'lad na', 'gravy noodles'] },
  { id: 'som-tam', name: 'Papaya salad (som tam Thai)', nameTh: 'ส้มตำไทย', portion: '1 plate', kcal: 150, proteinG: 4, carbsG: 24, fatG: 5, aliases: ['som tam', 'somtam', 'papaya salad', 'som tum'] },
  { id: 'tom-yum-goong', name: 'Tom yum goong (clear soup)', nameTh: 'ต้มยำกุ้งน้ำใส', portion: '1 bowl', kcal: 120, proteinG: 15, carbsG: 8, fatG: 3, aliases: ['tom yum', 'tom yam', 'tom yum kung', 'spicy shrimp soup'] },
  { id: 'tom-kha-gai', name: 'Tom kha gai (coconut chicken soup)', nameTh: 'ต้มข่าไก่', portion: '1 bowl', kcal: 280, proteinG: 16, carbsG: 8, fatG: 21, aliases: ['tom kha', 'galangal soup', 'coconut soup'] },
  { id: 'green-curry', name: 'Green curry with chicken', nameTh: 'แกงเขียวหวานไก่', portion: '1 bowl (no rice)', kcal: 340, proteinG: 20, carbsG: 12, fatG: 23, aliases: ['gaeng keow wan', 'kaeng khiao wan', 'green curry'] },
  { id: 'massaman', name: 'Massaman curry with chicken', nameTh: 'แกงมัสมั่นไก่', portion: '1 bowl (no rice)', kcal: 430, proteinG: 22, carbsG: 22, fatG: 28, aliases: ['massaman', 'matsaman', 'gaeng massaman'] },
  { id: 'moo-ping-sticky', name: 'Grilled pork skewers with sticky rice', nameTh: 'ข้าวเหนียวหมูปิ้ง', portion: '3 skewers + 1 bag rice', kcal: 480, proteinG: 24, carbsG: 50, fatG: 19, aliases: ['moo ping', 'mu ping', 'pork skewers', 'khao niao moo ping'] },
  { id: 'moo-ping', name: 'Grilled pork skewer', nameTh: 'หมูปิ้ง', portion: '1 skewer', kcal: 90, proteinG: 6, carbsG: 4, fatG: 5, aliases: ['moo ping', 'mu ping'] },
  { id: 'sticky-rice', name: 'Sticky rice', nameTh: 'ข้าวเหนียว', portion: '1 small bag (~150 g)', kcal: 220, proteinG: 4, carbsG: 49, fatG: 0.5, aliases: ['khao niao', 'khao niew', 'glutinous rice'] },
  { id: 'boat-noodles', name: 'Boat noodles (pork)', nameTh: 'ก๋วยเตี๋ยวเรือหมู', portion: '1 small bowl', kcal: 250, proteinG: 13, carbsG: 32, fatG: 7, aliases: ['kuay teow reua', 'kuay tiew ruea', 'boat noodle', 'guay tiew rua'] },
  { id: 'khao-kha-moo', name: 'Stewed pork leg on rice', nameTh: 'ข้าวขาหมู', portion: '1 plate', kcal: 700, proteinG: 32, carbsG: 62, fatG: 36, aliases: ['khao kha moo', 'khao ka moo', 'pork leg rice'] },
  { id: 'khao-moo-daeng', name: 'Red roast pork on rice', nameTh: 'ข้าวหมูแดง', portion: '1 plate', kcal: 520, proteinG: 22, carbsG: 76, fatG: 14, aliases: ['khao moo daeng', 'red pork rice', 'char siu rice'] },
  { id: 'larb-moo', name: 'Larb moo (spicy minced pork salad)', nameTh: 'ลาบหมู', portion: '1 plate (no rice)', kcal: 220, proteinG: 20, carbsG: 8, fatG: 12, aliases: ['larb', 'laab', 'lahp', 'minced pork salad'] },
  { id: 'kai-jeow', name: 'Thai omelet', nameTh: 'ไข่เจียว', portion: '2 eggs', kcal: 280, proteinG: 14, carbsG: 2, fatG: 24, aliases: ['kai jiao', 'kai jeow', 'khai jiao', 'omelette', 'omelet'] },
  { id: 'khao-kai-jeow', name: 'Omelet on rice', nameTh: 'ข้าวไข่เจียว', portion: '1 plate', kcal: 480, proteinG: 18, carbsG: 46, fatG: 25, aliases: ['khao kai jeow', 'omelet rice'] },
  { id: 'khao-tom', name: 'Rice soup with pork', nameTh: 'ข้าวต้มหมู', portion: '1 bowl', kcal: 300, proteinG: 14, carbsG: 45, fatG: 6, aliases: ['khao tom', 'rice soup'] },
  { id: 'jok', name: 'Pork rice porridge (jok)', nameTh: 'โจ๊กหมู', portion: '1 bowl', kcal: 260, proteinG: 14, carbsG: 34, fatG: 7, aliases: ['jok', 'joke', 'congee', 'rice porridge'] },
  { id: 'khanom-jeen', name: 'Rice noodles with fish curry (khanom jeen)', nameTh: 'ขนมจีนน้ำยา', portion: '1 plate', kcal: 380, proteinG: 16, carbsG: 56, fatG: 10, aliases: ['khanom jeen', 'kanom jeen', 'khanom chin'] },
  { id: 'yam-woon-sen', name: 'Glass noodle salad (yam woon sen)', nameTh: 'ยำวุ้นเส้น', portion: '1 plate', kcal: 230, proteinG: 14, carbsG: 28, fatG: 7, aliases: ['yam woon sen', 'glass noodle salad'] },
  { id: 'pad-pak-boong', name: 'Stir-fried morning glory', nameTh: 'ผัดผักบุ้งไฟแดง', portion: '1 plate', kcal: 150, proteinG: 4, carbsG: 8, fatG: 11, aliases: ['pad pak boong', 'morning glory', 'water spinach', 'pak boong'] },
  { id: 'tom-jued', name: 'Clear soup with tofu and minced pork', nameTh: 'ต้มจืดเต้าหู้หมูสับ', portion: '1 bowl', kcal: 100, proteinG: 9, carbsG: 5, fatG: 5, aliases: ['tom jued', 'tom jeud', 'clear soup', 'mild soup'] },
  { id: 'gai-yang', name: 'Grilled chicken (quarter)', nameTh: 'ไก่ย่าง', portion: '1/4 chicken', kcal: 330, proteinG: 32, carbsG: 2, fatG: 21, aliases: ['gai yang', 'kai yang', 'grilled chicken'] },
  { id: 'gai-tod', name: 'Fried chicken', nameTh: 'ไก่ทอด', portion: '1 piece', kcal: 250, proteinG: 17, carbsG: 8, fatG: 16, aliases: ['gai tod', 'kai tod', 'fried chicken'] },
  { id: 'sai-krok-isan', name: 'Isan sausage', nameTh: 'ไส้กรอกอีสาน', portion: '2 pieces', kcal: 220, proteinG: 10, carbsG: 12, fatG: 14, aliases: ['sai krok isan', 'sai grok', 'sour sausage'] },
  { id: 'roti-egg', name: 'Roti with egg', nameTh: 'โรตีไข่', portion: '1 piece', kcal: 330, proteinG: 8, carbsG: 38, fatG: 16, aliases: ['roti kai', 'roti', 'roti egg'] },
  { id: 'kluay-tod', name: 'Fried banana', nameTh: 'กล้วยทอด', portion: '1 bag (4-5 pieces)', kcal: 270, proteinG: 2, carbsG: 38, fatG: 13, aliases: ['kluay tod', 'banana fritters', 'fried bananas'] },
  { id: 'mango-sticky-rice', name: 'Mango sticky rice', nameTh: 'ข้าวเหนียวมะม่วง', portion: '1 plate', kcal: 450, proteinG: 6, carbsG: 80, fatG: 12, aliases: ['khao niao mamuang', 'khao niew mamuang', 'mango with sticky rice'] },
  { id: 'cha-yen', name: 'Thai iced tea', nameTh: 'ชาไทย', portion: '1 glass (~16 oz)', kcal: 300, proteinG: 3, carbsG: 46, fatG: 11, aliases: ['cha yen', 'cha thai', 'thai tea', 'iced tea with milk', 'ชาเย็น'] },
  { id: 'kafae-yen', name: 'Thai iced coffee', nameTh: 'กาแฟเย็น', portion: '1 glass (~16 oz)', kcal: 200, proteinG: 3, carbsG: 32, fatG: 7, aliases: ['kafae yen', 'iced coffee', 'oliang', 'o-liang'] },
  { id: 'black-coffee', name: 'Black coffee', nameTh: 'กาแฟดำ', portion: '1 cup', kcal: 5, proteinG: 0.3, carbsG: 0, fatG: 0, aliases: ['americano', 'coffee', 'กาแฟ'] },
  { id: 'milk', name: 'Milk', nameTh: 'นมสด', portion: '1 glass (240 ml)', kcal: 150, proteinG: 8, carbsG: 12, fatG: 8, aliases: ['fresh milk', 'nom sod', 'whole milk'] },
  { id: 'soft-drink', name: 'Soft drink', nameTh: 'น้ำอัดลม', portion: '1 can (325 ml)', kcal: 140, proteinG: 0, carbsG: 35, fatG: 0, aliases: ['cola', 'soda', 'coke', 'pepsi'] },
  { id: 'rice', name: 'Steamed rice', nameTh: 'ข้าวสวย', portion: '1 cup (~160 g)', kcal: 205, proteinG: 4, carbsG: 45, fatG: 0.5, aliases: ['khao suay', 'white rice', 'jasmine rice', 'rice'] },
  { id: 'boiled-egg', name: 'Boiled egg', nameTh: 'ไข่ต้ม', portion: '1 egg', kcal: 78, proteinG: 6, carbsG: 0.6, fatG: 5, aliases: ['kai tom', 'hard boiled egg', 'egg'] },
  { id: 'fried-egg', name: 'Fried egg', nameTh: 'ไข่ดาว', portion: '1 egg', kcal: 90, proteinG: 6, carbsG: 0.4, fatG: 7, aliases: ['kai dao', 'sunny side up', 'egg'] },
  { id: 'banana', name: 'Banana', nameTh: 'กล้วยหอม', portion: '1 medium', kcal: 105, proteinG: 1.3, carbsG: 27, fatG: 0.4, aliases: ['kluay hom', 'kluay', 'fruit'] },
  { id: 'toast-wholewheat', name: 'Whole-wheat toast', nameTh: 'ขนมปังโฮลวีท', portion: '2 slices', kcal: 160, proteinG: 8, carbsG: 28, fatG: 2, aliases: ['bread', 'toast', 'ขนมปัง'] },
  { id: 'oatmeal', name: 'Oatmeal', nameTh: 'ข้าวโอ๊ต', portion: '1 bowl (cooked)', kcal: 160, proteinG: 6, carbsG: 28, fatG: 3, aliases: ['oats', 'porridge', 'khao oat'] },
  { id: 'mixed-salad', name: 'Mixed vegetable salad', nameTh: 'สลัดผัก', portion: '1 bowl, light dressing', kcal: 120, proteinG: 3, carbsG: 10, fatG: 8, aliases: ['salad', 'green salad', 'veggies', 'ผักสด'] },
];

/** Lower-case, strip Latin diacritics and Thai tone marks/thanthakhat so spellings match loosely. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // Latin combining marks
    .replace(/[็-์]/g, '') // Thai maitaikhu, tone marks, thanthakhat
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface FoodSuggestion extends Nutrients {
  /** Stable key for lists. Saved foods use their saved id, catalog items their catalog id. */
  key: string;
  origin: 'saved' | 'catalog';
  /** Id in savedFoods when origin === 'saved'. */
  savedFoodId?: string;
  name: string;
  nameTh?: string;
  portion: string;
}

export function catalogToSuggestion(c: CatalogFood): FoodSuggestion {
  return { key: `catalog:${c.id}`, origin: 'catalog', name: c.name, nameTh: c.nameTh, portion: c.portion, kcal: c.kcal, proteinG: c.proteinG, carbsG: c.carbsG, fatG: c.fatG };
}
export function savedToSuggestion(f: SavedFood): FoodSuggestion {
  return { key: `saved:${f.id}`, origin: 'saved', savedFoodId: f.id, name: f.name, nameTh: f.nameTh, portion: f.portion, kcal: f.kcal, proteinG: f.proteinG, carbsG: f.carbsG, fatG: f.fatG };
}

function matches(haystack: string, tokens: string[]): boolean {
  return tokens.every((tok) => haystack.includes(tok));
}

/**
 * Search saved foods and the Thai catalog by Thai or English name (case/diacritic-insensitive, every word of the
 * query must match). Saved foods come first (most used first), then catalog items whose name starts with the query,
 * then the rest. Returns [] for an empty query.
 */
export function searchFoods(query: string, savedFoods: SavedFood[] = [], limit = 12): FoodSuggestion[] {
  const q = normalizeText(query);
  if (!q) return [];
  const tokens = q.split(' ');

  const saved = savedFoods
    .filter((f) => matches(normalizeText(`${f.name} ${f.nameTh ?? ''}`), tokens))
    .sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name))
    .map(savedToSuggestion);

  const savedNames = new Set(savedFoods.map((f) => normalizeText(f.nameTh ?? f.name)));
  const catalog = THAI_FOODS
    .map((c) => {
      const names = normalizeText(`${c.name} ${c.nameTh}`);
      const hay = `${names} ${(c.aliases ?? []).map(normalizeText).join(' ')}`;
      if (!matches(hay, tokens)) return null;
      const starts = normalizeText(c.nameTh).startsWith(q) || normalizeText(c.name).startsWith(q) || (c.aliases ?? []).some((a) => normalizeText(a).startsWith(q));
      return { c, rank: starts ? 0 : 1 };
    })
    .filter((x): x is { c: CatalogFood; rank: number } => x !== null)
    // hide catalog entries the user already has as a saved food of the same Thai name
    .filter(({ c }) => !savedNames.has(normalizeText(c.nameTh)))
    .sort((a, b) => a.rank - b.rank)
    .map(({ c }) => catalogToSuggestion(c));

  return [...saved, ...catalog].slice(0, limit);
}
