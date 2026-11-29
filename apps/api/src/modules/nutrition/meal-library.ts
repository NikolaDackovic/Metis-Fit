import type { DietRestriction, MealPlanContent } from '@grit/validation';

/**
 * Rule-based daily meal plan (no AI): a library of simple meals built from known ingredients.
 * Every ingredient knows what it is (fish, meat, pork, dairy, eggs, gluten, nuts), so a plan never
 * contains something the member said they do not eat, in any meal. Portions are scaled to the
 * member's daily calories, and the three options per meal change from day to day.
 */
type Tag = 'fish' | 'meat' | 'pork' | 'dairy' | 'eggs' | 'gluten' | 'nuts';
type Lang = 'sr' | 'en' | 'ru' | 'de' | 'es' | 'fr' | 'it' | 'ar' | 'zh';
type Names = Record<Lang, string>;
const N = (
  sr: string,
  en: string,
  ru: string,
  de: string,
  es: string,
  fr: string,
  it: string,
  ar: string,
  zh: string,
): Names => ({ sr, en, ru, de, es, fr, it, ar, zh });

/** Per 100 g: kcal, protein. `piece` = grams of one piece, shown as a count. */
interface Ingredient {
  kcal: number;
  protein: number;
  tags: Tag[];
  name: Names;
  piece?: number;
}
const I: Record<string, Ingredient> = {
  oats: {
    kcal: 389,
    protein: 17,
    tags: ['gluten'],
    name: N(
      'Ovsene pahuljice',
      'Oats',
      'Овсяные хлопья',
      'Haferflocken',
      'Avena',
      "Flocons d'avoine",
      "Fiocchi d'avena",
      'شوفان',
      '燕麦片',
    ),
  },
  milk: {
    kcal: 46,
    protein: 3.4,
    tags: ['dairy'],
    name: N('Mleko', 'Milk', 'Молоко', 'Milch', 'Leche', 'Lait', 'Latte', 'حليب', '牛奶'),
  },
  plant_milk: {
    kcal: 40,
    protein: 1,
    tags: [],
    name: N(
      'Biljno mleko',
      'Plant milk',
      'Растительное молоко',
      'Pflanzenmilch',
      'Bebida vegetal',
      'Lait végétal',
      'Latte vegetale',
      'حليب نباتي',
      '植物奶',
    ),
  },
  banana: {
    kcal: 89,
    protein: 1.1,
    tags: [],
    piece: 120,
    name: N('Banana', 'Banana', 'Банан', 'Banane', 'Plátano', 'Banane', 'Banana', 'موز', '香蕉'),
  },
  fruit: {
    kcal: 52,
    protein: 0.4,
    tags: [],
    piece: 150,
    name: N(
      'Voće (jabuka, kruška)',
      'Fruit (apple, pear)',
      'Фрукт (яблоко, груша)',
      'Obst (Apfel, Birne)',
      'Fruta (manzana, pera)',
      'Fruit (pomme, poire)',
      'Frutta (mela, pera)',
      'فاكهة (تفاح، كمثرى)',
      '水果（苹果、梨）',
    ),
  },
  berries: {
    kcal: 50,
    protein: 0.7,
    tags: [],
    name: N(
      'Bobičasto voće',
      'Berries',
      'Ягоды',
      'Beeren',
      'Frutos rojos',
      'Fruits rouges',
      'Frutti di bosco',
      'توت',
      '浆果',
    ),
  },
  peanut_butter: {
    kcal: 588,
    protein: 25,
    tags: ['nuts'],
    name: N(
      'Kikiriki puter',
      'Peanut butter',
      'Арахисовая паста',
      'Erdnussbutter',
      'Crema de cacahuete',
      'Beurre de cacahuète',
      'Burro di arachidi',
      'زبدة الفول السوداني',
      '花生酱',
    ),
  },
  eggs: {
    kcal: 143,
    protein: 12.6,
    tags: ['eggs'],
    piece: 55,
    name: N('Jaja', 'Eggs', 'Яйца', 'Eier', 'Huevos', 'Œufs', 'Uova', 'بيض', '鸡蛋'),
  },
  bread: {
    kcal: 247,
    protein: 13,
    tags: ['gluten'],
    name: N(
      'Integralni hleb',
      'Wholegrain bread',
      'Цельнозерновой хлеб',
      'Vollkornbrot',
      'Pan integral',
      'Pain complet',
      'Pane integrale',
      'خبز أسمر',
      '全麦面包',
    ),
  },
  cheese: {
    kcal: 350,
    protein: 25,
    tags: ['dairy'],
    name: N('Sir', 'Cheese', 'Сыр', 'Käse', 'Queso', 'Fromage', 'Formaggio', 'جبن', '奶酪'),
  },
  vegetables: {
    kcal: 25,
    protein: 1.5,
    tags: [],
    name: N(
      'Povrće',
      'Vegetables',
      'Овощи',
      'Gemüse',
      'Verduras',
      'Légumes',
      'Verdure',
      'خضروات',
      '蔬菜',
    ),
  },
  salad: {
    kcal: 15,
    protein: 1.2,
    tags: [],
    name: N('Salata', 'Salad', 'Салат', 'Salat', 'Ensalada', 'Salade', 'Insalata', 'سلطة', '沙拉'),
  },
  greek_yogurt: {
    kcal: 97,
    protein: 9,
    tags: ['dairy'],
    name: N(
      'Grčki jogurt',
      'Greek yogurt',
      'Греческий йогурт',
      'Griechischer Joghurt',
      'Yogur griego',
      'Yaourt grec',
      'Yogurt greco',
      'زبادي يوناني',
      '希腊酸奶',
    ),
  },
  granola: {
    kcal: 450,
    protein: 10,
    tags: ['gluten'],
    name: N(
      'Granola',
      'Granola',
      'Гранола',
      'Granola',
      'Granola',
      'Granola',
      'Granola',
      'غرانولا',
      '格兰诺拉麦片',
    ),
  },
  tofu: {
    kcal: 76,
    protein: 8,
    tags: [],
    name: N('Tofu', 'Tofu', 'Тофу', 'Tofu', 'Tofu', 'Tofu', 'Tofu', 'توفو', '豆腐'),
  },
  olive_oil: {
    kcal: 884,
    protein: 0,
    tags: [],
    name: N(
      'Maslinovo ulje',
      'Olive oil',
      'Оливковое масло',
      'Olivenöl',
      'Aceite de oliva',
      "Huile d'olive",
      "Olio d'oliva",
      'زيت زيتون',
      '橄榄油',
    ),
  },
  pumpkin_seeds: {
    kcal: 559,
    protein: 30,
    tags: [],
    name: N(
      'Semenke bundeve',
      'Pumpkin seeds',
      'Тыквенные семечки',
      'Kürbiskerne',
      'Pipas de calabaza',
      'Graines de courge',
      'Semi di zucca',
      'بذور اليقطين',
      '南瓜籽',
    ),
  },
  avocado: {
    kcal: 160,
    protein: 2,
    tags: [],
    name: N(
      'Avokado',
      'Avocado',
      'Авокадо',
      'Avocado',
      'Aguacate',
      'Avocat',
      'Avocado',
      'أفوكادو',
      '牛油果',
    ),
  },
  cottage_cheese: {
    kcal: 98,
    protein: 11,
    tags: ['dairy'],
    name: N(
      'Posni sir',
      'Cottage cheese',
      'Творог',
      'Hüttenkäse',
      'Requesón',
      'Cottage cheese',
      'Fiocchi di latte',
      'جبن قريش',
      '茅屋奶酪',
    ),
  },
  buckwheat: {
    kcal: 92,
    protein: 3.4,
    tags: [],
    name: N(
      'Heljda (kuvana)',
      'Buckwheat (cooked)',
      'Гречка (варёная)',
      'Buchweizen (gekocht)',
      'Trigo sarraceno (cocido)',
      'Sarrasin (cuit)',
      'Grano saraceno (cotto)',
      'حنطة سوداء (مطبوخة)',
      '荞麦（熟）',
    ),
  },
  chicken: {
    kcal: 165,
    protein: 31,
    tags: ['meat'],
    name: N(
      'Piletina',
      'Chicken breast',
      'Куриная грудка',
      'Hähnchenbrust',
      'Pechuga de pollo',
      'Blanc de poulet',
      'Petto di pollo',
      'صدر دجاج',
      '鸡胸肉',
    ),
  },
  turkey: {
    kcal: 135,
    protein: 29,
    tags: ['meat'],
    name: N(
      'Ćuretina',
      'Turkey',
      'Индейка',
      'Pute',
      'Pavo',
      'Dinde',
      'Tacchino',
      'ديك رومي',
      '火鸡肉',
    ),
  },
  beef: {
    kcal: 250,
    protein: 26,
    tags: ['meat'],
    name: N(
      'Junetina',
      'Beef',
      'Говядина',
      'Rindfleisch',
      'Ternera',
      'Bœuf',
      'Manzo',
      'لحم بقر',
      '牛肉',
    ),
  },
  pork: {
    kcal: 200,
    protein: 27,
    tags: ['meat', 'pork'],
    name: N(
      'Svinjski file',
      'Pork loin',
      'Свиная вырезка',
      'Schweinefilet',
      'Lomo de cerdo',
      'Filet de porc',
      'Lonza di maiale',
      'لحم خنزير',
      '猪里脊',
    ),
  },
  salmon: {
    kcal: 208,
    protein: 20,
    tags: ['fish'],
    name: N('Losos', 'Salmon', 'Лосось', 'Lachs', 'Salmón', 'Saumon', 'Salmone', 'سلمون', '三文鱼'),
  },
  tuna: {
    kcal: 116,
    protein: 26,
    tags: ['fish'],
    name: N('Tunjevina', 'Tuna', 'Тунец', 'Thunfisch', 'Atún', 'Thon', 'Tonno', 'تونة', '金枪鱼'),
  },
  white_fish: {
    kcal: 90,
    protein: 19,
    tags: ['fish'],
    name: N(
      'Bela riba (oslić)',
      'White fish (hake)',
      'Белая рыба (хек)',
      'Weißfisch (Seehecht)',
      'Pescado blanco (merluza)',
      'Poisson blanc (merlu)',
      'Pesce bianco (nasello)',
      'سمك أبيض',
      '白鱼（鳕鱼）',
    ),
  },
  rice: {
    kcal: 130,
    protein: 2.7,
    tags: [],
    name: N(
      'Pirinač (kuvan)',
      'Rice (cooked)',
      'Рис (варёный)',
      'Reis (gekocht)',
      'Arroz (cocido)',
      'Riz (cuit)',
      'Riso (cotto)',
      'أرز (مطبوخ)',
      '米饭',
    ),
  },
  pasta: {
    kcal: 158,
    protein: 5.8,
    tags: ['gluten'],
    name: N(
      'Testenina (kuvana)',
      'Pasta (cooked)',
      'Макароны (варёные)',
      'Nudeln (gekocht)',
      'Pasta (cocida)',
      'Pâtes (cuites)',
      'Pasta (cotta)',
      'معكرونة (مطبوخة)',
      '意面（熟）',
    ),
  },
  potatoes: {
    kcal: 77,
    protein: 2,
    tags: [],
    name: N(
      'Krompir',
      'Potatoes',
      'Картофель',
      'Kartoffeln',
      'Patatas',
      'Pommes de terre',
      'Patate',
      'بطاطس',
      '土豆',
    ),
  },
  sweet_potato: {
    kcal: 86,
    protein: 1.6,
    tags: [],
    name: N(
      'Batat',
      'Sweet potato',
      'Батат',
      'Süßkartoffel',
      'Boniato',
      'Patate douce',
      'Patata dolce',
      'بطاطا حلوة',
      '红薯',
    ),
  },
  quinoa: {
    kcal: 120,
    protein: 4.4,
    tags: [],
    name: N(
      'Kinoa (kuvana)',
      'Quinoa (cooked)',
      'Киноа (варёная)',
      'Quinoa (gekocht)',
      'Quinoa (cocida)',
      'Quinoa (cuit)',
      'Quinoa (cotta)',
      'كينوا (مطبوخة)',
      '藜麦（熟）',
    ),
  },
  lentils: {
    kcal: 116,
    protein: 9,
    tags: [],
    name: N(
      'Sočivo (kuvano)',
      'Lentils (cooked)',
      'Чечевица (варёная)',
      'Linsen (gekocht)',
      'Lentejas (cocidas)',
      'Lentilles (cuites)',
      'Lenticchie (cotte)',
      'عدس (مطبوخ)',
      '扁豆（熟）',
    ),
  },
  chickpeas: {
    kcal: 164,
    protein: 8.9,
    tags: [],
    name: N(
      'Leblebija (kuvana)',
      'Chickpeas (cooked)',
      'Нут (варёный)',
      'Kichererbsen (gekocht)',
      'Garbanzos (cocidos)',
      'Pois chiches (cuits)',
      'Ceci (cotti)',
      'حمص (مطبوخ)',
      '鹰嘴豆（熟）',
    ),
  },
  beans: {
    kcal: 127,
    protein: 8.7,
    tags: [],
    name: N(
      'Pasulj (kuvan)',
      'Beans (cooked)',
      'Фасоль (варёная)',
      'Bohnen (gekocht)',
      'Alubias (cocidas)',
      'Haricots (cuits)',
      'Fagioli (cotti)',
      'فاصوليا (مطبوخة)',
      '豆子（熟）',
    ),
  },
  tomato_sauce: {
    kcal: 30,
    protein: 1.5,
    tags: [],
    name: N(
      'Paradajz sos',
      'Tomato sauce',
      'Томатный соус',
      'Tomatensoße',
      'Salsa de tomate',
      'Sauce tomate',
      'Salsa di pomodoro',
      'صلصة طماطم',
      '番茄酱汁',
    ),
  },
  walnuts: {
    kcal: 654,
    protein: 15,
    tags: ['nuts'],
    name: N(
      'Orasi',
      'Walnuts',
      'Грецкие орехи',
      'Walnüsse',
      'Nueces',
      'Noix',
      'Noci',
      'جوز',
      '核桃',
    ),
  },
  almonds: {
    kcal: 579,
    protein: 21,
    tags: ['nuts'],
    name: N(
      'Bademi',
      'Almonds',
      'Миндаль',
      'Mandeln',
      'Almendras',
      'Amandes',
      'Mandorle',
      'لوز',
      '杏仁',
    ),
  },
  whey: {
    kcal: 380,
    protein: 80,
    tags: ['dairy'],
    name: N(
      'Protein (surutka)',
      'Whey protein',
      'Сывороточный протеин',
      'Whey-Protein',
      'Proteína whey',
      'Protéine whey',
      'Proteine whey',
      'بروتين مصل اللبن',
      '乳清蛋白',
    ),
  },
  rice_cakes: {
    kcal: 387,
    protein: 8,
    tags: [],
    name: N(
      'Pirinčane galete',
      'Rice cakes',
      'Рисовые хлебцы',
      'Reiswaffeln',
      'Tortitas de arroz',
      'Galettes de riz',
      'Gallette di riso',
      'كعك الأرز',
      '米饼',
    ),
  },
  hummus: {
    kcal: 166,
    protein: 8,
    tags: [],
    name: N(
      'Humus',
      'Hummus',
      'Хумус',
      'Hummus',
      'Hummus',
      'Houmous',
      'Hummus',
      'حمص بالطحينة',
      '鹰嘴豆泥',
    ),
  },
  tortilla: {
    kcal: 300,
    protein: 8,
    tags: ['gluten'],
    name: N(
      'Tortilja',
      'Tortilla wrap',
      'Тортилья',
      'Tortilla',
      'Tortilla de trigo',
      'Tortilla',
      'Piadina',
      'خبز التورتيلا',
      '墨西哥卷饼皮',
    ),
  },
  kefir: {
    kcal: 41,
    protein: 3.6,
    tags: ['dairy'],
    name: N('Kefir', 'Kefir', 'Кефир', 'Kefir', 'Kéfir', 'Kéfir', 'Kefir', 'كفير', '开菲尔'),
  },
};

type Slot = 'breakfast' | 'lunch' | 'snack' | 'dinner';
interface Meal {
  slot: Slot;
  title: Names;
  items: Array<[keyof typeof I, number]>;
}
const M = (slot: Slot, title: Names, items: Meal['items']): Meal => ({ slot, title, items });

const MEALS: Meal[] = [
  M(
    'breakfast',
    N(
      'Ovsena kaša sa bananom',
      'Oatmeal with banana',
      'Овсянка с бананом',
      'Haferbrei mit Banane',
      'Avena con plátano',
      'Porridge à la banane',
      'Porridge con banana',
      'شوفان بالموز',
      '香蕉燕麦粥',
    ),
    [
      ['oats', 70],
      ['milk', 300],
      ['banana', 120],
      ['peanut_butter', 15],
    ],
  ),
  M(
    'breakfast',
    N(
      'Jaja i integralni hleb',
      'Eggs on wholegrain toast',
      'Яйца с цельнозерновым хлебом',
      'Eier mit Vollkornbrot',
      'Huevos con pan integral',
      'Œufs et pain complet',
      'Uova e pane integrale',
      'بيض مع خبز أسمر',
      '鸡蛋配全麦面包',
    ),
    [
      ['eggs', 165],
      ['bread', 70],
      ['cheese', 30],
      ['vegetables', 100],
    ],
  ),
  M(
    'breakfast',
    N(
      'Grčki jogurt sa voćem i granolom',
      'Greek yogurt with berries and granola',
      'Греческий йогурт с ягодами и гранолой',
      'Griechischer Joghurt mit Beeren und Granola',
      'Yogur griego con frutos rojos y granola',
      'Yaourt grec, fruits rouges et granola',
      'Yogurt greco con frutti di bosco e granola',
      'زبادي يوناني مع توت وغرانولا',
      '希腊酸奶配浆果和麦片',
    ),
    [
      ['greek_yogurt', 250],
      ['berries', 100],
      ['granola', 40],
    ],
  ),
  M(
    'breakfast',
    N(
      'Tofu kajgana sa povrćem',
      'Tofu scramble with vegetables',
      'Скрэмбл из тофу с овощами',
      'Tofu-Rührei mit Gemüse',
      'Revuelto de tofu con verduras',
      'Brouillade de tofu aux légumes',
      'Tofu strapazzato con verdure',
      'توفو مخفوق مع خضار',
      '蔬菜炒豆腐',
    ),
    [
      ['tofu', 200],
      ['vegetables', 150],
      ['bread', 60],
      ['olive_oil', 10],
    ],
  ),
  M(
    'breakfast',
    N(
      'Ovsena kaša sa biljnim mlekom i semenkama',
      'Oatmeal with plant milk and seeds',
      'Овсянка на растительном молоке с семечками',
      'Haferbrei mit Pflanzenmilch und Kernen',
      'Avena con bebida vegetal y semillas',
      'Porridge au lait végétal et graines',
      'Porridge con latte vegetale e semi',
      'شوفان بحليب نباتي وبذور',
      '植物奶燕麦粥配籽',
    ),
    [
      ['oats', 70],
      ['plant_milk', 300],
      ['fruit', 150],
      ['pumpkin_seeds', 15],
    ],
  ),
  M(
    'breakfast',
    N(
      'Kajgana sa avokadom',
      'Scrambled eggs with avocado',
      'Яичница с авокадо',
      'Rührei mit Avocado',
      'Huevos revueltos con aguacate',
      'Œufs brouillés et avocat',
      'Uova strapazzate con avocado',
      'بيض مخفوق مع أفوكادو',
      '牛油果炒蛋',
    ),
    [
      ['eggs', 165],
      ['avocado', 70],
      ['bread', 50],
      ['vegetables', 100],
    ],
  ),
  M(
    'breakfast',
    N(
      'Posni sir sa voćem i ovsenim',
      'Cottage cheese with fruit and oats',
      'Творог с фруктами и овсянкой',
      'Hüttenkäse mit Obst und Hafer',
      'Requesón con fruta y avena',
      'Cottage cheese, fruits et avoine',
      'Fiocchi di latte con frutta e avena',
      'جبن قريش مع فاكهة وشوفان',
      '茅屋奶酪配水果燕麦',
    ),
    [
      ['cottage_cheese', 250],
      ['fruit', 150],
      ['oats', 30],
    ],
  ),
  M(
    'breakfast',
    N(
      'Heljda sa bananom i semenkama',
      'Buckwheat with banana and seeds',
      'Гречка с бананом и семечками',
      'Buchweizen mit Banane und Kernen',
      'Trigo sarraceno con plátano y semillas',
      'Sarrasin, banane et graines',
      'Grano saraceno con banana e semi',
      'حنطة سوداء مع موز وبذور',
      '荞麦配香蕉和籽',
    ),
    [
      ['buckwheat', 250],
      ['plant_milk', 200],
      ['banana', 120],
      ['pumpkin_seeds', 15],
    ],
  ),

  M(
    'lunch',
    N(
      'Piletina sa pirinčem i salatom',
      'Chicken with rice and salad',
      'Курица с рисом и салатом',
      'Hähnchen mit Reis und Salat',
      'Pollo con arroz y ensalada',
      'Poulet, riz et salade',
      'Pollo con riso e insalata',
      'دجاج مع أرز وسلطة',
      '鸡肉配米饭沙拉',
    ),
    [
      ['chicken', 150],
      ['rice', 200],
      ['salad', 150],
      ['olive_oil', 10],
    ],
  ),
  M(
    'lunch',
    N(
      'Junetina sa krompirom',
      'Beef with potatoes',
      'Говядина с картофелем',
      'Rindfleisch mit Kartoffeln',
      'Ternera con patatas',
      'Bœuf et pommes de terre',
      'Manzo con patate',
      'لحم بقر مع بطاطس',
      '牛肉配土豆',
    ),
    [
      ['beef', 150],
      ['potatoes', 300],
      ['salad', 150],
    ],
  ),
  M(
    'lunch',
    N(
      'Ćuretina sa testeninom',
      'Turkey with pasta',
      'Индейка с макаронами',
      'Pute mit Nudeln',
      'Pavo con pasta',
      'Dinde et pâtes',
      'Tacchino con pasta',
      'ديك رومي مع معكرونة',
      '火鸡肉意面',
    ),
    [
      ['turkey', 150],
      ['pasta', 200],
      ['tomato_sauce', 100],
    ],
  ),
  M(
    'lunch',
    N(
      'Losos sa batatom',
      'Salmon with sweet potato',
      'Лосось с бататом',
      'Lachs mit Süßkartoffel',
      'Salmón con boniato',
      'Saumon et patate douce',
      'Salmone con patata dolce',
      'سلمون مع بطاطا حلوة',
      '三文鱼配红薯',
    ),
    [
      ['salmon', 150],
      ['sweet_potato', 250],
      ['vegetables', 150],
    ],
  ),
  M(
    'lunch',
    N(
      'Varivo od sočiva',
      'Lentil stew',
      'Рагу из чечевицы',
      'Linseneintopf',
      'Guiso de lentejas',
      'Ragoût de lentilles',
      'Zuppa di lenticchie',
      'يخنة العدس',
      '扁豆炖菜',
    ),
    [
      ['lentils', 300],
      ['vegetables', 150],
      ['bread', 50],
      ['olive_oil', 10],
    ],
  ),
  M(
    'lunch',
    N(
      'Kinoa sa leblebijom i povrćem',
      'Quinoa with chickpeas and vegetables',
      'Киноа с нутом и овощами',
      'Quinoa mit Kichererbsen und Gemüse',
      'Quinoa con garbanzos y verduras',
      'Quinoa, pois chiches et légumes',
      'Quinoa con ceci e verdure',
      'كينوا مع حمص وخضار',
      '藜麦鹰嘴豆蔬菜',
    ),
    [
      ['quinoa', 200],
      ['chickpeas', 150],
      ['vegetables', 150],
      ['olive_oil', 10],
    ],
  ),
  M(
    'lunch',
    N(
      'Tunjevina sa krompirom i salatom',
      'Tuna with potatoes and salad',
      'Тунец с картофелем и салатом',
      'Thunfisch mit Kartoffeln und Salat',
      'Atún con patatas y ensalada',
      'Thon, pommes de terre et salade',
      'Tonno con patate e insalata',
      'تونة مع بطاطس وسلطة',
      '金枪鱼土豆沙拉',
    ),
    [
      ['tuna', 120],
      ['potatoes', 250],
      ['salad', 150],
      ['olive_oil', 10],
    ],
  ),
  M(
    'lunch',
    N(
      'Svinjski file sa heljdom',
      'Pork loin with buckwheat',
      'Свинина с гречкой',
      'Schweinefilet mit Buchweizen',
      'Lomo de cerdo con trigo sarraceno',
      'Filet de porc et sarrasin',
      'Lonza con grano saraceno',
      'لحم خنزير مع حنطة سوداء',
      '猪里脊配荞麦',
    ),
    [
      ['pork', 150],
      ['buckwheat', 200],
      ['salad', 150],
    ],
  ),
  M(
    'lunch',
    N(
      'Pasulj sa povrćem',
      'Beans with vegetables',
      'Фасоль с овощами',
      'Bohnen mit Gemüse',
      'Alubias con verduras',
      'Haricots aux légumes',
      'Fagioli con verdure',
      'فاصوليا مع خضار',
      '蔬菜炖豆',
    ),
    [
      ['beans', 300],
      ['vegetables', 150],
      ['bread', 50],
    ],
  ),

  M(
    'snack',
    N(
      'Jogurt, voće i orasi',
      'Yogurt, fruit and walnuts',
      'Йогурт, фрукты и орехи',
      'Joghurt, Obst und Walnüsse',
      'Yogur, fruta y nueces',
      'Yaourt, fruit et noix',
      'Yogurt, frutta e noci',
      'زبادي وفاكهة وجوز',
      '酸奶水果核桃',
    ),
    [
      ['greek_yogurt', 200],
      ['fruit', 150],
      ['walnuts', 20],
    ],
  ),
  M(
    'snack',
    N(
      'Proteinski šejk sa bananom',
      'Protein shake with banana',
      'Протеиновый коктейль с бананом',
      'Proteinshake mit Banane',
      'Batido de proteína con plátano',
      'Shake protéiné à la banane',
      'Frullato proteico con banana',
      'مخفوق بروتين بالموز',
      '香蕉蛋白奶昔',
    ),
    [
      ['whey', 30],
      ['milk', 300],
      ['banana', 120],
    ],
  ),
  M(
    'snack',
    N(
      'Humus sa povrćem i galetama',
      'Hummus with vegetables and rice cakes',
      'Хумус с овощами и хлебцами',
      'Hummus mit Gemüse und Reiswaffeln',
      'Hummus con verduras y tortitas de arroz',
      'Houmous, légumes et galettes de riz',
      'Hummus con verdure e gallette',
      'حمص مع خضار وكعك الأرز',
      '鹰嘴豆泥配蔬菜米饼',
    ),
    [
      ['hummus', 80],
      ['vegetables', 150],
      ['rice_cakes', 30],
    ],
  ),
  M(
    'snack',
    N(
      'Sendvič sa ćuretinom',
      'Turkey sandwich',
      'Сэндвич с индейкой',
      'Puten-Sandwich',
      'Sándwich de pavo',
      'Sandwich à la dinde',
      'Panino al tacchino',
      'ساندويتش ديك رومي',
      '火鸡三明治',
    ),
    [
      ['bread', 70],
      ['turkey', 80],
      ['vegetables', 80],
    ],
  ),
  M(
    'snack',
    N(
      'Posni sir sa voćem',
      'Cottage cheese with fruit',
      'Творог с фруктами',
      'Hüttenkäse mit Obst',
      'Requesón con fruta',
      'Cottage cheese et fruit',
      'Fiocchi di latte con frutta',
      'جبن قريش مع فاكهة',
      '茅屋奶酪配水果',
    ),
    [
      ['cottage_cheese', 200],
      ['fruit', 150],
    ],
  ),
  M(
    'snack',
    N(
      'Voće i bademi',
      'Fruit and almonds',
      'Фрукты и миндаль',
      'Obst und Mandeln',
      'Fruta y almendras',
      'Fruit et amandes',
      'Frutta e mandorle',
      'فاكهة ولوز',
      '水果配杏仁',
    ),
    [
      ['fruit', 200],
      ['almonds', 25],
    ],
  ),
  M(
    'snack',
    N(
      'Kefir i jabuka',
      'Kefir and an apple',
      'Кефир и яблоко',
      'Kefir und ein Apfel',
      'Kéfir y una manzana',
      'Kéfir et une pomme',
      'Kefir e una mela',
      'كفير وتفاحة',
      '开菲尔配苹果',
    ),
    [
      ['kefir', 300],
      ['fruit', 150],
    ],
  ),
  M(
    'snack',
    N(
      'Galete sa kikiriki puterom i bananom',
      'Rice cakes with peanut butter and banana',
      'Хлебцы с арахисовой пастой и бананом',
      'Reiswaffeln mit Erdnussbutter und Banane',
      'Tortitas de arroz con crema de cacahuete y plátano',
      'Galettes de riz, beurre de cacahuète et banane',
      'Gallette con burro di arachidi e banana',
      'كعك الأرز مع زبدة الفول السوداني والموز',
      '米饼配花生酱香蕉',
    ),
    [
      ['rice_cakes', 30],
      ['peanut_butter', 20],
      ['banana', 120],
    ],
  ),

  M(
    'dinner',
    N(
      'Losos i krompir',
      'Salmon and potatoes',
      'Лосось и картофель',
      'Lachs und Kartoffeln',
      'Salmón y patatas',
      'Saumon et pommes de terre',
      'Salmone e patate',
      'سلمون وبطاطس',
      '三文鱼配土豆',
    ),
    [
      ['salmon', 150],
      ['potatoes', 250],
      ['salad', 150],
    ],
  ),
  M(
    'dinner',
    N(
      'Omlet sa povrćem',
      'Vegetable omelette',
      'Омлет с овощами',
      'Gemüseomelett',
      'Tortilla de verduras',
      'Omelette aux légumes',
      'Frittata di verdure',
      'عجة بالخضار',
      '蔬菜煎蛋卷',
    ),
    [
      ['eggs', 165],
      ['cheese', 30],
      ['vegetables', 200],
      ['olive_oil', 5],
    ],
  ),
  M(
    'dinner',
    N(
      'Piletina sa povrćem na žaru',
      'Grilled chicken with vegetables',
      'Курица с овощами на гриле',
      'Gegrilltes Hähnchen mit Gemüse',
      'Pollo a la plancha con verduras',
      'Poulet grillé et légumes',
      'Pollo alla griglia con verdure',
      'دجاج مشوي مع خضار',
      '烤鸡配蔬菜',
    ),
    [
      ['chicken', 150],
      ['vegetables', 250],
      ['potatoes', 150],
      ['olive_oil', 10],
    ],
  ),
  M(
    'dinner',
    N(
      'Riba sa povrćem i krompirom',
      'White fish with vegetables and potatoes',
      'Белая рыба с овощами и картофелем',
      'Weißfisch mit Gemüse und Kartoffeln',
      'Pescado blanco con verduras y patatas',
      'Poisson blanc, légumes et pommes de terre',
      'Pesce bianco con verdure e patate',
      'سمك أبيض مع خضار وبطاطس',
      '白鱼配蔬菜土豆',
    ),
    [
      ['white_fish', 200],
      ['vegetables', 200],
      ['potatoes', 200],
      ['olive_oil', 10],
    ],
  ),
  M(
    'dinner',
    N(
      'Tofu sa povrćem i pirinčem',
      'Tofu with vegetables and rice',
      'Тофу с овощами и рисом',
      'Tofu mit Gemüse und Reis',
      'Tofu con verduras y arroz',
      'Tofu, légumes et riz',
      'Tofu con verdure e riso',
      'توفو مع خضار وأرز',
      '豆腐蔬菜饭',
    ),
    [
      ['tofu', 200],
      ['vegetables', 200],
      ['rice', 150],
      ['olive_oil', 10],
    ],
  ),
  M(
    'dinner',
    N(
      'Junetina sa salatom',
      'Beef with salad',
      'Говядина с салатом',
      'Rindfleisch mit Salat',
      'Ternera con ensalada',
      'Bœuf et salade',
      'Manzo con insalata',
      'لحم بقر مع سلطة',
      '牛肉沙拉',
    ),
    [
      ['beef', 130],
      ['salad', 200],
      ['potatoes', 150],
    ],
  ),
  M(
    'dinner',
    N(
      'Tortilja sa piletinom',
      'Chicken wrap',
      'Тортилья с курицей',
      'Hähnchen-Wrap',
      'Wrap de pollo',
      'Wrap au poulet',
      'Piadina con pollo',
      'لفافة دجاج',
      '鸡肉卷',
    ),
    [
      ['tortilla', 60],
      ['chicken', 120],
      ['vegetables', 100],
      ['greek_yogurt', 50],
    ],
  ),
  M(
    'dinner',
    N(
      'Leblebija sa batatom',
      'Chickpeas with sweet potato',
      'Нут с бататом',
      'Kichererbsen mit Süßkartoffel',
      'Garbanzos con boniato',
      'Pois chiches et patate douce',
      'Ceci con patata dolce',
      'حمص مع بطاطا حلوة',
      '鹰嘴豆配红薯',
    ),
    [
      ['chickpeas', 150],
      ['sweet_potato', 200],
      ['vegetables', 150],
      ['olive_oil', 10],
    ],
  ),
  M(
    'dinner',
    N(
      'Posni sir sa salatom i hlebom',
      'Cottage cheese, salad and bread',
      'Творог с салатом и хлебом',
      'Hüttenkäse mit Salat und Brot',
      'Requesón con ensalada y pan',
      'Cottage cheese, salade et pain',
      'Fiocchi di latte, insalata e pane',
      'جبن قريش مع سلطة وخبز',
      '茅屋奶酪沙拉面包',
    ),
    [
      ['cottage_cheese', 200],
      ['salad', 200],
      ['bread', 50],
    ],
  ),
];

const AVOID: Record<DietRestriction, Tag[]> = {
  vegetarian: ['meat', 'fish'],
  vegan: ['meat', 'fish', 'dairy', 'eggs'],
  pescatarian: ['meat'],
  no_fish: ['fish'],
  no_eggs: ['eggs'],
  no_pork: ['pork'],
  halal: ['pork'],
  lactose_free: ['dairy'],
  gluten_free: ['gluten'],
  nut_allergy: ['nuts'],
};

const SLOTS: Array<{ slot: Slot; share: number; time: string; name: Names }> = [
  {
    slot: 'breakfast',
    share: 0.25,
    time: '08:00',
    name: N(
      'Doručak',
      'Breakfast',
      'Завтрак',
      'Frühstück',
      'Desayuno',
      'Petit-déjeuner',
      'Colazione',
      'الإفطار',
      '早餐',
    ),
  },
  {
    slot: 'lunch',
    share: 0.35,
    time: '13:00',
    name: N(
      'Ručak',
      'Lunch',
      'Обед',
      'Mittagessen',
      'Comida',
      'Déjeuner',
      'Pranzo',
      'الغداء',
      '午餐',
    ),
  },
  {
    slot: 'snack',
    share: 0.15,
    time: '16:30',
    name: N(
      'Užina',
      'Snack',
      'Перекус',
      'Snack',
      'Merienda',
      'Collation',
      'Spuntino',
      'وجبة خفيفة',
      '加餐',
    ),
  },
  {
    slot: 'dinner',
    share: 0.25,
    time: '20:00',
    name: N('Večera', 'Dinner', 'Ужин', 'Abendessen', 'Cena', 'Dîner', 'Cena', 'العشاء', '晚餐'),
  },
];

const PIECE: Names = N('kom', 'pcs', 'шт', 'Stk.', 'ud.', 'pcs', 'pz', 'قطعة', '个');
const SUMMARY: Names = N(
  'Primer dana prema tvom cilju kalorija. Za svaki obrok izaberi jednu od tri opcije; gramaže su već prilagođene.',
  'A sample day for your calorie goal. Pick one of the three options for each meal; the amounts are already adjusted.',
  'Пример дня под твою цель по калориям. Для каждого приёма пищи выбери один из трёх вариантов; граммовки уже рассчитаны.',
  'Ein Beispieltag für dein Kalorienziel. Wähle pro Mahlzeit eine von drei Optionen; die Mengen sind schon angepasst.',
  'Un día de ejemplo para tu objetivo de calorías. Elige una de las tres opciones en cada comida; las cantidades ya están ajustadas.',
  'Une journée type pour ton objectif calorique. Choisis une des trois options par repas ; les quantités sont déjà ajustées.',
  'Una giornata tipo per il tuo obiettivo calorico. Scegli una delle tre opzioni per pasto; le quantità sono già adattate.',
  'يوم نموذجي حسب هدف السعرات لديك. اختر خيارًا من ثلاثة لكل وجبة؛ الكميات معدلة مسبقًا.',
  '根据你的热量目标的示例一天。每餐从三个选项中选一个，份量已调整。',
);
const TIPS: Names[] = [
  N(
    'Pij 2 do 3 litre vode dnevno.',
    'Drink 2-3 litres of water a day.',
    'Пей 2-3 литра воды в день.',
    'Trinke 2-3 Liter Wasser am Tag.',
    'Bebe 2-3 litros de agua al día.',
    "Bois 2 à 3 litres d'eau par jour.",
    "Bevi 2-3 litri d'acqua al giorno.",
    'اشرب 2-3 لترات من الماء يوميًا.',
    '每天喝 2-3 升水。',
  ),
  N(
    'Povrće uz svaki obrok drži te sitim duže.',
    'Vegetables with every meal keep you full for longer.',
    'Овощи в каждом приёме пищи дольше дают сытость.',
    'Gemüse zu jeder Mahlzeit hält länger satt.',
    'Verduras en cada comida te mantienen saciado más tiempo.',
    'Des légumes à chaque repas rassasient plus longtemps.',
    'Verdure a ogni pasto ti saziano più a lungo.',
    'الخضار مع كل وجبة تبقيك شبعانًا لفترة أطول.',
    '每餐搭配蔬菜，饱腹更久。',
  ),
];

/** Small deterministic random from a string (same day → same plan). */
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const lang = (l: string): Lang =>
  ['sr', 'en', 'ru', 'de', 'es', 'fr', 'it', 'ar', 'zh'].includes(l) ? (l as Lang) : 'en';

/** Does this meal fit what the member eats? */
export function mealAllowed(meal: Pick<Meal, 'items'>, restrictions: readonly DietRestriction[]) {
  const avoid = new Set(restrictions.flatMap((r) => AVOID[r] ?? []));
  return meal.items.every(([k]) => I[k]!.tags.every((t) => !avoid.has(t)));
}

/**
 * The day's plan: three options per meal (fewer only if the restrictions leave fewer), with
 * amounts scaled to the meal's share of the daily calories (between 60% and 180% of the base).
 */
export function buildMealPlan(opts: {
  kcal: number;
  restrictions: readonly DietRestriction[];
  locale: string;
  seed: string;
}): MealPlanContent {
  const l = lang(opts.locale);
  const random = rng(opts.seed);
  const meals = SLOTS.map((s) => {
    const pool = MEALS.filter((m) => m.slot === s.slot && mealAllowed(m, opts.restrictions));
    // Shuffle by the day's seed, keep three.
    const picked = [...pool]
      .map((m) => ({ m, r: random() }))
      .sort((a, b) => a.r - b.r)
      .slice(0, 3)
      .map((x) => x.m);
    const target = opts.kcal * s.share;
    return {
      key: s.slot,
      name: s.name[l],
      time: s.time,
      options: picked.map((m) => {
        const base = m.items.reduce((sum, [k, g]) => sum + (I[k]!.kcal * g) / 100, 0);
        const f = Math.min(1.8, Math.max(0.6, target / base));
        let kcal = 0;
        let protein = 0;
        const ingredients = m.items.map(([k, g]) => {
          const ing = I[k]!;
          // Oil and seeds stay as they are; the rest scales (5 g steps, pieces whole).
          const fixed = k === 'olive_oil' || k === 'pumpkin_seeds';
          let grams = fixed ? g : Math.max(5, Math.round((g * f) / 5) * 5);
          if (ing.piece) grams = Math.max(1, Math.round(grams / ing.piece)) * ing.piece;
          kcal += (ing.kcal * grams) / 100;
          protein += (ing.protein * grams) / 100;
          const amount = ing.piece ? `${Math.round(grams / ing.piece)} ${PIECE[l]}` : `${grams} g`;
          return `${ing.name[l]} · ${amount}`;
        });
        return {
          title: m.title[l],
          ingredients,
          kcal: Math.round(kcal),
          proteinG: Math.round(protein),
        };
      }),
    };
  }).filter((m) => m.options.length > 0);
  return { summary: SUMMARY[l], meals, tips: TIPS.map((t) => t[l]) };
}
