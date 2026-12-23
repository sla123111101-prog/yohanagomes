export const STATIC_NICHES = [
  { id: "preset-technology", name: "Technology" },
  { id: "preset-health", name: "Health & Personal Care" },
  { id: "preset-beauty-aesthetics", name: "Beauty & Aesthetics" },
  { id: "preset-experiences", name: "Experiences & Gastronomy" },
  { id: "preset-fitness-wellness", name: "Fitness & Wellness" },
  { id: "preset-nutrition-supplements", name: "Nutrition & Supplements" },
  { id: "preset-fashion-accessories", name: "Fashion & Accessories" },
];

export const STATIC_VIDEOS = [
  { id: "static-beauty-0058", title: "Micropigmentation Removal | Paula Rodriguez", src: "/media/beauty/img-0058.mp4" },
  { id: "static-beauty-0152", title: "VITRA | Skincare & UGC Ad", src: "/media/beauty/img-0152.mp4" },
  { id: "static-beauty-0167", title: "VITRA | Skincare & UGC Ad", src: "/media/beauty/img-0167.mp4" },
  { id: "static-viva-beach-club", title: "VIVA BEACH CLUB| Beach & Gastronomic Experience", src: "/media/experiences/viva-beach-club.mp4", collectionId: "niche:preset-experiences" },
  { id: "static-ad3-pilates", title: "AD3 | Pilates & Wellness", src: "/media/fitness/ad3-pilates-wellness.mp4", collectionId: "niche:preset-fitness-wellness" },
  { id: "static-larissa-zampieri", title: "Nutrition & Healthy Lifestyle | Larissa Zampieri", src: "/media/nutrition/larissa-zampieri-lifestyle.mp4", collectionId: "niche:preset-nutrition-supplements" },
  { id: "static-pursuit-whey", title: "Pursuit | Sports Nutrition & UGC — whey protein", src: "/media/nutrition/pursuit-whey-protein.mp4", collectionId: "niche:preset-nutrition-supplements" },
  { id: "static-otica-regiane", title: "Ótica Regiane | Eyewear & Shopping Experience", src: "/media/fashion/otica-regiane.mp4", collectionId: "niche:preset-fashion-accessories" },
  { id: "static-thali-rio", title: "Thali Rio | Beachwear & Lifestyle", src: "/media/fashion/thali-rio.mp4", collectionId: "niche:preset-fashion-accessories" },
  { id: "static-damareh", title: "DAMAREH | Jewelry & Storytelling", src: "/media/fashion/damareh.mp4", collectionId: "niche:preset-fashion-accessories" },
  { id: "static-buy-imports", title: "Buy Imports | Tech & Customer Experience", src: "/media/technology/buy-imports.mp4", collectionId: "niche:preset-technology" },
  { id: "static-cioc-eye-care", title: "CIOC | Eye Care & Patient Experience", src: "/media/health/cioc-eye-care.mp4", collectionId: "niche:preset-health" },
].map(video => ({ collectionId: "niche:preset-beauty-aesthetics", ...video, static: true }));
