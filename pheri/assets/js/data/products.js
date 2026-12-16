/* Sample products for the marketplace preview (demo data only).
   Later this file is replaced by an API call; the shape matches a future
   listing record: id, category, price (NPR), condition, size, city, name, description. */
window.PHERI_CATEGORIES = [
  { id: "clothes",     img: "assets/img/products/denim-jacket.svg" },
  { id: "shoes",       img: "assets/img/products/white-sneakers.svg" },
  { id: "bags",        img: "assets/img/products/leather-bag.svg" },
  { id: "accessories", img: "assets/img/products/casual-watch.svg" },
  { id: "electronics", img: "assets/img/products/electronics.svg" }
];

window.PHERI_PRODUCTS = [
  { id: "p1", category: "clothes", img: "assets/img/products/denim-jacket.svg", price: 1800, condition: "likeNew", size: "M", city: "lalitpur", hero: true,
    name: { en: "Denim jacket", ne: "डेनिम ज्याकेट" },
    desc: { en: "Classic blue denim, worn a few times. No stains or tears.", ne: "क्लासिक निलो डेनिम, केही पटक मात्र लगाइएको। दाग वा च्यातिएको छैन।" } },
  { id: "p2", category: "shoes", img: "assets/img/products/white-sneakers.svg", price: 2500, condition: "good", size: "42", city: "kathmandu", hero: true,
    name: { en: "White sneakers", ne: "सेतो स्निकर्स" },
    desc: { en: "Comfortable everyday sneakers, cleaned and ready to wear.", ne: "दैनिक प्रयोगका लागि आरामदायी स्निकर्स, सफा गरेर तयार।" } },
  { id: "p3", category: "bags", img: "assets/img/products/leather-bag.svg", price: 3200, condition: "used", size: "—", city: "pokhara", hero: true,
    name: { en: "Leather handbag", ne: "छालाको ह्यान्डब्याग" },
    desc: { en: "Real leather with a gold clasp. Light marks on the corners.", ne: "सुनौलो क्ल्यास्पसहितको सक्कली छाला। कुनामा हल्का दाग।" } },
  { id: "p4", category: "accessories", img: "assets/img/products/casual-watch.svg", price: 1200, condition: "good", size: "—", city: "bhaktapur", hero: true,
    name: { en: "Casual watch", ne: "क्याजुअल घडी" },
    desc: { en: "Working analogue watch with a new battery.", ne: "नयाँ ब्याट्रीसहित चल्ने एनालग घडी।" } },
  { id: "p5", category: "clothes", img: "assets/img/products/wool-sweater.svg", price: 1100, condition: "likeNew", size: "L", city: "kathmandu",
    name: { en: "Woollen sweater", ne: "ऊनी स्वेटर" },
    desc: { en: "Warm hand-knit sweater for Kathmandu winters.", ne: "काठमाडौंको जाडोका लागि न्यानो हातले बुनेको स्वेटर।" } },
  { id: "p6", category: "shoes", img: "assets/img/products/hiking-boots.svg", price: 3800, condition: "good", size: "41", city: "pokhara",
    name: { en: "Hiking boots", ne: "हाइकिङ बुट" },
    desc: { en: "Sturdy boots used on one trek. Good grip left.", ne: "एउटा ट्रेकमा मात्र प्रयोग गरिएको बलियो बुट। राम्रो ग्रिप बाँकी।" } },
  { id: "p7", category: "bags", img: "assets/img/products/canvas-backpack.svg", price: 1500, condition: "good", size: "25 L", city: "chitwan",
    name: { en: "Canvas backpack", ne: "क्यानभास ब्याकप्याक" },
    desc: { en: "Roomy backpack for college or travel. All zips work.", ne: "कलेज वा यात्राका लागि ठूलो ब्याकप्याक। सबै चेन चल्छन्।" } },
  { id: "p8", category: "accessories", img: "assets/img/products/sunglasses.svg", price: 900, condition: "likeNew", size: "—", city: "lalitpur",
    name: { en: "Sunglasses", ne: "सनग्लास" },
    desc: { en: "UV-protected lenses, comes with a case.", ne: "UV सुरक्षित लेन्स, केससहित।" } }
];
