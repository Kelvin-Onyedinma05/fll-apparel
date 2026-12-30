export type Size =
  | "S"
  | "M"
  | "L"
  | "XL"
  | "One Size"
  | "EU 40 / US 7"
  | "EU 41 / US 8"
  | "EU 42 / US 9"
  | "EU 43 / US 10"
  | "EU 44 / US 11"
  | "EU 45 / US 12";

export const APPAREL_SIZES: Size[] = ["S", "M", "L", "XL"];

export const FOOTWEAR_SIZES: Size[] = [
  "EU 40 / US 7",
  "EU 41 / US 8",
  "EU 42 / US 9",
  "EU 43 / US 10",
  "EU 44 / US 11",
  "EU 45 / US 12",
];

export const SIZES: Size[] = [...APPAREL_SIZES, "One Size", ...FOOTWEAR_SIZES];

// Categories are free text in the database, so admins can add new ones.
export type Category = string;

export type ProductVariantView = {
  id: string;
  size: string;
  stock: number;
  held: number;
};

export type Product = {
  id: string;
  name: string;
  color: string;
  brand: string;
  category: string;
  tagline: { en: string; es: string };
  image: string;
  backImage?: string;
  note?: string;
  accent: string;
  accentSoft: string;
  price: number;
  /** Original price from Supabase (compare_at_price). Shown crossed out only when it is higher than price. */
  compareAtPrice?: number | null;
  /** Live catalog: buyer-available units per size (stock - held_qty). */
  initial: Partial<Record<Size, number>>;
  isActive?: boolean;
  sortOrder?: number;
  images?: string[];
  variants?: ProductVariantView[];
  /** Raw bilingual fields from the database (used by the admin editor). */
  titleEs?: string;
  descriptionEn?: string;
  descriptionEs?: string;
};

/**
 * Seed catalog. The live storefront does NOT read this list: products and stock
 * come from Supabase (src/lib/catalog.ts). This list is the source for
 * supabase/seed.sql (run scripts/generate-seed.mjs after editing).
 */
export const PRODUCTS: Product[] = [
  // ---------- Long Sleeves (18) ----------
  {
    id: "erd-ls-black",
    name: "Enfants Riches Déprimés Distressed LS",
    color: "Black",
    brand: "Enfants Riches Déprimés",
    category: "Long Sleeves",
    tagline: {
      en: "Distressed black long-sleeve tee with faded graphic work and a lived-in, heavyweight feel.",
      es: "Camiseta negra de manga larga con efecto desgastado, gráficos descoloridos y tacto robusto.",
    },
    image: "/products/erd-ls-black.jpg.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 70,
    initial: { S: 2, M: 1, XL: 1 },
  },
  {
    id: "black-red-cross",
    name: "Chrome Hearts Lips & Cross LS",
    color: "Black / Red / Green",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "Black long-sleeve tee with red and green Chrome Hearts crosses down both sleeves.",
      es: "Camiseta negra de manga larga con cruces rojas y verdes de Chrome Hearts en ambas mangas.",
    },
    image: "/products/black-red-cross.jpg",
    accent: "#DC2626",
    accentSoft: "#FDECEC",
    price: 70,
    initial: { S: 1, M: 5, L: 1, XL: 3 },
  },
  {
    id: "black-blue-cross",
    name: "Chrome Hearts Triple Cross LS",
    color: "Black / Light Blue",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "Black long-sleeve tee with light blue triple-cross sleeve graphics and a bold back cross.",
      es: "Camiseta negra de manga larga con gráficos de triple cruz en azul claro en las mangas y una cruz grande en la espalda.",
    },
    image: "/products/black-blue-cross.jpg",
    accent: "#0284C7",
    accentSoft: "#EAF5FC",
    price: 70,
    initial: { S: 3, M: 3, L: 1, XL: 2 },
  },
  {
    id: "ch-ls-red-lipstick",
    name: 'Chrome Hearts "Lipstick" LS',
    color: "Red",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "Bright red long-sleeve tee with tonal Chrome Hearts script and lipstick graphic.",
      es: "Camiseta roja de manga larga con letras tonales de Chrome Hearts y gráfico de labial.",
    },
    image: "/products/ch-ls-red-lipstick.jpeg",
    accent: "#DC2626",
    accentSoft: "#FDECEC",
    price: 70,
    initial: { S: 2, L: 2, XL: 2 },
  },
  {
    id: "white-orange-hollywood",
    name: "Chrome Hearts Hollywood Cross LS",
    color: "White / Orange",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "White long-sleeve tee with orange gothic sleeves, a chest cross and the Hollywood back print.",
      es: "Camiseta blanca de manga larga con mangas góticas naranjas, cruz en el pecho y estampado Hollywood en la espalda.",
    },
    image: "/products/white-orange-hollywood.jpg",
    accent: "#FF5A1F",
    accentSoft: "#FFF1EA",
    price: 70,
    initial: { S: 2, M: 3, L: 3 },
  },
  {
    id: "ch-ls-royal-blue-space",
    name: 'Chrome Hearts "Space" Flame LS',
    color: "Royal Blue",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "Royal blue long-sleeve tee with flame graphics and Chrome Hearts lettering.",
      es: "Camiseta azul rey de manga larga con gráficos de llamas y letras de Chrome Hearts.",
    },
    image: "/products/ch-ls-royal-blue-space.jpeg",
    accent: "#1D4ED8",
    accentSoft: "#EEF2FF",
    price: 70,
    initial: { S: 1, M: 4, L: 3, XL: 2 },
  },
  {
    id: "ch-ls-light-blue-brain-new",
    name: 'Chrome Hearts "Brain New" LS',
    color: "Light Blue",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "Light blue long-sleeve tee with the Brain New graphic and sleeve branding.",
      es: "Camiseta azul claro de manga larga con el gráfico Brain New y la marca en las mangas.",
    },
    image: "/products/ch-ls-light-blue-brain-new.jpeg",
    accent: "#0EA5E9",
    accentSoft: "#E8F6FE",
    price: 70,
    initial: { S: 2, M: 4, L: 1, XL: 2 },
  },
  {
    id: "ch-ls-raglan-white-black",
    name: "Chrome Hearts Horseshoe Raglan LS",
    color: "White / Black",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "White long-sleeve raglan with black sleeves and Chrome Hearts horseshoe logos.",
      es: "Manga larga raglán blanca con mangas negras y logos de herradura de Chrome Hearts.",
    },
    image: "/products/ch-ls-raglan-white-black.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 70,
    initial: { L: 4, XL: 3 },
  },
  {
    id: "ch-ls-black-multicolor",
    name: "Chrome Hearts Multicolor Crosses LS",
    color: "Black",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "Black long-sleeve tee covered in multicolor Chrome Hearts crosses front and back.",
      es: "Camiseta negra de manga larga con cruces multicolores de Chrome Hearts al frente y espalda.",
    },
    image: "/products/ch-ls-black-multicolor.jpeg",
    accent: "#7C3AED",
    accentSoft: "#F5F3FF",
    price: 70,
    initial: { S: 3, M: 2, L: 5, XL: 3 },
  },
  {
    id: "ch-ls-raglan-white-black-pink",
    name: "Chrome Hearts Pink Horseshoe Raglan LS",
    color: "White / Black",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "White raglan long-sleeve with black sleeves and pink Chrome Hearts horseshoe logos.",
      es: "Manga larga raglán blanca con mangas negras y logos de herradura de Chrome Hearts en rosa.",
    },
    image: "/products/ch-ls-raglan-white-black-pink.jpeg",
    accent: "#DB2777",
    accentSoft: "#FDF2F8",
    price: 70,
    initial: { S: 2, M: 4, L: 3, XL: 1 },
  },
  {
    id: "ch-ls-floral-black-white",
    name: "Chrome Hearts Floral Sleeve LS",
    color: "Black / White",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "Black long-sleeve tee with white Chrome Hearts floral sleeve prints.",
      es: "Camiseta negra de manga larga con estampados florales blancos de Chrome Hearts en las mangas.",
    },
    image: "/products/ch-ls-floral-black-white.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 70,
    initial: { S: 2, M: 2 },
  },
  {
    id: "ch-ls-orange-build",
    name: 'Chrome Hearts "Build" Graphic LS',
    color: "Orange",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "Orange long-sleeve tee with tonal Chrome Hearts Build graphics and sleeve branding.",
      es: "Camiseta naranja de manga larga con gráficos tonales Build de Chrome Hearts y marca en las mangas.",
    },
    image: "/products/ch-ls-orange-build.jpeg",
    accent: "#FF5A1F",
    accentSoft: "#FFF1EA",
    price: 70,
    initial: { S: 2, M: 4, L: 3 },
  },
  {
    id: "ch-ls-floral-black-pink-front",
    name: "Chrome Hearts Floral Sleeve LS",
    color: "Black / Pink",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "Black long-sleeve tee with pink Chrome Hearts floral sleeve prints and back lettering.",
      es: "Camiseta negra de manga larga con estampados florales rosas de Chrome Hearts en las mangas y letras en la espalda.",
    },
    image: "/products/ch-ls-floral-black-pink-front.jpeg",
    backImage: "/products/ch-ls-floral-black-pink-back.jpeg",
    accent: "#DB2777",
    accentSoft: "#FDF2F8",
    price: 70,
    initial: { S: 4, M: 3, L: 6, XL: 1 },
  },
  {
    id: "ch-ls-raglan-white-blue",
    name: "Chrome Hearts Gothic CH Raglan LS",
    color: "White / Blue",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "White long-sleeve raglan with blue sleeves and gothic Chrome Hearts lettering.",
      es: "Manga larga raglán blanca con mangas azules y letras góticas de Chrome Hearts.",
    },
    image: "/products/ch-ls-raglan-white-blue.jpeg",
    accent: "#0284C7",
    accentSoft: "#EAF5FC",
    price: 70,
    initial: { S: 4, M: 5, L: 6, XL: 3 },
  },
  {
    id: "ch-ls-lime-green-sex-records",
    name: 'Chrome Hearts "Sex Records" LS',
    color: "Lime Green",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "Lime green long-sleeve tee with the bold Sex Records graphic.",
      es: "Camiseta verde lima de manga larga con el gráfico llamativo Sex Records.",
    },
    image: "/products/ch-ls-lime-green-sex-records.jpeg",
    accent: "#65A30D",
    accentSoft: "#F4F9E8",
    price: 70,
    initial: { S: 4, M: 4, L: 6, XL: 3 },
  },
  {
    id: "ch-ls-triple-cross-white-blue",
    name: "Chrome Hearts Triple Cross LS",
    color: "White / Light Blue",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "White long-sleeve tee with light blue triple-cross graphics on the sleeves and back.",
      es: "Camiseta blanca de manga larga con gráficos de triple cruz en azul claro en mangas y espalda.",
    },
    image: "/products/ch-ls-triple-cross-white-blue.jpeg",
    accent: "#0EA5E9",
    accentSoft: "#E8F6FE",
    price: 70,
    initial: { S: 2, M: 5, L: 5, XL: 1 },
  },
  {
    id: "ch-ls-magenta-spiderweb",
    name: "Chrome Hearts Spiderweb & Lips LS",
    color: "Magenta",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "Magenta long-sleeve tee with spiderweb and lips graphics plus sleeve branding.",
      es: "Camiseta magenta de manga larga con gráficos de telaraña y labios más marca en las mangas.",
    },
    image: "/products/ch-ls-magenta-spiderweb.jpeg",
    accent: "#C026D3",
    accentSoft: "#FAF0FD",
    price: 70,
    initial: { S: 3, M: 3, L: 4, XL: 3 },
  },
  {
    id: "ch-ls-vneck-floral-black-white",
    name: "Chrome Hearts V-Neck Floral Sleeve LS",
    color: "Black / White",
    brand: "Chrome Hearts",
    category: "Long Sleeves",
    tagline: {
      en: "Black V-neck long-sleeve tee with white floral Chrome Hearts sleeve prints.",
      es: "Camiseta negra de cuello V y manga larga con estampados florales blancos de Chrome Hearts en las mangas.",
    },
    image: "/products/ch-ls-vneck-floral-black-white.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 70,
    initial: { S: 4, M: 3, L: 1 },
  },

  // ---------- Sets (7) ----------
  {
    id: "alo-quarterzip-black",
    name: "Alo Quarter-Zip Fleece Set",
    color: "Black",
    brand: "Alo",
    category: "Sets",
    tagline: {
      en: "Black quarter-zip fleece set with matching relaxed-fit pants.",
      es: "Conjunto negro de polar con medio cierre y pantalón de corte relajado.",
    },
    image: "/products/alo-quarterzip-black.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 160,
    initial: { S: 2 },
  },
  {
    id: "alo-quarterzip-navy",
    name: "Alo Quarter-Zip Fleece Set",
    color: "Navy",
    brand: "Alo",
    category: "Sets",
    tagline: {
      en: "Navy quarter-zip fleece set with matching relaxed-fit pants.",
      es: "Conjunto azul marino de polar con medio cierre y pantalón de corte relajado.",
    },
    image: "/products/alo-quarterzip-navy.jpeg",
    accent: "#1E3A8A",
    accentSoft: "#EEF2FF",
    price: 160,
    initial: { S: 2, M: 2, L: 1 },
  },
  {
    id: "alo-quarterzip-grey",
    name: "Alo Quarter-Zip Fleece Set",
    color: "Grey",
    brand: "Alo",
    category: "Sets",
    tagline: {
      en: "Grey quarter-zip fleece set with matching relaxed-fit pants.",
      es: "Conjunto gris de polar con medio cierre y pantalón de corte relajado.",
    },
    image: "/products/alo-quarterzip-grey.jpeg",
    accent: "#52525B",
    accentSoft: "#F4F4F5",
    price: 160,
    initial: { S: 1, M: 0, L: 1 },
  },
  {
    id: "supreme-set-black",
    name: "Supreme Graphic Hoodie Set",
    color: "Black",
    brand: "Supreme",
    category: "Sets",
    tagline: {
      en: "Black Supreme hoodie and matching pants with bold graphic prints.",
      es: "Conjunto negro de hoodie y pantalón Supreme con gráficos llamativos.",
    },
    image: "/products/supreme-set-black.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 180,
    initial: { S: 0 },
  },
  {
    id: "supreme-set-grey",
    name: "Supreme Graphic Hoodie Set",
    color: "Grey",
    brand: "Supreme",
    category: "Sets",
    tagline: {
      en: "Grey Supreme hoodie and matching pants with bold graphic prints.",
      es: "Conjunto gris de hoodie y pantalón Supreme con gráficos llamativos.",
    },
    image: "/products/supreme-set-grey.jpeg",
    accent: "#52525B",
    accentSoft: "#F4F4F5",
    price: 180,
    initial: { S: 1, M: 1, L: 1 },
  },
  {
    id: "supreme-set-pink",
    name: "Supreme Graphic Hoodie Set",
    color: "Pink",
    brand: "Supreme",
    category: "Sets",
    tagline: {
      en: "Pink Supreme hoodie and matching pants with bold graphic prints.",
      es: "Conjunto rosa de hoodie y pantalón Supreme con gráficos llamativos.",
    },
    image: "/products/supreme-set-pink.jpeg",
    accent: "#DB2777",
    accentSoft: "#FDF2F8",
    price: 180,
    initial: { S: 2, M: 2, L: 2 },
  },
  {
    id: "supreme-set-sky-blue",
    name: "Supreme Graphic Hoodie Set",
    color: "Sky Blue",
    brand: "Supreme",
    category: "Sets",
    tagline: {
      en: "Sky blue Supreme hoodie and matching pants with bold graphic prints.",
      es: "Conjunto azul cielo de hoodie y pantalón Supreme con gráficos llamativos.",
    },
    image: "/products/supreme-set-sky-blue.jpeg",
    accent: "#0EA5E9",
    accentSoft: "#E8F6FE",
    price: 180,
    initial: { S: 2, M: 2 },
  },

  // ---------- Hoodies (1) ----------
  {
    id: "ch-zip-hoodie-black-la",
    name: "Chrome Hearts Los Angeles Zip-Up Hoodie",
    color: "Black",
    brand: "Chrome Hearts",
    category: "Hoodies",
    tagline: {
      en: "Black zip-up hoodie with Chrome Hearts Los Angeles graphics.",
      es: "Hoodie negro con cierre y gráficos de Chrome Hearts Los Ángeles.",
    },
    image: "/products/ch-zip-hoodie-black-la.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 95,
    initial: { M: 2 },
  },

  // ---------- Jerseys (3) ----------
  {
    id: "supreme-jersey-10-white-blue",
    name: "Supreme #10 Football Jersey",
    color: "White / Blue",
    brand: "Supreme",
    category: "Jerseys",
    tagline: {
      en: "White and blue Supreme football jersey with the number 10 on the back.",
      es: "Jersey de fútbol Supreme blanco y azul con el número 10 en la espalda.",
    },
    image: "/products/supreme-jersey-10-white-blue.jpeg",
    accent: "#0284C7",
    accentSoft: "#EAF5FC",
    price: 80,
    initial: { S: 0, M: 0, L: 1 },
  },
  {
    id: "supreme-jersey-10-red-gold",
    name: "Supreme #10 Football Jersey",
    color: "Red / Gold",
    brand: "Supreme",
    category: "Jerseys",
    tagline: {
      en: "Red and gold Supreme football jersey with the number 10 on the back.",
      es: "Jersey de fútbol Supreme rojo y dorado con el número 10 en la espalda.",
    },
    image: "/products/supreme-jersey-10-red-gold.jpeg",
    accent: "#DC2626",
    accentSoft: "#FDECEC",
    price: 80,
    initial: { S: 1, M: 1, L: 1 },
  },
  {
    id: "supreme-jersey-10-black-grey",
    name: "Supreme #10 Football Jersey",
    color: "Black / Grey",
    brand: "Supreme",
    category: "Jerseys",
    tagline: {
      en: "Black and grey Supreme football jersey with the number 10 on the back.",
      es: "Jersey de fútbol Supreme negro y gris con el número 10 en la espalda.",
    },
    image: "/products/supreme-jersey-10-black-grey.jpeg",
    accent: "#52525B",
    accentSoft: "#F4F4F5",
    price: 80,
    initial: { M: 1, L: 1 },
  },

  // ---------- Footwear (4) ----------
  {
    id: "lv-clogs-black-shearling",
    name: "LV Shearling Monogram Clogs",
    color: "Black",
    brand: "Louis Vuitton",
    category: "Footwear",
    tagline: {
      en: "Black shearling-lined Louis Vuitton clogs with a monogram finish. Includes box.",
      es: "Zuecos negros de Louis Vuitton con forro de borrego y acabado monograma. Incluye caja.",
    },
    image: "/products/lv-clogs-black-shearling.jpeg",
    note: "Approx. US Men's; includes box",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 200,
    initial: { "EU 40 / US 7": 1, "EU 42 / US 9": 2, "EU 43 / US 10": 1, "EU 44 / US 11": 1, "EU 45 / US 12": 0 },
  },
  {
    id: "dior-slides-aqua-black",
    name: 'Dior "Aqua" Oblique Slides',
    color: "Black",
    brand: "Dior",
    category: "Footwear",
    tagline: {
      en: "Black Dior Aqua slides with Oblique print and orange trim. Includes box and dust bag.",
      es: "Sandalias Dior Aqua negras con estampado Oblique y detalle naranja. Incluye caja y bolsa.",
    },
    image: "/products/dior-slides-aqua-black-orange.jpeg",
    note: "Approx. US Men's; includes box & dust bag",
    accent: "#0E7490",
    accentSoft: "#ECFEFF",
    price: 180,
    initial: { "EU 40 / US 7": 1, "EU 45 / US 12": 2 },
  },
  {
    id: "gucci-slides-platform-black",
    name: "Gucci Platform GG Slides",
    color: "Black",
    brand: "Gucci",
    category: "Footwear",
    tagline: {
      en: "Black Gucci platform slides with GG monogram. Only 1 pair left.",
      es: "Sandalias de plataforma Gucci negras con monograma GG. Solo queda 1 par.",
    },
    image: "/products/gucci-slides-platform-black.jpeg",
    note: "Approx. US Men's; only 1 pair left",
    accent: "#B45309",
    accentSoft: "#FDF6E9",
    price: 180,
    initial: { "EU 41 / US 8": 1 },
  },
  {
    id: "lv-clogs-grey-denim",
    name: "LV Denim Monogram Clogs",
    color: "Grey",
    brand: "Louis Vuitton",
    category: "Footwear",
    tagline: {
      en: "Grey denim Louis Vuitton clogs with a monogram finish. Includes box.",
      es: "Zuecos grises de mezclilla Louis Vuitton con acabado monograma. Incluye caja.",
    },
    image: "/products/lv-clogs-grey-denim.jpeg",
    note: "Approx. US Men's; includes box",
    accent: "#475569",
    accentSoft: "#F1F5F9",
    price: 180,
    initial: { "EU 41 / US 8": 1, "EU 43 / US 10": 1 },
  },

  // ---------- Headwear (8) ----------
  {
    id: "lv-beanie-cream",
    name: "LV Ribbed Knit Beanie",
    color: "Cream",
    brand: "Louis Vuitton",
    category: "Headwear",
    tagline: {
      en: "Cream ribbed knit Louis Vuitton beanie with a tonal monogram patch.",
      es: "Gorro de punto acanalado Louis Vuitton en crema con parche monograma tonal.",
    },
    image: "/products/lv-beanie-cream.jpeg",
    accent: "#A16207",
    accentSoft: "#FBF6EC",
    price: 50,
    initial: { "One Size": 2 },
  },
  {
    id: "lv-beanie-grey-damier",
    name: "LV Damier Checkered Knit Beanie",
    color: "Grey",
    brand: "Louis Vuitton",
    category: "Headwear",
    tagline: {
      en: "Grey knit Louis Vuitton beanie with a Damier checkered pattern.",
      es: "Gorro de punto Louis Vuitton gris con patrón de cuadros Damier.",
    },
    image: "/products/lv-beanie-grey-damier.jpeg",
    accent: "#52525B",
    accentSoft: "#F4F4F5",
    price: 50,
    initial: { "One Size": 0 },
  },
  {
    id: "lv-beanie-black",
    name: "LV Monogram Knit Beanie",
    color: "Black",
    brand: "Louis Vuitton",
    category: "Headwear",
    tagline: {
      en: "Black knit Louis Vuitton beanie with a tonal monogram.",
      es: "Gorro de punto Louis Vuitton negro con monograma tonal.",
    },
    image: "/products/lv-beanie-black.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 50,
    initial: { "One Size": 4 },
  },
  {
    id: "chanel-beanie-cream-black",
    name: "Chanel Ribbed Knit Beanie",
    color: "Cream / Black",
    brand: "Chanel",
    category: "Headwear",
    tagline: {
      en: "Cream ribbed knit Chanel beanie with black trim and interlocking CC logo.",
      es: "Gorro de punto acanalado Chanel en crema con borde negro y logo CC entrelazado.",
    },
    image: "/products/chanel-beanie-cream-black.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 50,
    initial: { "One Size": 1 },
  },
  {
    id: "chanel-beanie-black-white",
    name: "Chanel Knit Beanie",
    color: "Black / White",
    brand: "Chanel",
    category: "Headwear",
    tagline: {
      en: "Black knit Chanel beanie with white lettering and CC logo.",
      es: "Gorro de punto Chanel negro con letras blancas y logo CC.",
    },
    image: "/products/chanel-beanie-black-white.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 50,
    initial: { "One Size": 4 },
  },
  {
    id: "ch-beanie-black-dagger",
    name: "Chrome Hearts Dagger Cross Beanie",
    color: "Black",
    brand: "Chrome Hearts",
    category: "Headwear",
    tagline: {
      en: "Black knit Chrome Hearts beanie with a dagger cross patch.",
      es: "Gorro de punto Chrome Hearts negro con parche de cruz y daga.",
    },
    image: "/products/ch-beanie-black-dagger.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 50,
    initial: { "One Size": 4 },
  },
  {
    id: "ch-trucker-white-black",
    name: "Chrome Hearts Hollywood Trucker Hat",
    color: "White / Black",
    brand: "Chrome Hearts",
    category: "Headwear",
    tagline: {
      en: "White and black Chrome Hearts trucker hat with Hollywood embroidery.",
      es: "Gorra trucker Chrome Hearts blanca y negra con bordado Hollywood.",
    },
    image: "/products/ch-trucker-white-black.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 50,
    initial: { "One Size": 1 },
  },
  {
    id: "amiri-cap-black",
    name: "Amiri Arts District Cap",
    color: "Black",
    brand: "Amiri",
    category: "Headwear",
    tagline: {
      en: "Black Amiri cap with the Arts District logo.",
      es: "Gorra Amiri negra con el logo Arts District.",
    },
    image: "/products/amiri-cap-black.jpeg",
    accent: "#18181B",
    accentSoft: "#F4F4F5",
    price: 50,
    initial: { "One Size": 2 },
  },

  // ---------- Accessories (1) ----------
  {
    id: "lv-bracelet-black",
    name: "LV Monogram Cuff Bracelet",
    color: "Black",
    brand: "Louis Vuitton",
    category: "Accessories",
    tagline: {
      en: "Black Louis Vuitton monogram cuff bracelet. Includes box, dust bag and gift bag.",
      es: "Pulsera de brazalete Louis Vuitton con monograma negro. Incluye caja, bolsa de polvo y bolsa de regalo.",
    },
    image: "/products/lv-bracelet-black.jpeg",
    note: "Includes box, dust bag & gift bag",
    accent: "#B45309",
    accentSoft: "#FDF6E9",
    price: 80,
    initial: { "One Size": 5 },
  },
];

// Category pages use a simple slug, for example /category/long-sleeves.
// Category slugs are built from the live category names by categorySlugOf() in src/lib/catalog.ts.
export function categorySlug(category: string): string {
  return category
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const STORE_CONFIG = {
  brand: "fll.apparel",
  brandName: "FLL Apparel",
  location: "Fort Lauderdale, FL",
  phone: "+19547401017",
  phoneDisplay: "954-740-1017",
  instagram: "@fll.apparel",
  shippingFee: 10,
  deliveryFee: 5,
  policies: [
    "All sales final",
    "Exchanges within 24 hours",
    "$10 flat-rate shipping",
    "Same-day shipping & local meetup/delivery",
  ],
  policiesEs: [
    "Todas las ventas son finales",
    "Cambios dentro de 24 horas",
    "Envío fijo de $10",
    "Envío y entrega local el mismo día",
  ],
  footwearNote: "US equivalents are approx. US Men's sizing.",
  footwearNoteEs: "Los equivalentes en US son aprox. talla de hombre US.",
} as const;

export const PAYMENT = {
  cashApp: "$v6pe",
  cashAppName: "david",
  cashAppUrl: "https://cash.app/$v6pe",
  zelle: "954-740-1017",
  zelleUrl: "https://enroll.zellepay.com/qr-codes?data=eyJuYW1lIjoiREFWSUQiLCJ0b2tlbiI6Ijk1NDc0MDEwMTcifQ==",
  appleCash: "+1 (954) 408-5335",
  paypalEmail: "yessirnewonelol@gmail.com",
  paypalUrl: "https://www.paypal.com/qrcodes/p2pqrc/EWSBG8RJDE9T4",
} as const;

export const PHONE = STORE_CONFIG.phone;
export const PHONE_DISPLAY = STORE_CONFIG.phoneDisplay;
export const INSTAGRAM = STORE_CONFIG.instagram;

export type Stock = Record<string, Partial<Record<Size, number>>>;

export type BagLine = { productId: string; size: Size; qty: number };

export function sizesFor(product: Product): Size[] {
  // Keep the order in which the sizes were stored (S, M, L, XL / footwear).
  return Object.keys(product.initial) as Size[];
}

export function sizeShort(size: Size): string {
  const match = size.match(/^EU\s+(\d+)/);
  return match ? `EU ${match[1]}` : size;
}
