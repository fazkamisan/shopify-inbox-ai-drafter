/** Settings you may want to change. */

export const FALLBACK_REPLY = "Let me check with the merchant.";
export const MODEL = "nvidia/nemotron-3.5-super-vl:free";

const ALMOND = ["prunus amygdalus dulcis", "almond"];
const COCONUT = ["cocos nucifera"];
const PARABENS = ["methylparaben", "propylparaben", "butylparaben", "ethylparaben"];

/**
 * Labels print Latin names; shoppers use everyday ones. This only translates
 * names. It never says what a product contains: the page decides that.
 */
export const LABEL_NAMES = new Map<string, string[]>([
  ["almond", ALMOND],
  ["almond oil", ALMOND],
  ["aloe", ["aloe barbadensis"]],
  ["argan oil", ["argania spinosa"]],
  ["beeswax", ["cera alba"]],
  ["coconut", COCONUT],
  ["coconut oil", COCONUT],
  ["fragrance", ["parfum"]],
  ["honey", ["mel (honey)"]],
  ["lavender oil", ["lavandula angustifolia"]],
  ["paraben", PARABENS],
  ["parabens", PARABENS],
  ["shea butter", ["butyrospermum parkii"]],
  ["vitamin c", ["ascorbic acid", "ascorbyl"]],
  ["vitamin e", ["tocopherol"]],
]);

export const PEANUT_LABEL_NAMES = ["peanut", "arachis"];
export const NUT_LABEL_NAMES = [
  ...ALMOND, "macadamia", "walnut", "cashew", "hazelnut", "pistachio", "pecan",
  ...PEANUT_LABEL_NAMES,
];

/** Words shoppers use -> the product type they imply. Only raises a review note. First match wins. */
export const PRODUCT_WORDS: ReadonlyArray<readonly [word: string, productType: string]> = [
  ["lip balm", "Lip Balm"], ["lip one", "Lip Balm"], ["serum", "Serum"],
  ["cleanser", "Cleanser"], ["cleansing", "Cleanser"], ["bar soap", "Cleanser"],
  ["toner", "Toner"], ["mask", "Mask"], ["sunscreen", "Sunscreen"],
  ["body oil", "Body Oil"], ["face oil", "Body Oil"], ["scalp oil", "Body Oil"],
  ["cream", "Moisturizer"], ["lotion", "Moisturizer"], ["moisturiser", "Moisturizer"],
  ["body butter", "Moisturizer"], ["balm", "Balm"], ["scrub", "Scrub"],
];
