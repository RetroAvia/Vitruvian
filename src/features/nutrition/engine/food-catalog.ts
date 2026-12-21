/**
 * Catalogo alimentare italiano completo (valori medi CREA/INRAN per 100 g o 100 ml)
 * con porzioni domestiche comuni e ricerca rapida insensibile agli accenti.
 */
import type { Macros } from "./totals"

export type FoodCategory =
  | "cereali"
  | "proteine"
  | "latticini"
  | "legumi"
  | "verdure"
  | "frutta"
  | "grassi"
  | "piatti"
  | "dolci"
  | "bevande"

export const FOOD_CATEGORY_LABELS: Record<FoodCategory, string> = {
  cereali: "Cereali e Pane",
  proteine: "Carne, Pesce e Uova",
  latticini: "Latticini e Veg",
  legumi: "Legumi",
  verdure: "Verdure",
  frutta: "Frutta",
  grassi: "Grassi e Semi",
  piatti: "Piatti Pronti",
  dolci: "Dolci e Snack",
  bevande: "Bevande",
}

export const FOOD_CATEGORIES = Object.keys(FOOD_CATEGORY_LABELS) as FoodCategory[]

export interface FoodPortion {
  label: string
  grams: number
}

export interface CatalogFood {
  id: string
  name: string
  aliases?: string[]
  category: FoodCategory
  baseUnit: "g" | "ml"
  /** kcal per 100 g o 100 ml */
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  fiber_g?: number
  portions: FoodPortion[]
  defaultQty: number
  defaultUnit: string
}

export interface FoodUnitOption {
  unit: string
  label: string
  gramsPerUnit: number
}

type FoodTuple = [
  id: string,
  name: string,
  category: FoodCategory,
  baseUnit: "g" | "ml",
  kcal: number,
  protein_g: number,
  carbs_g: number,
  fat_g: number,
  fiber_g: number,
  portions: FoodPortion[],
  defaultQty: number,
  defaultUnit: string,
  aliases?: string[],
]

const P = (label: string, grams: number): FoodPortion => ({ label, grams })

const RAW_FOODS: FoodTuple[] = [
  // ── Cereali e Pane ──────────────────────────────────────────────────────────
  ["pasta_semola_cruda", "Pasta di semola (cruda)", "cereali", "g", 353, 13.0, 72.7, 1.5, 2.7, [P("porzione", 80), P("porzione abbondante", 100)], 80, "g", ["spaghetti", "penne", "fusilli", "rigatoni", "maccheroni"]],
  ["pasta_semola_cotta", "Pasta di semola (cotta)", "cereali", "g", 158, 5.8, 31.0, 0.9, 1.5, [P("piatto", 200)], 200, "g", ["spaghetti cotti", "penne cotte"]],
  ["pasta_integrale_cruda", "Pasta integrale (cruda)", "cereali", "g", 348, 13.5, 66.2, 2.5, 7.5, [P("porzione", 80), P("porzione abbondante", 100)], 80, "g", ["spaghetti integrali", "penne integrali"]],
  ["pasta_integrale_cotta", "Pasta integrale (cotta)", "cereali", "g", 146, 5.5, 28.0, 1.0, 3.2, [P("piatto", 200)], 200, "g", ["spaghetti integrali cotti"]],
  ["riso_basmati_crudo", "Riso basmati (crudo)", "cereali", "g", 356, 8.5, 77.5, 0.8, 1.2, [P("porzione", 80), P("tazzina", 70)], 80, "g", ["basmati"]],
  ["riso_basmati_cotto", "Riso basmati (cotto)", "cereali", "g", 121, 3.0, 25.2, 0.4, 0.6, [P("porzione", 220), P("ciotola", 200)], 200, "g", ["basmati cotto"]],
  ["riso_bianco_crudo", "Riso bianco (crudo)", "cereali", "g", 358, 6.7, 80.4, 0.4, 1.0, [P("porzione", 80)], 80, "g", ["carnaroli", "arborio", "riso originario"]],
  ["riso_bianco_cotto", "Riso bianco (cotto)", "cereali", "g", 130, 2.7, 28.2, 0.3, 0.4, [P("porzione", 220)], 200, "g", ["riso bollito"]],
  ["riso_integrale_crudo", "Riso integrale (crudo)", "cereali", "g", 337, 7.5, 77.4, 1.9, 3.5, [P("porzione", 80)], 80, "g"],
  ["riso_integrale_cotto", "Riso integrale (cotto)", "cereali", "g", 123, 2.7, 25.6, 1.0, 1.8, [P("porzione", 220)], 200, "g"],
  ["riso_venere_crudo", "Riso venere / nero (crudo)", "cereali", "g", 345, 9.2, 68.0, 2.8, 4.9, [P("porzione", 80)], 80, "g", ["riso nero", "riso rosso"]],
  ["pane_bianco", "Pane bianco", "cereali", "g", 269, 8.1, 56.0, 0.5, 2.8, [P("fetta", 30), P("panino", 60)], 60, "g", ["ciabatta", "baguette", "rosetta", "pane comune"]],
  ["pane_integrale", "Pane integrale", "cereali", "g", 224, 7.5, 44.5, 1.3, 6.5, [P("fetta", 30), P("panino", 60)], 2, "fetta", ["pane rustico"]],
  ["pane_segale", "Pane di segale", "cereali", "g", 219, 8.3, 45.3, 1.7, 5.8, [P("fetta", 40)], 2, "fetta", ["pan bauletto segale"]],
  ["pane_azzimo", "Pane azzimo", "cereali", "g", 377, 11.4, 78.0, 0.8, 3.0, [P("sfoglia", 25)], 2, "sfoglia"],
  ["pane_cassetta", "Pane in cassetta / pan bauletto", "cereali", "g", 265, 8.5, 49.0, 3.2, 2.9, [P("fetta", 25)], 2, "fetta", ["pancarre", "toast", "pan bauletto"]],
  ["pane_cassetta_int", "Pane in cassetta integrale", "cereali", "g", 247, 9.0, 42.5, 3.5, 6.0, [P("fetta", 25)], 2, "fetta", ["pan bauletto integrale"]],
  ["fette_biscottate", "Fette biscottate classiche", "cereali", "g", 408, 11.3, 74.0, 6.0, 3.5, [P("fetta", 8)], 4, "fetta"],
  ["fette_biscottate_int", "Fette biscottate integrali", "cereali", "g", 386, 11.8, 65.5, 6.0, 8.5, [P("fetta", 8)], 4, "fetta"],
  ["gallette_riso", "Gallette di riso", "cereali", "g", 387, 7.5, 81.5, 2.8, 3.2, [P("galletta", 9)], 4, "galletta"],
  ["gallette_mais", "Gallette di mais", "cereali", "g", 381, 7.0, 82.0, 1.8, 4.0, [P("galletta", 9)], 4, "g"],
  ["fette_wasa", "Fette croccanti tipo Wasa", "cereali", "g", 336, 9.0, 61.0, 2.0, 15.0, [P("fetta", 12)], 3, "fetta", ["wasa", "crispbread"]],
  ["fiocchi_avena", "Fiocchi d'avena", "cereali", "g", 373, 13.5, 58.7, 7.0, 10.1, [P("cucchiaio", 10), P("porzione", 50)], 50, "g", ["avena", "porridge"]],
  ["farina_avena", "Farina d'avena", "cereali", "g", 372, 13.2, 60.0, 6.8, 9.5, [P("cucchiaio", 12), P("misurino", 30)], 50, "g", ["avena istantanea"]],
  ["muesli", "Muesli classico", "cereali", "g", 367, 9.7, 66.0, 6.0, 8.5, [P("cucchiaio", 12), P("porzione", 45)], 45, "g"],
  ["granola", "Granola croccante", "cereali", "g", 452, 10.0, 62.0, 17.5, 7.2, [P("cucchiaio", 12), P("porzione", 40)], 40, "g"],
  ["corn_flakes", "Corn flakes", "cereali", "g", 357, 7.0, 84.0, 0.9, 3.0, [P("porzione", 40), P("tazza", 30)], 40, "g", ["cereali colazione"]],
  ["farro_crudo", "Farro (crudo)", "cereali", "g", 335, 15.1, 67.1, 2.5, 6.8, [P("porzione", 80)], 80, "g", ["farro perlato"]],
  ["orzo_crudo", "Orzo perlato (crudo)", "cereali", "g", 319, 10.4, 70.5, 1.4, 9.2, [P("porzione", 80)], 80, "g"],
  ["quinoa_cruda", "Quinoa (cruda)", "cereali", "g", 368, 14.1, 64.2, 6.1, 7.0, [P("porzione", 75)], 75, "g"],
  ["couscous_crudo", "Couscous (crudo)", "cereali", "g", 356, 11.5, 72.0, 1.8, 3.0, [P("porzione", 80)], 80, "g", ["cous cous", "cuscus"]],
  ["gnocchi_patate", "Gnocchi di patate", "cereali", "g", 156, 4.1, 32.2, 0.7, 1.5, [P("porzione", 180)], 180, "g"],
  ["patate_lesse", "Patate lesse", "cereali", "g", 87, 1.9, 20.1, 0.1, 1.8, [P("media", 150), P("porzione", 200)], 200, "g", ["patata bollita"]],
  ["patate_forno", "Patate al forno (con poco olio)", "cereali", "g", 132, 2.2, 22.0, 3.8, 2.1, [P("porzione", 200)], 200, "g"],
  ["patate_dolci", "Patate dolci / americane", "cereali", "g", 86, 1.6, 20.1, 0.1, 3.0, [P("media", 150), P("porzione", 200)], 200, "g", ["batata"]],
  ["piadina_classica", "Piadina romagnola classica", "cereali", "g", 332, 8.2, 54.0, 9.2, 2.5, [P("piadina", 110)], 1, "piadina"],
  ["piadina_integrale", "Piadina integrale", "cereali", "g", 308, 9.0, 48.0, 8.0, 6.0, [P("piadina", 100)], 1, "piadina"],
  ["tortilla_wrap", "Tortilla / wrap di grano", "cereali", "g", 306, 8.5, 51.0, 7.0, 3.0, [P("wrap", 62)], 1, "wrap", ["piadina messicana"]],
  ["crackers", "Crackers salati", "cereali", "g", 428, 9.4, 72.7, 10.5, 2.8, [P("pacchetto", 25), P("cracker", 5)], 1, "pacchetto"],
  ["grissini", "Grissini", "cereali", "g", 431, 12.3, 69.0, 12.0, 3.0, [P("grissino", 10), P("porzione", 30)], 3, "grissino"],
  ["taralli", "Taralli pugliesi", "cereali", "g", 482, 9.5, 62.0, 21.5, 2.5, [P("porzione", 30), P("tarallo", 8)], 30, "g"],
  ["polenta_cotta", "Polenta gialla (cotta)", "cereali", "g", 84, 1.9, 17.6, 0.5, 1.2, [P("porzione", 250)], 250, "g"],
  ["pancake_proteici", "Pancake proteici", "cereali", "g", 215, 20.0, 24.0, 4.0, 2.0, [P("pancake", 60), P("porzione", 120)], 2, "pancake"],
  ["bagel", "Bagel", "cereali", "g", 275, 10.5, 53.0, 1.6, 2.3, [P("bagel", 85)], 1, "bagel"],
  ["frisella", "Frisella integrale", "cereali", "g", 358, 11.5, 67.0, 2.5, 8.0, [P("frisella", 50)], 1, "frisella", ["frisa"]],

  // ── Carne, Pesce e Uova ─────────────────────────────────────────────────────
  ["petto_pollo", "Petto di pollo", "proteine", "g", 100, 23.3, 0.0, 0.8, 0.0, [P("fetta", 100), P("porzione", 150)], 150, "g", ["pollo"]],
  ["coscia_pollo", "Coscia di pollo (senza pelle)", "proteine", "g", 130, 19.2, 0.0, 5.7, 0.0, [P("coscia", 120)], 150, "g"],
  ["petto_tacchino", "Petto di tacchino", "proteine", "g", 107, 24.0, 0.0, 1.2, 0.0, [P("fetta", 100), P("porzione", 150)], 150, "g", ["tacchino", "fesa tacchino"]],
  ["macinato_manzo_magro", "Macinato magro di manzo", "proteine", "g", 137, 21.0, 0.0, 5.5, 0.0, [P("porzione", 150)], 150, "g", ["tritato magro", "carne trita"]],
  ["bistecca_manzo", "Bistecca / filetto di manzo", "proteine", "g", 142, 21.5, 0.0, 6.0, 0.0, [P("fetta", 150), P("porzione", 180)], 180, "g", ["tagliata", "controfiletto", "manzo"]],
  ["vitello", "Fesa di vitello", "proteine", "g", 107, 20.7, 0.0, 2.7, 0.0, [P("fettina", 90), P("porzione", 150)], 150, "g", ["scaloppina"]],
  ["lonza_maiale", "Lonza / arista di maiale", "proteine", "g", 146, 20.7, 0.0, 7.0, 0.0, [P("fetta", 100), P("porzione", 150)], 150, "g", ["maiale magro"]],
  ["bresaola", "Bresaola della Valtellina", "proteine", "g", 151, 32.0, 0.0, 2.6, 0.0, [P("porzione", 60), P("fetta", 12)], 60, "g"],
  ["prosciutto_crudo", "Prosciutto crudo (sgrassato)", "proteine", "g", 145, 25.9, 0.3, 4.4, 0.0, [P("porzione", 60), P("fetta", 15)], 60, "g", ["crudo di parma", "san daniele"]],
  ["prosciutto_cotto", "Prosciutto cotto (magro)", "proteine", "g", 132, 21.5, 0.9, 4.7, 0.0, [P("porzione", 60), P("fetta", 20)], 60, "g", ["cotto"]],
  ["speck", "Speck", "proteine", "g", 303, 28.0, 0.5, 21.0, 0.0, [P("porzione", 50), P("fetta", 15)], 50, "g"],
  ["fesa_tacchino_aff", "Fesa di tacchino affettata", "proteine", "g", 104, 21.0, 1.0, 1.5, 0.0, [P("porzione", 70), P("fetta", 18)], 70, "g", ["arrosto di tacchino"]],
  ["salmone_fresco", "Salmone fresco", "proteine", "g", 185, 18.4, 0.0, 12.0, 0.0, [P("trancio", 150), P("filetto", 150)], 150, "g", ["salmone"]],
  ["salmone_affumicato", "Salmone affumicato", "proteine", "g", 147, 25.4, 1.2, 4.5, 0.0, [P("confezione", 100), P("porzione", 70)], 70, "g"],
  ["tonno_naturale", "Tonno al naturale (sgocciolato)", "proteine", "g", 103, 25.1, 0.0, 0.3, 0.0, [P("scatoletta piccola", 56), P("scatoletta", 112)], 1, "scatoletta piccola", ["tonno in scatola"]],
  ["tonno_olio", "Tonno sott'olio (sgocciolato)", "proteine", "g", 192, 25.2, 0.0, 10.1, 0.0, [P("scatoletta piccola", 52), P("scatoletta", 104)], 1, "scatoletta piccola"],
  ["tonno_fresco", "Tonno fresco", "proteine", "g", 159, 21.5, 0.0, 8.1, 0.0, [P("trancio", 150)], 150, "g"],
  ["merluzzo", "Merluzzo / nasello", "proteine", "g", 71, 17.0, 0.0, 0.3, 0.0, [P("filetto", 150), P("porzione", 200)], 200, "g", ["nasello", "platessa"]],
  ["orata", "Orata", "proteine", "g", 121, 20.7, 0.0, 3.8, 0.0, [P("filetto", 150), P("porzione", 200)], 180, "g"],
  ["branzino", "Branzino / spigola", "proteine", "g", 82, 16.5, 0.0, 1.5, 0.0, [P("filetto", 150), P("porzione", 200)], 180, "g", ["spigola"]],
  ["sgombro_fresco", "Sgombro fresco", "proteine", "g", 170, 17.0, 0.5, 11.1, 0.0, [P("filetto", 120)], 150, "g"],
  ["sgombro_naturale", "Sgombro al naturale (scatola)", "proteine", "g", 142, 21.0, 0.0, 6.4, 0.0, [P("scatoletta", 90)], 1, "scatoletta"],
  ["pesce_spada", "Pesce spada", "proteine", "g", 109, 16.9, 1.0, 4.2, 0.0, [P("trancio", 150)], 150, "g", ["spada"]],
  ["gamberi", "Gamberi / mazzancolle", "proteine", "g", 71, 13.6, 2.9, 0.6, 0.0, [P("porzione", 150)], 150, "g", ["gamberetti"]],
  ["polpo", "Polpo", "proteine", "g", 57, 10.6, 1.4, 1.0, 0.0, [P("porzione", 180)], 180, "g", ["piovra"]],
  ["calamari", "Calamari / seppie", "proteine", "g", 68, 12.6, 0.6, 1.7, 0.0, [P("porzione", 180)], 180, "g", ["seppia", "totano"]],
  ["baccala", "Baccalà ammollato", "proteine", "g", 95, 21.6, 0.0, 1.0, 0.0, [P("porzione", 180)], 180, "g", ["stoccafisso"]],
  ["uova_intere", "Uova intere", "proteine", "g", 128, 12.4, 0.6, 8.7, 0.0, [P("uovo medio", 55), P("uovo grande", 63)], 2, "uovo medio", ["uovo", "uova"]],
  ["albume", "Albume d'uovo", "proteine", "g", 43, 10.7, 0.2, 0.1, 0.0, [P("albume", 35), P("porzione", 150)], 150, "g", ["albumi"]],
  ["tofu", "Tofu al naturale", "proteine", "g", 118, 12.0, 1.8, 6.5, 1.2, [P("panetto", 125), P("porzione", 100)], 100, "g"],
  ["tempeh", "Tempeh", "proteine", "g", 192, 20.3, 7.6, 10.8, 5.0, [P("porzione", 100)], 100, "g"],
  ["seitan", "Seitan", "proteine", "g", 121, 21.0, 6.5, 1.2, 0.6, [P("porzione", 100)], 100, "g"],
  ["burger_manzo", "Hamburger di manzo", "proteine", "g", 188, 19.5, 0.0, 12.0, 0.0, [P("burger", 100), P("burger grande", 150)], 1, "burger"],
  ["burger_pollo", "Hamburger di pollo / tacchino", "proteine", "g", 132, 20.0, 1.5, 5.0, 0.0, [P("burger", 100)], 1, "burger"],
  ["whey_protein", "Proteine Whey in polvere", "proteine", "g", 385, 78.0, 6.5, 4.5, 0.5, [P("misurino", 30)], 1, "misurino", ["proteine in polvere", "iso", "wpc"]],
  ["caseine", "Proteine Caseine in polvere", "proteine", "g", 365, 78.0, 6.0, 2.0, 0.5, [P("misurino", 30)], 1, "misurino"],
  ["barretta_proteica", "Barretta proteica", "proteine", "g", 360, 33.0, 32.0, 12.0, 5.0, [P("barretta", 60), P("barretta piccola", 45)], 1, "barretta"],

  // ── Latticini e Alternative Veg ─────────────────────────────────────────────
  ["latte_intero", "Latte intero", "latticini", "ml", 64, 3.3, 4.9, 3.6, 0.0, [P("bicchiere", 200), P("tazza", 250)], 200, "ml"],
  ["latte_ps", "Latte parzialmente scremato", "latticini", "ml", 46, 3.5, 5.0, 1.5, 0.0, [P("bicchiere", 200), P("tazza", 250)], 200, "ml", ["latte ps"]],
  ["latte_scremato", "Latte scremato", "latticini", "ml", 36, 3.6, 5.3, 0.2, 0.0, [P("bicchiere", 200), P("tazza", 250)], 200, "ml"],
  ["latte_senza_lattosio", "Latte senza lattosio (ps)", "latticini", "ml", 47, 3.4, 5.0, 1.5, 0.0, [P("bicchiere", 200), P("tazza", 250)], 200, "ml", ["zymil", "hd"]],
  ["bevanda_soia", "Bevanda di soia (senza zuccheri)", "latticini", "ml", 33, 3.3, 0.5, 1.8, 0.5, [P("bicchiere", 200), P("tazza", 250)], 200, "ml", ["latte di soia"]],
  ["bevanda_avena", "Bevanda di avena (senza zuccheri)", "latticini", "ml", 42, 0.5, 6.8, 1.2, 0.8, [P("bicchiere", 200), P("tazza", 250)], 200, "ml", ["latte di avena"]],
  ["bevanda_mandorla", "Bevanda di mandorla (senza zuccheri)", "latticini", "ml", 13, 0.4, 0.1, 1.1, 0.3, [P("bicchiere", 200), P("tazza", 250)], 200, "ml", ["latte di mandorla"]],
  ["yogurt_greco_0", "Yogurt greco 0%", "latticini", "g", 54, 10.3, 3.0, 0.1, 0.0, [P("vasetto", 170), P("vasetto piccolo", 150)], 1, "vasetto", ["fage 0"]],
  ["yogurt_greco_2", "Yogurt greco 2%", "latticini", "g", 73, 9.9, 3.8, 2.0, 0.0, [P("vasetto", 170), P("vasetto piccolo", 150)], 1, "vasetto", ["fage 2"]],
  ["yogurt_greco_5", "Yogurt greco 5%", "latticini", "g", 96, 9.0, 3.8, 5.0, 0.0, [P("vasetto", 170)], 1, "vasetto", ["fage 5", "yogurt greco intero"]],
  ["yogurt_bianco_intero", "Yogurt bianco intero", "latticini", "g", 66, 3.8, 4.3, 3.9, 0.0, [P("vasetto", 125)], 1, "vasetto"],
  ["yogurt_bianco_magro", "Yogurt bianco magro", "latticini", "g", 36, 3.3, 4.0, 0.9, 0.0, [P("vasetto", 125)], 1, "vasetto"],
  ["skyr", "Skyr al naturale", "latticini", "g", 63, 11.0, 4.0, 0.2, 0.0, [P("vasetto", 150), P("vasetto grande", 170)], 1, "vasetto"],
  ["kefir", "Kefir al naturale", "latticini", "ml", 41, 3.4, 4.5, 1.0, 0.0, [P("bicchiere", 200), P("bottiglietta", 250)], 200, "ml"],
  ["ricotta_vaccina", "Ricotta vaccina", "latticini", "g", 146, 8.8, 3.5, 10.9, 0.0, [P("porzione", 100), P("cucchiaio", 30)], 100, "g"],
  ["ricotta_light", "Ricotta light", "latticini", "g", 98, 9.5, 4.0, 4.8, 0.0, [P("porzione", 100)], 100, "g"],
  ["mozzarella_vaccina", "Mozzarella vaccina", "latticini", "g", 253, 18.7, 0.7, 19.5, 0.0, [P("mozzarella", 100), P("bocconcino", 25)], 100, "g", ["fior di latte"]],
  ["mozzarella_light", "Mozzarella light", "latticini", "g", 163, 20.0, 1.0, 8.5, 0.0, [P("mozzarella", 100)], 100, "g"],
  ["mozzarella_bufala", "Mozzarella di bufala", "latticini", "g", 288, 16.7, 0.4, 24.4, 0.0, [P("mozzarella", 100), P("bocconcino", 30)], 100, "g"],
  ["fiocchi_latte", "Fiocchi di latte", "latticini", "g", 98, 12.5, 3.2, 3.9, 0.0, [P("vasetto", 175), P("porzione", 150)], 1, "vasetto", ["cottage cheese", "jocca"]],
  ["parmigiano", "Parmigiano Reggiano", "latticini", "g", 392, 33.0, 0.0, 28.4, 0.0, [P("cucchiaio", 10), P("scaglia", 15), P("porzione", 30)], 10, "g", ["parmigiano"]],
  ["grana_padano", "Grana Padano", "latticini", "g", 398, 33.0, 0.0, 29.0, 0.0, [P("cucchiaio", 10), P("porzione", 30)], 10, "g", ["grana"]],
  ["pecorino", "Pecorino romano", "latticini", "g", 387, 25.0, 0.0, 32.0, 0.0, [P("cucchiaio", 10), P("porzione", 30)], 20, "g"],
  ["stracchino", "Stracchino / crescenza", "latticini", "g", 300, 18.5, 0.0, 25.1, 0.0, [P("porzione", 60)], 60, "g", ["crescenza"]],
  ["feta", "Feta greca", "latticini", "g", 250, 15.6, 1.5, 20.2, 0.0, [P("porzione", 60), P("panetto", 200)], 60, "g"],
  ["spalmabile_classico", "Formaggio spalmabile classico", "latticini", "g", 242, 5.4, 3.5, 23.0, 0.0, [P("cucchiaio", 20), P("porzione", 40)], 40, "g", ["philadelphia"]],
  ["spalmabile_light", "Formaggio spalmabile light", "latticini", "g", 150, 7.0, 4.0, 11.5, 0.0, [P("cucchiaio", 20), P("porzione", 40)], 40, "g", ["philadelphia light"]],
  ["scamorza", "Scamorza", "latticini", "g", 334, 25.0, 1.0, 25.6, 0.0, [P("fetta", 30), P("porzione", 60)], 60, "g", ["provola"]],
  ["emmental", "Emmental", "latticini", "g", 403, 28.5, 0.0, 30.6, 0.0, [P("fetta", 25), P("porzione", 40)], 40, "g", ["svizzero"]],
  ["provolone", "Provolone dolce", "latticini", "g", 351, 25.5, 2.0, 27.0, 0.0, [P("fetta", 25), P("porzione", 50)], 40, "g"],
  ["burrata", "Burrata", "latticini", "g", 320, 14.0, 1.5, 28.0, 0.0, [P("burrata", 125)], 125, "g"],
  ["budino_proteico", "Budino proteico (20g pro)", "latticini", "g", 76, 10.0, 5.2, 1.5, 0.5, [P("vasetto", 200)], 1, "vasetto", ["milk pro", "pudding proteico", "hipro"]],

  // ── Legumi ──────────────────────────────────────────────────────────────────
  ["ceci_secchi", "Ceci (secchi)", "legumi", "g", 316, 20.9, 46.9, 6.3, 13.6, [P("porzione", 60)], 60, "g"],
  ["ceci_cotti", "Ceci cotti / in scatola", "legumi", "g", 120, 7.0, 18.9, 2.4, 5.8, [P("porzione", 150), P("barattolo", 240)], 150, "g", ["ceci lessi"]],
  ["lenticchie_secche", "Lenticchie (secche)", "legumi", "g", 291, 22.7, 51.1, 1.0, 13.8, [P("porzione", 60)], 60, "g"],
  ["lenticchie_cotte", "Lenticchie cotte / in scatola", "legumi", "g", 92, 6.9, 16.3, 0.4, 5.5, [P("porzione", 150), P("barattolo", 240)], 150, "g", ["lenticchie lesse"]],
  ["fagioli_secchi", "Fagioli borlotti / cannellini (secchi)", "legumi", "g", 293, 23.6, 47.5, 2.0, 17.3, [P("porzione", 60)], 60, "g", ["borlotti", "cannellini"]],
  ["fagioli_cotti", "Fagioli cotti / in scatola", "legumi", "g", 91, 6.9, 14.0, 0.5, 6.5, [P("porzione", 150), P("barattolo", 240)], 150, "g", ["borlotti cotti", "cannellini cotti", "fagioli neri"]],
  ["piselli_cotti", "Piselli surgelati / cotti", "legumi", "g", 76, 5.5, 11.4, 0.6, 5.2, [P("porzione", 150)], 150, "g"],
  ["fave_cotte", "Fave lesse", "legumi", "g", 69, 5.7, 9.6, 0.4, 5.0, [P("porzione", 150)], 150, "g"],
  ["lupini", "Lupini in salamoia", "legumi", "g", 114, 16.4, 7.1, 2.4, 4.8, [P("porzione", 100)], 100, "g"],
  ["edamame", "Edamame (soia verde)", "legumi", "g", 121, 11.9, 8.9, 5.2, 5.2, [P("porzione", 100)], 100, "g"],
  ["hummus", "Hummus di ceci", "legumi", "g", 230, 7.9, 14.3, 15.6, 6.0, [P("cucchiaio", 20), P("porzione", 60)], 40, "g"],
  ["pasta_legumi_cruda", "Pasta di legumi (ceci / lenticchie)", "legumi", "g", 336, 22.0, 50.0, 3.0, 10.0, [P("porzione", 80)], 80, "g", ["pasta ceci", "pasta lenticchie"]],

  // ── Verdure ─────────────────────────────────────────────────────────────────
  ["insalata_mista", "Insalata mista / lattuga", "verdure", "g", 19, 1.8, 2.2, 0.4, 1.5, [P("porzione", 100), P("ciotola", 80)], 100, "g", ["lattuga", "iceberg", "valeriana"]],
  ["rucola", "Rucola", "verdure", "g", 28, 2.6, 3.9, 0.3, 1.6, [P("porzione", 50)], 50, "g"],
  ["spinaci", "Spinaci", "verdure", "g", 23, 2.9, 3.6, 0.4, 2.2, [P("porzione", 200)], 200, "g"],
  ["zucchine", "Zucchine", "verdure", "g", 14, 1.3, 1.4, 0.1, 1.2, [P("media", 150), P("porzione", 200)], 200, "g"],
  ["broccoli", "Broccoli", "verdure", "g", 27, 3.4, 2.0, 0.3, 3.1, [P("porzione", 200)], 200, "g"],
  ["cavolfiore", "Cavolfiore", "verdure", "g", 25, 3.2, 2.7, 0.2, 2.4, [P("porzione", 200)], 200, "g"],
  ["carote", "Carote", "verdure", "g", 35, 1.1, 7.6, 0.2, 3.1, [P("media", 70), P("porzione", 150)], 150, "g"],
  ["pomodori", "Pomodori da insalata / ciliegini", "verdure", "g", 19, 1.0, 3.5, 0.2, 1.2, [P("pomodoro", 120), P("porzione", 150)], 150, "g", ["datterini", "pachino"]],
  ["passata_pomodoro", "Passata di pomodoro", "verdure", "g", 24, 1.2, 4.5, 0.1, 1.0, [P("porzione", 100), P("cucchiaio", 20)], 100, "g", ["sugo semplice", "polpa pomodoro"]],
  ["peperoni", "Peperoni", "verdure", "g", 22, 0.9, 4.2, 0.3, 1.9, [P("peperone", 150), P("porzione", 200)], 150, "g"],
  ["melanzane", "Melanzane", "verdure", "g", 18, 1.1, 2.6, 0.1, 2.6, [P("porzione", 200)], 200, "g"],
  ["cetrioli", "Cetrioli", "verdure", "g", 14, 0.7, 1.8, 0.5, 0.8, [P("cetriolo", 150), P("porzione", 150)], 150, "g"],
  ["finocchi", "Finocchi", "verdure", "g", 15, 1.2, 1.0, 0.0, 2.2, [P("finocchio", 200)], 200, "g"],
  ["asparagi", "Asparagi", "verdure", "g", 24, 3.6, 3.3, 0.2, 2.1, [P("porzione", 180)], 180, "g"],
  ["fagiolini", "Fagiolini", "verdure", "g", 24, 2.1, 2.4, 0.1, 2.9, [P("porzione", 200)], 200, "g"],
  ["funghi", "Funghi champignon / porcini", "verdure", "g", 22, 3.1, 2.3, 0.3, 1.5, [P("porzione", 180)], 180, "g", ["champignon", "porcini"]],
  ["zucca", "Zucca", "verdure", "g", 26, 1.1, 3.5, 0.1, 1.5, [P("porzione", 200)], 200, "g"],
  ["carciofi", "Carciofi", "verdure", "g", 22, 2.7, 2.5, 0.2, 5.5, [P("carciofo", 100), P("porzione", 180)], 150, "g"],
  ["bietole", "Bietole / erbette", "verdure", "g", 19, 1.8, 2.8, 0.1, 1.6, [P("porzione", 200)], 200, "g", ["erbette"]],
  ["cicoria", "Cicoria", "verdure", "g", 18, 1.4, 2.7, 0.2, 3.0, [P("porzione", 200)], 200, "g"],
  ["radicchio", "Radicchio", "verdure", "g", 13, 1.4, 1.6, 0.1, 3.0, [P("porzione", 100)], 100, "g"],
  ["cipolla", "Cipolla", "verdure", "g", 26, 1.0, 5.7, 0.1, 1.7, [P("media", 80)], 50, "g"],
  ["sedano", "Sedano", "verdure", "g", 20, 2.3, 2.4, 0.2, 1.6, [P("gambo", 40)], 80, "g"],
  ["cavolo_cappuccio", "Verza / cavolo cappuccio", "verdure", "g", 24, 1.5, 4.2, 0.1, 2.5, [P("porzione", 150)], 150, "g", ["verza", "cavolo"]],
  ["cavolini_bruxelles", "Cavolini di Bruxelles", "verdure", "g", 37, 4.2, 4.2, 0.5, 5.0, [P("porzione", 180)], 180, "g"],
  ["minestrone", "Minestrone di verdure (cotto)", "verdure", "g", 36, 1.8, 5.8, 0.5, 2.2, [P("piatto", 250)], 250, "g"],

  // ── Frutta ──────────────────────────────────────────────────────────────────
  ["mela", "Mela", "frutta", "g", 52, 0.3, 13.8, 0.2, 2.4, [P("frutto medio", 180), P("frutto piccolo", 130)], 1, "frutto medio"],
  ["banana", "Banana", "frutta", "g", 89, 1.1, 22.8, 0.3, 2.6, [P("frutto medio", 120), P("frutto grande", 150)], 1, "frutto medio"],
  ["pera", "Pera", "frutta", "g", 57, 0.4, 15.2, 0.1, 3.1, [P("frutto medio", 180)], 1, "frutto medio"],
  ["arancia", "Arancia", "frutta", "g", 47, 0.9, 11.8, 0.1, 2.4, [P("frutto medio", 180)], 1, "frutto medio"],
  ["kiwi", "Kiwi", "frutta", "g", 61, 1.1, 14.7, 0.5, 3.0, [P("frutto medio", 85)], 2, "frutto medio"],
  ["fragole", "Fragole", "frutta", "g", 32, 0.7, 7.7, 0.3, 2.0, [P("porzione", 150), P("cestino", 250)], 150, "g"],
  ["mirtilli", "Mirtilli", "frutta", "g", 57, 0.7, 14.5, 0.3, 2.4, [P("porzione", 100), P("cestino", 125)], 100, "g"],
  ["frutti_bosco", "Frutti di bosco misti", "frutta", "g", 45, 0.9, 10.0, 0.3, 3.5, [P("porzione", 120)], 120, "g", ["lamponi", "more"]],
  ["uva", "Uva", "frutta", "g", 69, 0.7, 18.1, 0.2, 0.9, [P("grappolo piccolo", 150)], 150, "g"],
  ["pesca", "Pesca", "frutta", "g", 39, 0.9, 9.5, 0.3, 1.5, [P("frutto medio", 150)], 1, "frutto medio", ["nettarina", "pesca noce"]],
  ["albicocca", "Albicocca", "frutta", "g", 48, 1.4, 11.1, 0.4, 2.0, [P("frutto", 45)], 3, "frutto"],
  ["anguria", "Anguria / cocomero", "frutta", "g", 30, 0.6, 7.6, 0.2, 0.4, [P("fetta", 250)], 250, "g", ["cocomero"]],
  ["melone", "Melone cantalupo", "frutta", "g", 34, 0.8, 8.2, 0.2, 0.9, [P("fetta", 150)], 200, "g"],
  ["ananas", "Ananas fresco", "frutta", "g", 50, 0.5, 13.1, 0.1, 1.4, [P("fetta", 80), P("porzione", 160)], 150, "g"],
  ["mandarino", "Mandarino / clementina", "frutta", "g", 53, 0.8, 13.3, 0.3, 1.8, [P("frutto", 75)], 2, "frutto", ["clementina"]],
  ["ciliegie", "Ciliegie", "frutta", "g", 50, 1.0, 12.2, 0.3, 1.6, [P("porzione", 150)], 150, "g"],
  ["prugna", "Prugna / susina", "frutta", "g", 46, 0.7, 11.4, 0.3, 1.4, [P("frutto", 60)], 2, "frutto", ["susina"]],
  ["mango", "Mango", "frutta", "g", 60, 0.8, 15.0, 0.4, 1.6, [P("porzione", 150)], 150, "g"],
  ["avocado", "Avocado", "frutta", "g", 160, 2.0, 8.5, 14.7, 6.7, [P("mezzo frutto", 75), P("frutto medio", 150)], 75, "g"],
  ["fichi_freschi", "Fichi freschi", "frutta", "g", 74, 0.8, 19.2, 0.3, 2.9, [P("fico", 50)], 2, "fico"],
  ["fichi_secchi", "Fichi secchi", "frutta", "g", 249, 3.3, 63.9, 0.9, 9.8, [P("fico secco", 20)], 2, "fico secco"],
  ["datteri", "Datteri", "frutta", "g", 277, 1.8, 75.0, 0.2, 6.7, [P("dattero", 12)], 2, "dattero"],
  ["melograno", "Melograno (chicchi)", "frutta", "g", 83, 1.7, 18.7, 1.2, 4.0, [P("porzione", 100)], 100, "g"],
  ["cachi", "Cachi / kaki", "frutta", "g", 70, 0.6, 18.6, 0.2, 3.6, [P("frutto", 180)], 1, "frutto", ["kaki"]],
  ["pompelmo", "Pompelmo", "frutta", "g", 42, 0.8, 10.7, 0.1, 1.6, [P("mezzo frutto", 150)], 1, "mezzo frutto"],
  ["uvetta", "Uvetta sultanina", "frutta", "g", 299, 3.1, 79.2, 0.5, 3.7, [P("cucchiaio", 15)], 20, "g"],
  ["spremuta_arancia", "Spremuta d'arancia fresca", "frutta", "ml", 45, 0.7, 10.4, 0.2, 0.2, [P("bicchiere", 200)], 200, "ml"],

  // ── Grassi, Frutta Secca e Condimenti ───────────────────────────────────────
  ["olio_evo", "Olio extravergine d'oliva (EVO)", "grassi", "g", 884, 0.0, 0.0, 100.0, 0.0, [P("cucchiaino", 5), P("cucchiaio", 10)], 1, "cucchiaio", ["evo", "olio d oliva", "olio oliva"]],
  ["olio_semi", "Olio di semi", "grassi", "g", 884, 0.0, 0.0, 100.0, 0.0, [P("cucchiaino", 5), P("cucchiaio", 10)], 1, "cucchiaio"],
  ["burro", "Burro", "grassi", "g", 758, 0.8, 1.1, 83.4, 0.0, [P("noce", 10), P("cucchiaino", 5)], 10, "g"],
  ["ghee", "Burro chiarificato (ghee)", "grassi", "g", 876, 0.3, 0.0, 99.5, 0.0, [P("cucchiaino", 5), P("cucchiaio", 12)], 10, "g"],
  ["burro_arachidi", "Burro di arachidi 100%", "grassi", "g", 588, 25.0, 20.0, 50.0, 6.0, [P("cucchiaino", 8), P("cucchiaio", 15)], 15, "g", ["crema arachidi"]],
  ["crema_mandorle", "Crema di mandorle 100%", "grassi", "g", 614, 21.0, 19.0, 55.5, 10.0, [P("cucchiaino", 8), P("cucchiaio", 15)], 15, "g", ["burro mandorle"]],
  ["noci", "Noci sgusciate", "grassi", "g", 654, 15.2, 13.7, 65.2, 6.7, [P("gheriglio", 5), P("manciata", 25)], 20, "g"],
  ["mandorle", "Mandorle", "grassi", "g", 579, 21.2, 21.6, 49.9, 12.5, [P("mandorla", 1.2), P("manciata", 25)], 20, "g"],
  ["nocciole", "Nocciole", "grassi", "g", 628, 15.0, 16.7, 60.8, 9.7, [P("manciata", 25)], 20, "g"],
  ["pistacchi", "Pistacchi sgusciati", "grassi", "g", 560, 20.2, 27.2, 45.3, 10.6, [P("manciata", 25)], 20, "g"],
  ["anacardi", "Anacardi", "grassi", "g", 553, 18.2, 30.2, 43.9, 3.3, [P("manciata", 25)], 20, "g"],
  ["arachidi", "Arachidi tostate", "grassi", "g", 585, 23.7, 21.5, 49.7, 8.0, [P("manciata", 25)], 20, "g"],
  ["pinoli", "Pinoli", "grassi", "g", 673, 13.7, 13.1, 68.4, 3.7, [P("cucchiaio", 10)], 15, "g"],
  ["semi_chia", "Semi di chia", "grassi", "g", 486, 16.5, 42.1, 30.7, 34.4, [P("cucchiaino", 5), P("cucchiaio", 12)], 12, "g"],
  ["semi_lino", "Semi di lino", "grassi", "g", 534, 18.3, 28.9, 42.2, 27.3, [P("cucchiaino", 5), P("cucchiaio", 12)], 12, "g"],
  ["semi_zucca", "Semi di zucca", "grassi", "g", 559, 30.2, 10.7, 49.1, 6.0, [P("cucchiaio", 12)], 15, "g"],
  ["semi_girasole", "Semi di girasole", "grassi", "g", 584, 20.8, 20.0, 51.5, 8.6, [P("cucchiaio", 12)], 15, "g"],
  ["olive", "Olive verdi / nere", "grassi", "g", 142, 0.8, 1.0, 15.0, 2.5, [P("porzione", 30), P("oliva", 4)], 30, "g"],
  ["pesto", "Pesto alla genovese", "grassi", "g", 450, 4.5, 5.0, 45.0, 1.5, [P("cucchiaio", 20), P("porzione", 45)], 30, "g"],
  ["maionese", "Maionese", "grassi", "g", 655, 1.0, 2.1, 70.0, 0.0, [P("cucchiaino", 5), P("cucchiaio", 15)], 15, "g"],
  ["guacamole", "Salsa guacamole", "grassi", "g", 152, 2.0, 8.5, 13.5, 6.5, [P("cucchiaio", 20), P("porzione", 50)], 40, "g"],
  ["salsa_soia", "Salsa di soia", "grassi", "ml", 53, 8.1, 4.9, 0.6, 0.8, [P("cucchiaino", 5), P("cucchiaio", 15)], 1, "cucchiaio"],
  ["aceto_balsamico", "Aceto balsamico", "grassi", "ml", 88, 0.5, 17.0, 0.0, 0.0, [P("cucchiaio", 15)], 1, "cucchiaio"],

  // ── Piatti Pronti / Fuori Casa ──────────────────────────────────────────────
  ["pizza_margherita", "Pizza Margherita (tonda)", "piatti", "g", 266, 11.0, 33.0, 10.0, 2.0, [P("pizza intera", 300), P("fetta", 75)], 1, "pizza intera"],
  ["pizza_marinara", "Pizza Marinara", "piatti", "g", 238, 7.5, 38.0, 5.8, 2.2, [P("pizza intera", 270), P("fetta", 68)], 1, "pizza intera"],
  ["pizza_diavola", "Pizza Diavola / salame piccante", "piatti", "g", 295, 12.2, 31.5, 13.5, 2.0, [P("pizza intera", 330), P("fetta", 82)], 1, "pizza intera"],
  ["pizza_prosciutto_funghi", "Pizza Prosciutto e Funghi", "piatti", "g", 252, 11.8, 30.0, 9.5, 2.1, [P("pizza intera", 340), P("fetta", 85)], 1, "pizza intera"],
  ["pizza_vegetariana", "Pizza Vegetariana / ortolana", "piatti", "g", 230, 9.5, 31.0, 7.5, 2.8, [P("pizza intera", 340), P("fetta", 85)], 1, "pizza intera", ["ortolana"]],
  ["focaccia", "Focaccia ligure / bianca", "piatti", "g", 315, 7.2, 46.0, 11.2, 2.4, [P("trancio", 100), P("pezzo", 150)], 100, "g"],
  ["panino_prosciutto_formaggio", "Panino prosciutto e formaggio", "piatti", "g", 270, 12.5, 32.0, 10.0, 1.8, [P("panino", 140)], 1, "panino"],
  ["tramezzino", "Tramezzino misto", "piatti", "g", 258, 9.5, 27.0, 12.5, 1.5, [P("tramezzino", 95)], 1, "tramezzino"],
  ["toast", "Toast prosciutto e formaggio", "piatti", "g", 285, 13.5, 28.0, 13.0, 1.6, [P("toast", 110)], 1, "toast"],
  ["piadina_crudo_squacquerone", "Piadina crudo, squacquerone e rucola", "piatti", "g", 285, 12.5, 27.0, 14.0, 1.5, [P("piadina", 230)], 1, "piadina"],
  ["kebab", "Kebab (piadina o panino completo)", "piatti", "g", 220, 11.5, 22.0, 9.5, 2.0, [P("kebab intero", 380)], 1, "kebab intero", ["doner kebab"]],
  ["hamburger_completo", "Hamburger completo (con panino)", "piatti", "g", 255, 14.0, 24.0, 11.5, 1.5, [P("panino", 210)], 1, "panino", ["burger panino"]],
  ["cheeseburger", "Cheeseburger completo", "piatti", "g", 275, 15.0, 24.0, 13.0, 1.5, [P("panino", 225)], 1, "panino"],
  ["patatine_fritte", "Patatine fritte", "piatti", "g", 312, 3.4, 41.4, 14.7, 3.8, [P("porzione piccola", 80), P("porzione media", 120), P("porzione grande", 170)], 120, "g"],
  ["lasagne_bolognese", "Lasagne alla bolognese", "piatti", "g", 165, 9.0, 15.0, 7.6, 1.2, [P("porzione", 280)], 280, "g", ["lasagna"]],
  ["pasta_ragu", "Pasta al ragù (piatto pronto)", "piatti", "g", 168, 8.2, 21.0, 5.5, 1.5, [P("porzione", 250)], 250, "g"],
  ["pasta_carbonara", "Pasta alla carbonara", "piatti", "g", 232, 9.5, 23.0, 11.5, 1.1, [P("porzione", 250)], 250, "g", ["carbonara"]],
  ["pasta_pesto", "Pasta al pesto", "piatti", "g", 215, 6.2, 24.0, 10.5, 1.6, [P("porzione", 240)], 240, "g"],
  ["risotto_funghi", "Risotto ai funghi / zafferano", "piatti", "g", 155, 3.5, 22.0, 5.8, 0.9, [P("porzione", 260)], 260, "g", ["risotto"]],
  ["sushi_nigiri", "Sushi nigiri salmone", "piatti", "g", 145, 7.5, 21.0, 3.2, 0.5, [P("pezzo", 35), P("porzione (6 pz)", 210)], 4, "pezzo", ["nigiri"]],
  ["sushi_hosomaki", "Sushi hosomaki (salmone/tonno)", "piatti", "g", 138, 6.0, 24.0, 1.8, 0.7, [P("pezzo", 20), P("rotolo (6 pz)", 120)], 6, "pezzo", ["maki", "hosomaki"]],
  ["sushi_uramaki", "Sushi uramaki / roll misti", "piatti", "g", 172, 6.8, 25.0, 4.9, 1.2, [P("pezzo", 32), P("porzione (8 pz)", 256)], 8, "pezzo", ["uramaki", "california roll", "sushi"]],
  ["poke_salmone", "Pokè bowl salmone", "piatti", "g", 148, 8.2, 18.0, 4.6, 1.8, [P("regular", 380), P("large", 480)], 1, "regular", ["poke", "pokè"]],
  ["poke_pollo", "Pokè bowl pollo", "piatti", "g", 138, 9.8, 17.5, 3.2, 1.9, [P("regular", 380), P("large", 480)], 1, "regular", ["poke pollo"]],
  ["insalatona_tonno", "Insalatona mista con tonno/pollo", "piatti", "g", 95, 9.5, 4.5, 4.2, 1.8, [P("ciotola", 300)], 1, "ciotola", ["insalatona"]],
  ["frittata_verdure", "Frittata di verdure", "piatti", "g", 142, 9.2, 3.5, 10.2, 1.2, [P("fetta", 100), P("porzione", 180)], 180, "g", ["omelette"]],
  ["cotoletta", "Cotoletta alla milanese", "piatti", "g", 265, 17.5, 16.0, 14.5, 0.8, [P("cotoletta", 150)], 1, "cotoletta"],
  ["polpette_sugo", "Polpette al sugo", "piatti", "g", 175, 12.5, 8.0, 10.2, 0.9, [P("polpetta", 45), P("porzione (4 pz)", 180)], 4, "polpetta"],
  ["parmigiana", "Parmigiana di melanzane", "piatti", "g", 168, 7.2, 8.5, 11.8, 2.2, [P("porzione", 220)], 220, "g"],
  ["arancino", "Arancino / supplì", "piatti", "g", 235, 6.8, 27.0, 11.0, 1.3, [P("arancino", 160), P("suppli", 95)], 1, "arancino", ["supplì", "arancina"]],

  // ── Dolci e Snack ───────────────────────────────────────────────────────────
  ["cioccolato_70", "Cioccolato fondente 70%", "dolci", "g", 566, 7.5, 34.0, 42.0, 10.0, [P("quadratino", 5), P("porzione", 20)], 20, "g", ["fondente"]],
  ["cioccolato_85", "Cioccolato fondente 85%", "dolci", "g", 588, 9.5, 22.0, 48.0, 13.0, [P("quadratino", 5), P("porzione", 20)], 20, "g"],
  ["cioccolato_latte", "Cioccolato al latte", "dolci", "g", 535, 7.6, 59.4, 29.7, 3.4, [P("quadratino", 5), P("porzione", 25)], 20, "g"],
  ["biscotti_secchi", "Biscotti secchi", "dolci", "g", 425, 7.5, 76.0, 9.5, 2.5, [P("biscotto", 7), P("porzione", 35)], 4, "biscotto", ["oro saiwa", "oswego"]],
  ["biscotti_frollini", "Biscotti frollini", "dolci", "g", 472, 6.8, 67.5, 19.0, 2.5, [P("biscotto", 10), P("porzione", 40)], 4, "biscotto", ["gocciole", "macine"]],
  ["biscotti_integrali", "Biscotti integrali", "dolci", "g", 435, 8.2, 62.0, 15.5, 6.8, [P("biscotto", 10), P("porzione", 40)], 4, "biscotto"],
  ["cornetto_vuoto", "Cornetto / brioche vuoto", "dolci", "g", 406, 8.2, 46.0, 21.0, 2.5, [P("cornetto", 60)], 1, "cornetto", ["brioche", "croissant"]],
  ["cornetto_crema", "Cornetto alla crema / cioccolato", "dolci", "g", 390, 6.8, 49.0, 18.5, 2.0, [P("cornetto", 85)], 1, "cornetto", ["brioche crema", "cornetto nutella"]],
  ["torta_margherita", "Torta margherita / al cioccolato", "dolci", "g", 365, 6.0, 52.0, 14.5, 1.5, [P("fetta", 70)], 1, "fetta", ["torta fatta in casa"]],
  ["crostata", "Crostata alla marmellata", "dolci", "g", 385, 5.2, 62.0, 12.8, 2.0, [P("fetta", 75)], 1, "fetta"],
  ["tiramisu", "Tiramisù", "dolci", "g", 285, 6.0, 28.0, 16.5, 0.8, [P("porzione", 120)], 1, "porzione"],
  ["gelato_crema", "Gelato artigianale alle creme", "dolci", "g", 215, 3.8, 26.0, 10.5, 0.4, [P("pallina", 60), P("coppetta", 130)], 1, "coppetta", ["gelato"]],
  ["gelato_frutta", "Gelato / sorbetto alla frutta", "dolci", "g", 132, 0.8, 30.5, 0.5, 0.8, [P("pallina", 60), P("coppetta", 130)], 1, "coppetta", ["sorbetto"]],
  ["miele", "Miele", "dolci", "g", 304, 0.3, 82.4, 0.0, 0.2, [P("cucchiaino", 7), P("cucchiaio", 20)], 1, "cucchiaino"],
  ["marmellata", "Marmellata / confettura classica", "dolci", "g", 242, 0.5, 59.0, 0.1, 1.5, [P("cucchiaino", 10), P("cucchiaio", 25)], 1, "cucchiaio", ["confettura"]],
  ["marmellata_light", "Marmellata senza zuccheri aggiunti", "dolci", "g", 130, 0.6, 30.0, 0.1, 2.0, [P("cucchiaino", 10), P("cucchiaio", 25)], 1, "cucchiaio", ["hero light", "rigoni"]],
  ["crema_nocciole", "Crema spalmabile alle nocciole (Nutella)", "dolci", "g", 539, 6.3, 57.5, 30.9, 3.4, [P("cucchiaino", 10), P("cucchiaio", 20)], 1, "cucchiaio", ["nutella"]],
  ["zucchero", "Zucchero bianco / di canna", "dolci", "g", 387, 0.0, 100.0, 0.0, 0.0, [P("cucchiaino", 5), P("bustina", 5)], 1, "cucchiaino"],
  ["muffin", "Muffin", "dolci", "g", 377, 5.5, 51.0, 17.0, 1.8, [P("muffin", 75)], 1, "muffin"],
  ["barretta_cereali", "Barretta ai cereali", "dolci", "g", 412, 6.5, 68.0, 12.5, 5.0, [P("barretta", 25)], 1, "barretta"],
  ["popcorn", "Popcorn (salati, poco olio)", "dolci", "g", 425, 11.0, 68.0, 11.5, 12.0, [P("porzione", 30)], 30, "g"],

  // ── Bevande ─────────────────────────────────────────────────────────────────
  ["caffe_amaro", "Caffè espresso amaro", "bevande", "ml", 2, 0.1, 0.0, 0.0, 0.0, [P("tazzina", 30)], 1, "tazzina", ["espresso", "caffè"]],
  ["caffe_zuccherato", "Caffè espresso zuccherato (1 bustina)", "bevande", "ml", 67, 0.1, 16.5, 0.0, 0.0, [P("tazzina", 30)], 1, "tazzina"],
  ["cappuccino", "Cappuccino (senza zucchero)", "bevande", "ml", 44, 2.4, 3.6, 2.2, 0.0, [P("tazza", 180)], 1, "tazza"],
  ["caffe_macchiato", "Caffè macchiato", "bevande", "ml", 18, 1.0, 1.5, 0.8, 0.0, [P("tazzina", 50)], 1, "tazzina"],
  ["te_non_zuccherato", "Tè / tisana non zuccherato", "bevande", "ml", 1, 0.0, 0.2, 0.0, 0.0, [P("tazza", 250)], 1, "tazza", ["tisana", "camomilla", "the"]],
  ["te_freddo", "Tè freddo zuccherato", "bevande", "ml", 28, 0.0, 7.0, 0.0, 0.0, [P("lattina", 330), P("bicchiere", 250)], 1, "lattina", ["estathe"]],
  ["succo_frutta", "Succo di frutta", "bevande", "ml", 48, 0.3, 11.5, 0.1, 0.2, [P("bicchiere", 200), P("brick", 200)], 1, "bicchiere"],
  ["bibita_zuccherata", "Bibita gassata zuccherata (cola/aranciata)", "bevande", "ml", 42, 0.0, 10.6, 0.0, 0.0, [P("lattina", 330), P("bicchiere", 250)], 1, "lattina", ["coca cola", "fanta", "sprite"]],
  ["bibita_zero", "Bibita gassata Zero / Light", "bevande", "ml", 0, 0.0, 0.0, 0.0, 0.0, [P("lattina", 330), P("bicchiere", 250)], 1, "lattina", ["coca zero", "pepsi max"]],
  ["birra_chiara", "Birra chiara (lager ~5°)", "bevande", "ml", 43, 0.5, 3.6, 0.0, 0.0, [P("piccola", 200), P("lattina", 330), P("media", 400)], 1, "lattina", ["birra"]],
  ["birra_ipa", "Birra IPA / doppio malto", "bevande", "ml", 58, 0.5, 4.8, 0.0, 0.0, [P("lattina", 330), P("media", 400)], 1, "lattina"],
  ["vino_rosso", "Vino rosso", "bevande", "ml", 85, 0.1, 2.6, 0.0, 0.0, [P("calice", 150)], 1, "calice"],
  ["vino_bianco", "Vino bianco", "bevande", "ml", 82, 0.1, 2.6, 0.0, 0.0, [P("calice", 150)], 1, "calice"],
  ["prosecco", "Prosecco / spumante", "bevande", "ml", 76, 0.1, 1.5, 0.0, 0.0, [P("calice", 125)], 1, "calice"],
  ["spritz", "Spritz (Aperol / Campari)", "bevande", "ml", 115, 0.1, 11.0, 0.0, 0.0, [P("bicchiere", 200)], 1, "bicchiere", ["aperitivo", "aperol"]],
  ["sport_drink", "Bevanda isotonica / sport drink", "bevande", "ml", 26, 0.0, 6.4, 0.0, 0.0, [P("bottiglia", 500), P("bicchiere", 250)], 1, "bottiglia", ["gatorade", "powerade"]],
  ["frullato_frutta", "Frullato di frutta / smoothie", "bevande", "ml", 55, 0.6, 13.0, 0.2, 1.5, [P("bicchiere", 250)], 1, "bicchiere", ["smoothie"]],
]

export const FOOD_CATALOG: CatalogFood[] = RAW_FOODS.map(
  ([id, name, category, baseUnit, kcal, protein_g, carbs_g, fat_g, fiber_g, portions, defaultQty, defaultUnit, aliases]) => ({
    id,
    name,
    aliases,
    category,
    baseUnit,
    kcal,
    protein_g,
    carbs_g,
    fat_g,
    fiber_g,
    portions,
    defaultQty,
    defaultUnit,
  }),
)

const BY_ID = new Map(FOOD_CATALOG.map((f) => [f.id, f]))

export function normalizeFoodQuery(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, " ")
    .replace(/[^a-z0-9%\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

interface SearchIndexEntry {
  food: CatalogFood
  nameNorm: string
  allNorm: string
}

const SEARCH_INDEX: SearchIndexEntry[] = FOOD_CATALOG.map((food) => {
  const nameNorm = normalizeFoodQuery(food.name)
  const aliasesNorm = (food.aliases ?? []).map(normalizeFoodQuery).join(" ")
  return {
    food,
    nameNorm,
    allNorm: `${nameNorm} ${aliasesNorm} ${normalizeFoodQuery(FOOD_CATEGORY_LABELS[food.category])}`.trim(),
  }
})

export function findCatalogFoodById(id: string): CatalogFood | undefined {
  return BY_ID.get(id)
}

export function matchCatalogFoodByName(name: string): CatalogFood | undefined {
  const q = normalizeFoodQuery(name)
  if (!q) return undefined
  const exact = SEARCH_INDEX.find((e) => e.nameNorm === q)
  if (exact) return exact.food
  const exactAlias = SEARCH_INDEX.find((e) => (e.food.aliases ?? []).some((a) => normalizeFoodQuery(a) === q))
  if (exactAlias) return exactAlias.food
  const hits = searchCatalogFoods(name, "all", 1)
  return hits[0]
}

export function searchCatalogFoods(query: string, category: FoodCategory | "all" = "all", limit = 40): CatalogFood[] {
  const q = normalizeFoodQuery(query)
  const tokens = q ? q.split(" ").filter(Boolean) : []
  const pool = category === "all" ? SEARCH_INDEX : SEARCH_INDEX.filter((e) => e.food.category === category)

  if (tokens.length === 0) {
    return pool.slice(0, limit).map((e) => e.food)
  }

  const scored: Array<{ food: CatalogFood; score: number }> = []
  for (const entry of pool) {
    if (!tokens.every((t) => entry.allNorm.includes(t))) continue
    let score = 0
    if (entry.nameNorm === q) score += 100
    else if (entry.nameNorm.startsWith(q)) score += 60
    else if (entry.nameNorm.includes(q)) score += 35
    for (const t of tokens) {
      if (entry.nameNorm.startsWith(t)) score += 12
      else if (entry.nameNorm.includes(t)) score += 6
    }
    score -= Math.min(20, entry.nameNorm.length * 0.15)
    scored.push({ food: entry.food, score })
  }

  scored.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name, "it"))
  return scored.slice(0, limit).map((x) => x.food)
}

export function getFoodUnits(food: CatalogFood): FoodUnitOption[] {
  return [
    { unit: food.baseUnit, label: food.baseUnit, gramsPerUnit: 1 },
    ...food.portions.map((p) => ({
      unit: p.label,
      label: `${p.label} (${p.grams} ${food.baseUnit})`,
      gramsPerUnit: p.grams,
    })),
  ]
}

const r1 = (n: number) => Math.round(n * 10) / 10

export function computeFoodMacros(food: CatalogFood, quantity: number, unit: string): Macros & { grams: number } {
  const safeQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0
  const portion = food.portions.find((p) => p.label.toLowerCase() === unit.toLowerCase())
  const gramsPerUnit = unit === "g" || unit === "ml" ? 1 : (portion?.grams ?? 1)
  const grams = safeQty * gramsPerUnit
  const factor = grams / 100
  return {
    grams: r1(grams),
    kcal: Math.round(food.kcal * factor),
    protein_g: r1(food.protein_g * factor),
    carbs_g: r1(food.carbs_g * factor),
    fat_g: r1(food.fat_g * factor),
    fiber_g: r1((food.fiber_g ?? 0) * factor),
    missing: 0,
  }
}
