export type SeedCatalogVariant = {
  id: string;
  size: string;
  color: string;
  stock: number;
};

export type SeedCatalogProduct = {
  id: string;
  department: 'Women' | 'Men' | 'Kids';
  name: string;
  nameAm: string;
  price: number;
  status: 'published';
  variants: SeedCatalogVariant[];
};

const SEED_SPECS: Array<{
  id: string;
  department: 'Women' | 'Men' | 'Kids';
  name: string;
  nameAm: string;
  price: number;
  sizes: string[];
  colors: string[];
}> = [
  {
    id: 'kemis',
    department: 'Women',
    name: 'Handwoven Tibeb Kemis Dress',
    nameAm: 'ዘመናዊ ጥበብ ቀሚስ',
    price: 1800,
    sizes: ['Free size'],
    colors: ['Ivory Cream', 'Terracotta'],
  },
  {
    id: 'womens-linen-jumpsuit',
    department: 'Women',
    name: 'Belted Terracotta Linen Jumpsuit',
    nameAm: 'የተጠቀለለ ሊነን ጃምፕሱት',
    price: 4200,
    sizes: ['M', 'L', 'XL', 'XXL'],
    colors: ['Terracotta', 'Ivory Cream'],
  },
  {
    id: 'comfort-flats',
    department: 'Women',
    name: 'Buckle Leather Comfort Flats',
    nameAm: 'ምቹ የቆዳ ጫማ',
    price: 3200,
    sizes: ['36', '37', '38', '39', '40', '41'],
    colors: ['Tan', 'Black'],
  },
  {
    id: 'polo',
    department: 'Men',
    name: 'Boutique Knit Polo T-shirt',
    nameAm: 'ፖሎ ቲሸርት',
    price: 3200,
    sizes: ['M', 'L', 'XL', 'XXL'],
    colors: ['Tan', 'White', 'Pale grey'],
  },
  {
    id: 'mens-tailored-suit',
    department: 'Men',
    name: 'Modern Charcoal Two-Piece Suit',
    nameAm: 'ዘመናዊ ባለ ሁለት ክፍል ሱት',
    price: 11500,
    sizes: ['L', 'XL', 'XXL'],
    colors: ['Charcoal', 'Navy'],
  },
  {
    id: 'diplomat-jacket',
    department: 'Men',
    name: 'Structured Diplomat Jacket',
    nameAm: 'ዲፕሎማት ጃኬት',
    price: 7500,
    sizes: ['L', 'XL', 'XXL'],
    colors: ['Charcoal', 'Navy'],
  },
  {
    id: 'cotton-tee',
    department: 'Men',
    name: 'Heavyweight Combed Cotton Tee',
    nameAm: 'ወፍራም የጥጥ ቲሸርት',
    price: 2200,
    sizes: ['M', 'L', 'XL', 'XXL'],
    colors: ['Ivory', 'Black', 'Forest Green'],
  },
  {
    id: 'cargo',
    department: 'Men',
    name: 'Utility Ripstop Cargo Trousers',
    nameAm: 'ካርጎ ሱሪ',
    price: 4500,
    sizes: ['M', 'L', 'XL', 'XXL', '3XL'],
    colors: ['Olive Green', 'Sand Khaki', 'Black'],
  },
  {
    id: 'jeans-shirt',
    department: 'Men',
    name: 'Washed Denim Shirt Jacket',
    nameAm: 'የጂንስ ሸሚዝ ጃኬት',
    price: 4800,
    sizes: ['M', 'L', 'XL', 'XXL'],
    colors: ['Indigo Denim', 'Slate Grey'],
  },
  {
    id: 'kids-sneakers-sample',
    department: 'Kids',
    name: 'Kids Everyday Court Sneakers',
    nameAm: 'የልጆች ስኒከር ጫማ',
    price: 2800,
    sizes: ['28', '30', '32', '34', '35'],
    colors: ['White', 'Navy'],
  },
  {
    id: 'womens-ribbed-coord',
    department: 'Women',
    name: 'Ribbed Knit Crop & Wide-Leg Set',
    nameAm: 'ባለ ሁለት ክፍል ክሮፕ እና ሱሪ',
    price: 3900,
    sizes: ['M', 'L', 'XL', 'XXL'],
    colors: ['Cream', 'Terracotta'],
  },
  {
    id: 'womens-pleated-skirt',
    department: 'Women',
    name: 'Satin Knife-Pleat Midi Skirt',
    nameAm: 'ፕሊትድ ሳቲን ሚዲ ቀሚስ',
    price: 2650,
    sizes: ['M', 'L', 'XL', 'XXL'],
    colors: ['Olive Charcoal', 'Ivory Cream'],
  },
  {
    id: 'kids-tracksuit-set',
    department: 'Kids',
    name: 'Kids Colorblock Hoodie & Jogger Set',
    nameAm: 'የልጆች ባለ ሁለት ክፍል ሁዲ እና ሱሪ',
    price: 2950,
    sizes: ['M', 'L', 'XL', 'XXL'],
    colors: ['Sand & Forest', 'White'],
  },
];

export const DEFAULT_SERVER_CATALOG: SeedCatalogProduct[] = SEED_SPECS.map((spec) => ({
  id: spec.id,
  department: spec.department,
  name: spec.name,
  nameAm: spec.nameAm,
  price: spec.price,
  status: 'published',
  variants: spec.sizes.flatMap((size, sIdx) =>
    spec.colors.map((color, cIdx) => ({
      id: `${spec.id}-v${sIdx}-${cIdx}`,
      size,
      color,
      stock: 4,
    })),
  ),
}));
