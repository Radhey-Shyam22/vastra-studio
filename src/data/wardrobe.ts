import type { GarmentItem, SampleModel } from '../utils/tryonLogic';

export const SAMPLE_MODELS: SampleModel[] = [
  {
    id: 'model-ananya',
    label: 'Ananya',
    labelHi: 'अनन्या',
    subtitle: 'Studio Portrait · White Tee',
    imageUrl: '/src/assets/images/model_portrait_woman_1796046540674.jpg',
  },
  {
    id: 'model-rohan',
    label: 'Rohan',
    labelHi: 'रोहन',
    subtitle: 'Studio Portrait · White Tee',
    imageUrl: '/src/assets/images/model_portrait_man_1796046539884.jpg',
  },
];

export const CURATED_WARDROBE: GarmentItem[] = [
  {
    id: 'denim-trucker',
    name: 'Denim Jacket',
    nameHi: 'डेनिम जैकेट',
    category: 'jackets',
    garmentType: 'upper_body',
    fabric: 'Cotton',
    color: 'Indigo',
    imageUrl: '/src/assets/images/garment_denim_jacket_1796046540469.jpg',
    description: 'Classic indigo selvedge denim trucker jacket with brass buttons',
  },
  {
    id: 'slate-hoodie',
    name: 'Fleece Hoodie',
    nameHi: 'चारकोल हुडी',
    category: 'hoodies',
    garmentType: 'upper_body',
    fabric: 'Fleece',
    color: 'Charcoal',
    imageUrl: '/src/assets/images/garment_oversized_hoodie_1796046540904.jpg',
    description: 'Relaxed heavyweight charcoal cotton pullover hoodie sweatshirt',
  },
  {
    id: 'mandarin-linen',
    name: 'Linen Shirt',
    nameHi: 'लिनन शर्ट',
    category: 'shirts',
    garmentType: 'upper_body',
    fabric: 'Linen',
    color: 'Sand',
    imageUrl: '/src/assets/images/garment_linen_shirt_1796046541951.jpg',
    description: 'Tailored sand-beige mandarin collar long-sleeve linen shirt',
  },
  {
    id: 'burgundy-wrap',
    name: 'Satin Wrap Top',
    nameHi: 'सैटिन रैप टॉप',
    category: 'tops',
    garmentType: 'upper_body',
    fabric: 'Silk',
    color: 'Burgundy',
    imageUrl: '/src/assets/images/garment_silk_blouse_1796046542022.jpg',
    description: 'Tailored deep burgundy satin wrap blouse with waist tie and long sleeves',
  },
];
