import type { LanguageCode } from '../utils/tryonLogic';

export interface TranslationCopy {
  navStudio: string;
  navWardrobe: string;
  navGuide: string;
  navLooks: string;
  navCta: string;
  heroTitle: string;
  heroSubtitle: string;
  step1Title: string;
  step1Hint: string;
  uploadPersonBtn: string;
  changePhotoBtn: string;
  removePhotoBtn: string;
  sampleModelsLabel: string;
  step2Title: string;
  tabWardrobe: string;
  tabCustomGarment: string;
  searchPlaceholder: string;
  catAll: string;
  catEthnic: string;
  catJackets: string;
  catShirts: string;
  catHoodies: string;
  catTops: string;
  catDresses: string;
  catBottoms: string;
  uploadGarmentLabel: string;
  uploadGarmentHint: string;
  garmentTypeLabel: string;
  typeUpper: string;
  typeLower: string;
  typeDress: string;
  garmentNoteLabel: string;
  garmentNotePlaceholder: string;
  fitOptionsToggle: string;
  qualityLabel: string;
  qualityBalanced: string;
  qualityHigh: string;
  autoCropLabel: string;
  tryOnBtn: string;
  generatingBtn: string;
  cancelBtn: string;
  mirrorTitle: string;
  viewSplit: string;
  viewSideBySide: string;
  viewResult: string;
  view3dBtn: string;
  view3dTab: string;
  downloadBtn: string;
  downloadGlbBtn: string;
  beforeLabel: string;
  afterLabel: string;
  emptyMirrorTitle: string;
  emptyMirrorBody: string;
  loadingStage1: string;
  loadingStage2: string;
  loadingStage3: string;
  loading3dTitle: string;
  loading3dHint: string;
  frontViewBtn: string;
  sideViewBtn: string;
  backViewBtn: string;
  autoRotateBtn: string;
  resetViewBtn: string;
  drag3dHint: string;
  retryBtn: string;
  looksTitle: string;
  looksEmpty: string;
  openLookBtn: string;
  deleteLookBtn: string;
  guideTitle: string;
  guide1Title: string;
  guide1Body: string;
  guide2Title: string;
  guide2Body: string;
  guide3Title: string;
  guide3Body: string;
  footerNote: string;
  fitAdvisorTitle: string;
  fitAnalyzeBtn: string;
  fitReanalyzeBtn: string;
  fitAnalyzingBtn: string;
  fitHeightLabel: string;
  fitWeightLabel: string;
  fitPreferenceLabel: string;
  fitPrefSlim: string;
  fitPrefRegular: string;
  fitPrefRelaxed: string;
  fitLoadingTitle: string;
  fitLoadingSubtitle: string;
  fitRecommendedLabel: string;
  fitAlternativePrefix: string;
  fitProportionsHeading: string;
  fitBuildLabel: string;
  fitShoulderHipLabel: string;
  fitTorsoLegLabel: string;
  fitZonesHeading: string;
  fitMeasurementsHeading: string;
  fitMeasShoulder: string;
  fitMeasChest: string;
  fitMeasWaist: string;
  fitMeasLength: string;
  fitTipsHeading: string;
  fitEmptyHint: string;
  takePhotoBtn: string;
  captureGarmentBtn: string;
  cameraModalPersonTitle: string;
  cameraModalGarmentTitle: string;
  cameraFlipBtn: string;
  cameraCaptureBtn: string;
  cameraUsePhotoBtn: string;
  cameraRetakeBtn: string;
  cameraPermissionHint: string;
  exportCropBtn: string;
  exportModalTitle: string;
  exportCropPresetLabel: string;
  exportZoomLabel: string;
  exportUpscaleLabel: string;
  exportUpscaleHint: string;
  exportFormatLabel: string;
  exportOutputSizeLabel: string;
  exportDownloadBtn: string;
  exportResetBtn: string;
}

export const TRANSLATIONS: Record<LanguageCode, TranslationCopy> = {
  en: {
    navStudio: 'Studio',
    navWardrobe: 'Wardrobe',
    navGuide: 'How It Works',
    navLooks: 'My Looks',
    navCta: 'Try Outfit',
    heroTitle: 'Try on any outfit before you wear it.',
    heroSubtitle:
      'Upload your photo, choose from our studio wardrobe or upload your own garment, compare before and after, and download completely free.',
    step1Title: '01. Your Photo',
    step1Hint: 'Front-facing portrait · Even lighting · JPG, PNG or WebP',
    uploadPersonBtn: 'Upload Your Photo',
    changePhotoBtn: 'Change Photo',
    removePhotoBtn: 'Clear',
    sampleModelsLabel: 'Or test instantly with a studio portrait',
    step2Title: '02. Select or Upload Clothing',
    tabWardrobe: 'Studio Wardrobe',
    tabCustomGarment: 'Upload Your Garment',
    searchPlaceholder: 'Search kurtas, jackets, dresses...',
    catAll: 'All',
    catEthnic: 'Ethnic',
    catJackets: 'Jackets',
    catShirts: 'Shirts',
    catHoodies: 'Hoodies',
    catTops: 'Tops',
    catDresses: 'Dresses',
    catBottoms: 'Bottoms',
    uploadGarmentLabel: 'Upload Any Garment Photo',
    uploadGarmentHint: 'Flat-lay or clean front product photo works best',
    garmentTypeLabel: 'Garment Fit Area',
    typeUpper: 'Upper Body',
    typeLower: 'Lower Body',
    typeDress: 'Full Dress',
    garmentNoteLabel: 'Optional Outfit Note',
    garmentNotePlaceholder: 'e.g. Navy linen blazer or floral summer kurta',
    fitOptionsToggle: 'Fit & Detail Settings',
    qualityLabel: 'Render Detail',
    qualityBalanced: 'Balanced (25 steps)',
    qualityHigh: 'High Detail (35 steps)',
    autoCropLabel: 'Auto-crop portrait framing',
    tryOnBtn: 'Try On Outfit Free',
    generatingBtn: 'Fitting Outfit...',
    cancelBtn: 'Cancel',
    mirrorTitle: 'Fitting Mirror',
    viewSplit: 'Split Slider',
    viewSideBySide: 'Side by Side',
    viewResult: 'Result Only',
    view3dBtn: 'View in 3D (360°)',
    view3dTab: '3D (360°)',
    downloadBtn: 'Download Image',
    downloadGlbBtn: 'Download .GLB',
    beforeLabel: 'Original',
    afterLabel: 'Try-On',
    emptyMirrorTitle: 'Ready for your virtual fitting',
    emptyMirrorBody:
      'Select your photo and an outfit on the left, then click Try On Outfit Free to preview the new look here.',
    loadingStage1: 'Uploading images to virtual tailor',
    loadingStage2: 'Aligning pose and draping garment',
    loadingStage3: 'Refining fabric folds and lighting',
    loading3dTitle: 'Building interactive 3D model',
    loading3dHint: 'Reconstructing 360° mesh and fabric texture (30–60s)',
    frontViewBtn: 'Front',
    sideViewBtn: 'Side',
    backViewBtn: 'Back',
    autoRotateBtn: 'Auto-Rotate',
    resetViewBtn: 'Reset',
    drag3dHint: 'Drag to orbit 360° · Scroll to zoom',
    retryBtn: 'Try Again',
    looksTitle: 'My Saved Looks',
    looksEmpty: 'Your generated try-on outfits will appear here so you can compare and download them anytime.',
    openLookBtn: 'Open',
    deleteLookBtn: 'Remove',
    guideTitle: 'How to Get the Cleanest Try-On',
    guide1Title: '01. Clear Front Portrait',
    guide1Body:
      'Use a well-lit front-facing photo with arms relaxed so the outfit drapes naturally over your shoulders and waist.',
    guide2Title: '02. Wardrobe or Custom Garment',
    guide2Body:
      'Pick any piece from our studio collection or upload a photo of a shirt, jacket, hoodie, or dress you want to test.',
    guide3Title: '03. Compare & Download Free',
    guide3Body:
      'Drag the before-and-after mirror slider to check the fit and download your new look in PNG or JPG for free.',
    footerNote: '100% Free Virtual Try-On · Photos are processed transiently and saved only in your browser.',
    fitAdvisorTitle: 'AI Size & Fit Advisor',
    fitAnalyzeBtn: 'Analyze Proportions & Size',
    fitReanalyzeBtn: 'Re-analyze Fit',
    fitAnalyzingBtn: 'Analyzing Fit...',
    fitHeightLabel: 'Height (cm, optional)',
    fitWeightLabel: 'Weight (kg, optional)',
    fitPreferenceLabel: 'Fit Preference',
    fitPrefSlim: 'Slim',
    fitPrefRegular: 'Regular',
    fitPrefRelaxed: 'Relaxed',
    fitLoadingTitle: 'Evaluating body proportions and garment cut',
    fitLoadingSubtitle: 'Checking shoulder line, torso balance, and fabric drape',
    fitRecommendedLabel: 'Recommended Size',
    fitAlternativePrefix: 'Alternative',
    fitProportionsHeading: 'Body Proportions',
    fitBuildLabel: 'Frame & Build',
    fitShoulderHipLabel: 'Shoulder-Hip Line',
    fitTorsoLegLabel: 'Torso / Leg Ratio',
    fitZonesHeading: 'Zone-by-Zone Garment Fit',
    fitMeasurementsHeading: 'Estimated Fit Measurements',
    fitMeasShoulder: 'Shoulders',
    fitMeasChest: 'Chest / Bust',
    fitMeasWaist: 'Waist',
    fitMeasLength: 'Length',
    fitTipsHeading: 'Tailoring & Styling Notes',
    fitEmptyHint:
      'Add optional height/weight or run directly from your photo to analyze shoulder alignment, torso proportions, and get an exact size recommendation.',
    takePhotoBtn: 'Use Camera',
    captureGarmentBtn: 'Scan with Camera',
    cameraModalPersonTitle: 'Capture Your Portrait',
    cameraModalGarmentTitle: 'Capture Garment Photo',
    cameraFlipBtn: 'Flip Camera',
    cameraCaptureBtn: 'Capture',
    cameraUsePhotoBtn: 'Use This Photo',
    cameraRetakeBtn: 'Retake',
    cameraPermissionHint: 'Allow camera access in your browser, or upload a photo file instead.',
    exportCropBtn: 'HD & Crop',
    exportModalTitle: 'HD Upscale & Quick Crop',
    exportCropPresetLabel: 'Aspect Ratio',
    exportZoomLabel: 'Zoom',
    exportUpscaleLabel: 'HD 2× Upscale & Sharpen',
    exportUpscaleHint: 'Enhances crispness and doubles resolution right in your browser',
    exportFormatLabel: 'Format',
    exportOutputSizeLabel: 'Output Resolution',
    exportDownloadBtn: 'Download Final Image',
    exportResetBtn: 'Reset Crop',
  },
  hi: {
    navStudio: 'स्टूडियो',
    navWardrobe: 'कपड़े',
    navGuide: 'कैसे काम करता है',
    navLooks: 'मेरी फ़ोटो',
    navCta: 'कपड़े ट्राई करें',
    heroTitle: 'पहनने से पहले हर आउटफिट खुद पर ट्राई करें।',
    heroSubtitle:
      'अपनी फ़ोटो अपलोड करें, हमारे कलेक्शन से या अपनी पसंद का कोई भी कपड़ा चुनें, बदलाव देखें और बिल्कुल फ्री डाउनलोड करें।',
    step1Title: '01. आपकी फ़ोटो',
    step1Hint: 'साफ़ रोशनी वाली सीधी फ़ोटो · JPG, PNG या WebP',
    uploadPersonBtn: 'अपनी फ़ोटो अपलोड करें',
    changePhotoBtn: 'फ़ोटो बदलें',
    removePhotoBtn: 'हटाएँ',
    sampleModelsLabel: 'या तुरंत टेस्ट करने के लिए सैंपल मॉडल चुनें',
    step2Title: '02. कपड़ा चुनें या अपलोड करें',
    tabWardrobe: 'स्टूडियो वॉर्डरोब',
    tabCustomGarment: 'अपना कपड़ा अपलोड करें',
    searchPlaceholder: 'कुर्ता, जैकेट, ड्रेस खोजें...',
    catAll: 'सभी',
    catEthnic: 'एथनिक',
    catJackets: 'जैकेट',
    catShirts: 'शर्ट',
    catHoodies: 'हुडी',
    catTops: 'टॉप्स',
    catDresses: 'ड्रेस',
    catBottoms: 'पैंट',
    uploadGarmentLabel: 'अपने कपड़े की फ़ोटो अपलोड करें',
    uploadGarmentHint: 'सीधी और साफ़ बैकग्राउंड वाली कपड़े की फ़ोटो सबसे अच्छा रिज़ल्ट देती है',
    garmentTypeLabel: 'कपड़े का प्रकार',
    typeUpper: 'ऊपरी कपड़ा (शर्ट/जैकेट)',
    typeLower: 'निचला कपड़ा (पैंट/स्कर्ट)',
    typeDress: 'फुल ड्रेस',
    garmentNoteLabel: 'कपड़े का विवरण (वैकल्पिक)',
    garmentNotePlaceholder: 'जैसे: नीला लिनन कुर्ता या ब्लैक लेदर जैकेट',
    fitOptionsToggle: 'फ़िट और क्वालिटी सेटिंग्स',
    qualityLabel: 'रेंडर क्वालिटी',
    qualityBalanced: 'संतुलित (25 स्टेप्स)',
    qualityHigh: 'हाई डिटेल (35 स्टेप्स)',
    autoCropLabel: 'ऑटो-क्रॉप पोर्ट्रेट फ्रेमिंग',
    tryOnBtn: 'फ्री में ट्राई करें',
    generatingBtn: 'कपड़े बदल रहे हैं...',
    cancelBtn: 'रोकें',
    mirrorTitle: 'फ़िटिंग मिरर',
    viewSplit: 'स्प्लिट स्लाइडर',
    viewSideBySide: 'साथ-साथ देखें',
    viewResult: 'सिर्फ़ नया लुक',
    view3dBtn: 'View in 3D (360°)',
    view3dTab: '3D (360°)',
    downloadBtn: 'फ़ोटो डाउनलोड करें',
    downloadGlbBtn: '.GLB डाउनलोड करें',
    beforeLabel: 'पहले',
    afterLabel: 'नया लुक',
    emptyMirrorTitle: 'वर्चुअल फ़िटिंग के लिए तैयार',
    emptyMirrorBody:
      'बाईं तरफ़ अपनी फ़ोटो और कपड़ा चुनें, फिर नया लुक देखने के लिए "फ्री में ट्राई करें" दबाएँ।',
    loadingStage1: 'आपकी फ़ोटो तैयार हो रही है',
    loadingStage2: 'पोज़ और कपड़े की फ़िटिंग हो रही है',
    loadingStage3: 'रंग और फ़ाइनल टच दिया जा रहा है',
    loading3dTitle: 'इंटरैक्टिव 3D मॉडल बन रहा है',
    loading3dHint: '360° मेश और टेक्सचर तैयार हो रहा है (30–60 सेकंड)',
    frontViewBtn: 'सामने',
    sideViewBtn: 'साइड',
    backViewBtn: 'पीछे',
    autoRotateBtn: 'ऑटो-घुमाएँ',
    resetViewBtn: 'रीसेट',
    drag3dHint: '360° घुमाने के लिए ड्रैग करें · ज़ूम के लिए स्क्रॉल करें',
    retryBtn: 'फिर से कोशिश करें',
    looksTitle: 'मेरे सेव किए गए लुक्स',
    looksEmpty: 'ट्राई किए गए सभी कपड़े यहाँ सेव होंगे ताकि आप उन्हें कभी भी देख और डाउनलोड कर सकें।',
    openLookBtn: 'खोलें',
    deleteLookBtn: 'हटाएँ',
    guideTitle: 'बेहतरीन रिज़ल्ट के लिए टिप्स',
    guide1Title: '01. साफ़ और सीधी फ़ोटो',
    guide1Body: 'ऐसी फ़ोटो चुनें जिसमें चेहरा और कंधे साफ़ दिखें और रोशनी अच्छी हो।',
    guide2Title: '02. वॉर्डरोब या खुद का कपड़ा',
    guide2Body: 'दिए गए कपड़ों में से चुनें या अपनी पसंद की शर्ट, जैकेट, कुर्ता या ड्रेस अपलोड करें।',
    guide3Title: '03. तुलना करें और डाउनलोड करें',
    guide3Body:
      'स्लाइडर से पहले और बाद का फ़र्क देखें और अपनी फ़ोटो PNG या JPG में मुफ्त डाउनलोड कर सकते हैं।',
    footerNote: '100% फ्री वर्चुअल ट्राई-ऑन · आपकी फ़ोटो हमारे सर्वर पर सेव नहीं होती है।',
    fitAdvisorTitle: 'AI साइज़ और फ़िट सलाहकार',
    fitAnalyzeBtn: 'फ़िट और साइज़ जांचें',
    fitReanalyzeBtn: 'फिर से जांचें',
    fitAnalyzingBtn: 'जांच हो रही है...',
    fitHeightLabel: 'ऊँचाई (cm, वैकल्पिक)',
    fitWeightLabel: 'वज़न (kg, वैकल्पिक)',
    fitPreferenceLabel: 'पसंदीदा फ़िटिंग',
    fitPrefSlim: 'स्लिम',
    fitPrefRegular: 'रेगुलर',
    fitPrefRelaxed: 'लूज़ / आरामदायक',
    fitLoadingTitle: 'शरीर के अनुपात और कपड़े के कट की जांच हो रही है',
    fitLoadingSubtitle: 'कंधे की चौड़ाई, कमर और लंबाई का विश्लेषण',
    fitRecommendedLabel: 'सुझाया गया साइज़',
    fitAlternativePrefix: 'विकल्प',
    fitProportionsHeading: 'शरीर के अनुपात का विश्लेषण',
    fitBuildLabel: 'फ़्रेम और बनावट',
    fitShoulderHipLabel: 'कंधे व कमर संतुलन',
    fitTorsoLegLabel: 'धड़ और लंबाई अनुपात',
    fitZonesHeading: 'हर हिस्से की फ़िटिंग',
    fitMeasurementsHeading: 'अनुमानित माप (cm)',
    fitMeasShoulder: 'कंधे',
    fitMeasChest: 'चेस्ट / बस्ट',
    fitMeasWaist: 'कमर',
    fitMeasLength: 'लंबाई',
    fitTipsHeading: 'टेलरिंग और स्टाइलिंग सुझाव',
    fitEmptyHint:
      'चाहें तो ऊँचाई और वज़न डालें या सीधे फ़ोटो से कंधे, कमर और कपड़े के कट के हिसाब से सही साइज़ जानें।',
    takePhotoBtn: 'कैमरा से लें',
    captureGarmentBtn: 'कैमरा से कपड़ा लें',
    cameraModalPersonTitle: 'कैमरे से अपनी फ़ोटो लें',
    cameraModalGarmentTitle: 'कपड़े की फ़ोटो लें',
    cameraFlipBtn: 'कैमरा बदलें',
    cameraCaptureBtn: 'फ़ोटो खींचें',
    cameraUsePhotoBtn: 'यह फ़ोटो चुनें',
    cameraRetakeBtn: 'दोबारा लें',
    cameraPermissionHint: 'कृपया ब्राउज़र में कैमरा अनुमति दें, या फ़ाइल अपलोड का उपयोग करें।',
    exportCropBtn: 'HD और क्रॉप',
    exportModalTitle: 'HD अपस्केल और क्रॉप',
    exportCropPresetLabel: 'आकार (Aspect Ratio)',
    exportZoomLabel: 'ज़ूम',
    exportUpscaleLabel: 'HD 2× अपस्केल और शार्पन',
    exportUpscaleHint: 'आपके ब्राउज़र में ही इमेज की क्वालिटी दोगुनी और साफ़ करता है',
    exportFormatLabel: 'फ़ॉर्मेट',
    exportOutputSizeLabel: 'फ़ाइनल रिज़ॉल्यूशन',
    exportDownloadBtn: 'HD फ़ोटो डाउनलोड करें',
    exportResetBtn: 'क्रॉप रीसेट',
  },
};
