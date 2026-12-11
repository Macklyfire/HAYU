/**
 * Nepal Government Technical Specifications — DUDBC Building Norms &
 * DOR Road/Bridge Norms 2075, with Official Measurement Rules (नापी नियम)
 * and Quality Control / Material Standards.
 *
 * Used by the "Spec / नापी नियम" drawer in Quantity Estimate, Rate
 * Analysis and Contract BoQ. Each work category carries:
 *   - refCode   : DUDBC / DOR section reference (e.g. "DUDBC Sec 11.C / DOR Sec 2500–2600")
 *   - measureEn / measureNe : official measurement rule
 *   - qcEn / qcNe           : key NS/IS material & quality standards
 *
 * `specForNorm(desc, sheet)` classifies a norm description into a category
 * by keyword (specific categories first, mirroring classifyAocHead).
 */

export type SpecCategoryId =
  | "bio-engineering"
  | "maintenance"
  | "gabion-drainage"
  | "road-base"
  | "earthwork"
  | "rebar"
  | "formwork"
  | "concrete"
  | "masonry"
  | "flooring"
  | "plaster-paint"
  | "electrical"
  | "sanitary"
  | "general";

export type WorkSpec = {
  id: SpecCategoryId;
  /** Short category title (English / Nepali). */
  titleEn: string;
  titleNe: string;
  /** DUDBC / DOR reference code & section. */
  refCode: string;
  /** Official measurement rule (नापी नियम). */
  measureEn: string;
  measureNe: string;
  /** Quality control & material standards (NS/IS). */
  qcEn: string[];
  qcNe: string[];
};

export const WORK_SPECS: Record<SpecCategoryId, WorkSpec> = {
  "bio-engineering": {
    id: "bio-engineering",
    titleEn: "Bio-Engineering — Slope Protection & Vegetation",
    titleNe: "जैविक इन्जिनियरिङ — ढलान संरक्षण र वनस्पति",
    refCode: "DOR Sec 2800 (Bio-Engineering)",
    measureEn:
      "Measured in the specified unit (Sqm / Rm) over the net area actually covered and planted. Grass slips, fascines and sods are measured net in place; no extra payment for watering during the establishment period unless specified.",
    measureNe:
      "निर्दिष्ट एकाइ (Sqm / Rm) मा वास्तवमा ढाकिएको र रोपिएको खुद क्षेत्रफलमा नापिन्छ। घाँसका बिरुवा, फासिन र सोड खुद ठाउँमा नापिन्छ; स्थापना अवधिमा पानी हाल्ने कामको लागि निर्दिष्ट नभएसम्म अतिरिक्त भुक्तानी हुँदैन।",
    qcEn: [
      "Grass seed germination ≥ 80% (tested lot); seed rate as per DOR 28.7C with mulch & jute netting",
      "Rooted grass slips ≥ 15 cm long, planted on slopes < 45° at specified spacing (DOR 28.8E)",
      "Live fascines from fresh hardwood cuttings, laid in contour trenches (DOR 28.10E)",
      "Turfing sods live, ≥ 25 mm thick, pegged and watered (DOR 28.14C)",
      "Planting executed in the monsoon season for establishment",
    ],
    qcNe: [
      "घाँसको बीउको अङ्कुरण ≥ ८०% (परीक्षण गरिएको लट); DOR 28.7C अनुसार मल्च र जुट जालीसहित बीउ दर",
      "जरा लागेका घाँसका बिरुवा ≥ १५ सेमी लामा, ४५° भन्दा कम ढलानमा निर्दिष्ट दूरीमा रोपिने (DOR 28.8E)",
      "ताजा कडा काठका कटिङबाट बनेका जीवित फासिन, कन्टुर खाडलमा राखिने (DOR 28.10E)",
      "जीवित घाँस सोड ≥ २५ मिमी बाक्लो, किला ठोकेर पानी हालिने (DOR 28.14C)",
      "स्थापनाको लागि रोपण मनसुन मौसममा गरिन्छ",
    ],
  },
  maintenance: {
    id: "maintenance",
    titleEn: "Road Maintenance & Periodic Repair",
    titleNe: "सडक मर्मत र आवधिक मर्मत",
    refCode: "DOR Sec 2900 (Maintenance)",
    measureEn:
      "Measured in the specified unit (Sqm / Rm / Cum). Pot-hole patching is measured by the net patched area; hill-side drain clearance is measured by running metre of drain cleared to the design section.",
    measureNe:
      "निर्दिष्ट एकाइ (Sqm / Rm / Cum) मा नापिन्छ। खाल्डाखुल्डी प्याचिङ खुद प्याच गरिएको क्षेत्रफलमा नापिन्छ; पहाडी नाली सफाइ डिजाइन सेक्सनसम्म सफा गरिएको रनिङ मिटरमा नापिन्छ।",
    qcEn: [
      "20 mm open-graded premix: bitumen content 4.5–5.5% by weight (DOR 29.11A)",
      "Patch surface compacted flush with surrounding pavement, no loose aggregate",
      "Hill-side drain cleared to full design section, silt & debris removed (DOR 29.18)",
      "Work executed under traffic with proper diversion & safety signs",
    ],
    qcNe: [
      "२० मिमी ओपन-ग्रेडेड प्रिमिक्स: बिटुमेन मात्रा तौलको ४.५–५.५% (DOR 29.11A)",
      "प्याच सतह वरपरको पेभमेन्टसँग मिल्ने गरी कम्प्याक्ट, खुकुलो गिट्टी नहुने",
      "पहाडी नाली पूर्ण डिजाइन सेक्सनसम्म सफा, सिल्ट र फोहोर हटाइने (DOR 29.18)",
      "ट्राफिक डाइभर्सन र सुरक्षा चिन्हसहित काम गरिन्छ",
    ],
  },
  "gabion-drainage": {
    id: "gabion-drainage",
    titleEn: "Gabion, Drainage & Protection Works",
    titleNe: "ग्याबियन, नाली र संरक्षण कार्य",
    refCode: "DOR Sec 2400 (Gabion & Protection)",
    measureEn:
      "Gabion wall measured in Cum including stone filling and lacing; sub-surface drains measured in Rm; geotextile filter measured in Sqm of surface covered including overlaps.",
    measureNe:
      "ग्याबियन पर्खाल ढुङ्गा भर्ने र बाँध्ने कामसहित Cum मा नापिन्छ; सब-सर्फेस नाली Rm मा; जियोटेक्सटाइल फिल्टर ओभरल्यापसहित ढाकिएको सतहको Sqm मा नापिन्छ।",
    qcEn: [
      "Gabion wire galvanized ≥ 245 g/m² zinc coating (IS 16014); mesh opening ≤ 80×100 mm",
      "Stone filling: sound, durable, specific gravity ≥ 2.50, water absorption ≤ 5%",
      "Geotextile: non-woven, mass ≥ 200 g/m², overlap ≥ 300 mm",
      "Gabion boxes laced on all edges, filled & compacted in layers",
    ],
    qcNe: [
      "ग्याबियन तारमा जस्ता लेप ≥ २४५ ग्राम/वर्ग मिटर (IS 16014); जालीको खुला भाग ≤ ८०×१०० मिमी",
      "ढुङ्गा भर्ने: स्वस्थ, टिकाउ, विशिष्ट गुरुत्व ≥ २.५०, पानी सोस्ने क्षमता ≤ ५%",
      "जियोटेक्सटाइल: नन-वोभेन, तौल ≥ २०० ग्राम/वर्ग मिटर, ओभरल्याप ≥ ३०० मिमी",
      "ग्याबियन बक्स सबै किनारमा बाँधिएको, तह-तहमा भरेर कम्प्याक्ट गरिएको",
    ],
  },
  "road-base": {
    id: "road-base",
    titleEn: "Road Base, Sub-Base & Pavement Layers",
    titleNe: "सडक बेस, सब-बेस र पेभमेन्ट तहहरू",
    refCode: "DOR Sec 1200 (GSB / WBM / CRM)",
    measureEn:
      "Measured in Cum compacted in place, computed from the average cross-section area × length. No separate measurement for water sprinkling or rolling.",
    measureNe:
      "कम्प्याक्ट गरिएको अवस्थामा Cum मा नापिन्छ; औसत क्रस-सेक्सन क्षेत्रफल × लम्बाइबाट गणना गरिन्छ। पानी छर्कने वा रोलिङको लागि छुट्टै नापिँदैन।",
    qcEn: [
      "GSB grading & plasticity per IS 1498; CBR ≥ 30% for sub-base",
      "Field compaction ≥ 98% of Standard Proctor density (IS 2720)",
      "WBM/CRM aggregate: Los Angeles abrasion ≤ 40%, flakiness ≤ 30%",
      "Layer thickness tolerance ± 10 mm; finished surface within ± 15 mm of design level",
    ],
    qcNe: [
      "GSB ग्रेडिङ र प्लास्टिसिटी IS 1498 अनुसार; सब-बेसको लागि CBR ≥ ३०%",
      "क्षेत्र कम्प्याक्सन मानक प्रोक्टर घनत्वको ≥ ९८% (IS 2720)",
      "WBM/CRM गिट्टी: लस एन्जलस घर्षण ≤ ४०%, फ्लेकिनेस ≤ ३०%",
      "तहको बाक्लोपन सहनशीलता ± १० मिमी; तयार सतह डिजाइन तहबाट ± १५ मिमी भित्र",
    ],
  },
  earthwork: {
    id: "earthwork",
    titleEn: "Earthwork — Excavation & Embankment",
    titleNe: "माटोको काम — खन्ने र भर्ने",
    refCode: "DUDBC Sec B1 / DOR Sec 900 (9.1–9.4)",
    measureEn:
      "Measured in Cum by the average cross-section or volumetric method; no extra for working space unless specified. Excavation is measured net in place; embankment filling is measured compacted in place.",
    measureNe:
      "Cum मा औसत क्रस-सेक्सन वा आयतन विधिबाट नापिन्छ; निर्दिष्ट नभएसम्म कार्यस्थानको लागि अतिरिक्त नापिँदैन। खन्ने काम खुद ठाउँमा नापिन्छ; बाँध भर्ने काम कम्प्याक्ट गरिएको अवस्थामा नापिन्छ।",
    qcEn: [
      "Embankment compaction ≥ 95% of Standard Proctor density (IS 2720); moisture within ± 2% of OMC",
      "Borrow soil free from organic matter > 5% and stones > 75 mm",
      "Foundation excavation to design level ± 25 mm; sides trimmed vertical",
      "Spoil disposed ≥ 1.5 m from trench edge or as directed",
    ],
    qcNe: [
      "बाँध कम्प्याक्सन मानक प्रोक्टर घनत्वको ≥ ९५% (IS 2720); चिस्यान OMC को ± २% भित्र",
      "उधारो माटोमा जैविक पदार्थ > ५% र ७५ मिमी भन्दा ठूला ढुङ्गा नहुने",
      "जग खन्ने काम डिजाइन तह ± २५ मिमी सम्म; छेउ ठाडो मिलाइएको",
      "माटो खाडलको किनारबाट ≥ १.५ मिटर टाढा वा निर्देशन अनुसार फालिने",
    ],
  },
  rebar: {
    id: "rebar",
    titleEn: "Reinforcement Steel (HYSD Rebar)",
    titleNe: "रिबार स्टील (HYSD रिबार)",
    refCode: "DUDBC Sec D / DOR Sec 2000 (20.9)",
    measureEn:
      "Measured in Tonne by theoretical weight from the bar bending schedule, including laps, hooks and bends. No deduction for binding wire; chairs/spacers are included in the rate.",
    measureNe:
      "बार बेन्डिङ तालिकाबाट सैद्धान्तिक तौल (Tonne) मा नापिन्छ; ल्याप, हुक र बेन्डिङ सहित। बाइन्डिङ तारमा कटौती हुँदैन; चेयर/स्पेसर दरमा समावेश छन्।",
    qcEn: [
      "HYSD bars Fe-500 conforming to IS 1786; yield strength ≥ 500 MPa",
      "Bend & re-bend test satisfactory; mass tolerance ± 3% for bars ≥ 10 mm",
      "Bars free from loose rust, oil and mud; cover blocks as specified",
      "Binding wire 18 SWG annealed; laps staggered as per drawing",
    ],
    qcNe: [
      "HYSD डण्डी Fe-500, IS 1786 अनुसार; उपज शक्ति ≥ ५०० MPa",
      "बेन्ड र रि-बेन्ड परीक्षण सन्तोषजनक; ≥ १० मिमी डण्डीको तौल सहनशीलता ± ३%",
      "डण्डीमा खुकुलो खिया, तेल र माटो नहुने; निर्दिष्ट कभर ब्लक प्रयोग",
      "१८ SWG एनिल्ड बाइन्डिङ तार; ल्याप ड्रइङ अनुसार स्ट्यागर्ड",
    ],
  },
  formwork: {
    id: "formwork",
    titleEn: "Formwork & Shuttering",
    titleNe: "फर्मवर्क र शटरिङ",
    refCode: "DUDBC Sec E1–E13 / DOR Sec 1800",
    measureEn:
      "Measured in Sqm of contact surface with concrete; no deduction for openings < 0.50 sqm. Formwork for curved or inclined surfaces is measured net on the contact face.",
    measureNe:
      "कंक्रिटसँग सम्पर्कमा आउने सतहको Sqm मा नापिन्छ; ०.५० वर्ग मिटरभन्दा साना खुला भागमा कटौती हुँदैन। बाङ्गो वा ढल्केको सतहको फर्मवर्क सम्पर्क सतहमा खुद नापिन्छ।",
    qcEn: [
      "Shuttering ply conforming to IS 4990; timber battens seasoned & straight",
      "Props spaced ≤ 1.2 m c/c with adequate bracing; camber 1/300 of span for slabs/beams",
      "Formwork tight, leak-proof and oiled before concreting; struck only after specified strength",
      "Surface finish tolerance ± 5 mm over 3 m straight edge",
    ],
    qcNe: [
      "शटरिङ प्लाई IS 4990 अनुसार; काठको ब्याटन सुकाइएको र सोझो",
      "प्रप ≤ १.२ मिटर केन्द्र-देखि-केन्द्र दूरीमा पर्याप्त ब्रेसिङसहित; स्ल्याब/बिमको लागि स्प्यानको १/३०० क्याम्बर",
      "फर्मवर्क टाइट, चुहावट नहुने र कंक्रिट गर्नुअघि तेल लगाइएको; निर्दिष्ट शक्ति पछि मात्र खोलिने",
      "सतह फिनिस सहनशीलता ३ मिटर सोझो किनारमा ± ५ मिमी",
    ],
  },
  concrete: {
    id: "concrete",
    titleEn: "Cement Concrete (PCC / RCC / Plum)",
    titleNe: "सिमेन्ट कंक्रिट (PCC / RCC / प्लम)",
    refCode: "DUDBC Sec D1–D8 / DOR Sec 2000",
    measureEn:
      "Measured in Cum; no deduction for bolt holes/pockets < 0.15 cum or for the volume of reinforcement. Plum concrete is measured gross including the plum stones.",
    measureNe:
      "Cum मा नापिन्छ; ०.१५ घन मिटरभन्दा साना बोल्ट प्वाल/खल्ती र रिबारको आयतनमा कटौती हुँदैन। प्लम कंक्रिट प्लम ढुङ्गासहित कुल नापिन्छ।",
    qcEn: [
      "OPC cement IS 269 / NS 49 (PPC IS 1489 / NS 49); cube strength ≥ specified grade at 28 days (e.g. M20 ≥ 20 N/mm²)",
      "Slump 25–75 mm for RCC (as specified); w/c ratio ≤ 0.55",
      "Curing ≥ 7 days (OPC) / 10 days (PPC); compaction by needle vibrator",
      "Aggregates graded per IS 383; free from clay lumps & deleterious matter",
    ],
    qcNe: [
      "OPC सिमेन्ट IS 269 / NS 49 (PPC IS 1489 / NS 49); २८ दिनमा क्युब शक्ति ≥ निर्दिष्ट ग्रेड (जस्तै M20 ≥ २० N/mm²)",
      "RCC को लागि स्लम्प २५–७५ मिमी (निर्दिष्ट अनुसार); w/c अनुपात ≤ ०.५५",
      "क्युरिङ ≥ ७ दिन (OPC) / १० दिन (PPC); निडल भाइब्रेटरबाट कम्प्याक्सन",
      "गिट्टी IS 383 अनुसार ग्रेड गरिएको; माटोको डल्ला र हानिकारक पदार्थ नहुने",
    ],
  },
  masonry: {
    id: "masonry",
    titleEn: "Masonry — Brick, Stone & Pointing",
    titleNe: "गाह्रो — इँटा, ढुङ्गा र पोइन्टिङ",
    refCode: "DUDBC Sec C1–C9 / DOR Sec 2500–2600",
    measureEn:
      "Measured in Cum; deduct openings > 0.1 sqm (no deduction for openings < 0.1 sqm or for lintel bearings). Pointing is measured in Sqm of surface pointed.",
    measureNe:
      "Cum मा नापिन्छ; ०.१ वर्ग मिटरभन्दा ठूला खुला भागहरू कटौती गरिन्छ (०.१ वर्ग मिटरभन्दा साना खुला भाग र लिन्टेल बियरिङमा कटौती हुँदैन)। पोइन्टिङ पोइन्ट गरिएको सतहको Sqm मा नापिन्छ।",
    qcEn: [
      "Brick compressive strength > 3.5 N/mm² (IS 1077); water absorption ≤ 20%",
      "Stone: specific gravity ≥ 2.50, water absorption ≤ 5% (IS 1124); sound & durable",
      "Mortar mix as specified (1:3 / 1:4 / 1:6); joints raked 12 mm deep before pointing",
      "Wall thickness tolerance ± 10 mm; plumb within 1:200 height",
    ],
    qcNe: [
      "इँटाको कम्प्रेसिभ शक्ति > ३.५ N/mm² (IS 1077); पानी सोस्ने क्षमता ≤ २०%",
      "ढुङ्गा: विशिष्ट गुरुत्व ≥ २.५०, पानी सोस्ने क्षमता ≤ ५% (IS 1124); स्वस्थ र टिकाउ",
      "मोर्टार मिक्स निर्दिष्ट अनुसार (१:३ / १:४ / १:६); पोइन्टिङअघि जोर्नी १२ मिमी गहिरो खोस्रिने",
      "पर्खालको बाक्लोपन सहनशीलता ± १० मिमी; ठाडोपन उचाइको १:२०० भित्र",
    ],
  },
  flooring: {
    id: "flooring",
    titleEn: "Flooring, Tiling & Paving Finishes",
    titleNe: "फ्लोरिङ, टाइलिङ र पेभिङ फिनिस",
    refCode: "DUDBC Sec H / DOR Sec 2500",
    measureEn:
      "Measured in Sqm of net finished area; skirting is measured separately in Rm. IPS/PCC flooring is measured net including neat cement punning where specified.",
    measureNe:
      "Sqm मा खुद तयार क्षेत्रफल नापिन्छ; स्कर्टिङ छुट्टै Rm मा नापिन्छ। IPS/PCC फ्लोरिङ निर्दिष्ट भएमा निट सिमेन्ट पनिङसहित खुद नापिन्छ।",
    qcEn: [
      "Vitrified/porcelain tile water absorption ≤ 0.5%; granite/marble thickness tolerance ± 1 mm",
      "IPS flooring cured ≥ 7 days; surface true within 3 mm over 3 m straight edge",
      "Interlocking blocks: compressive strength ≥ 30 MPa, laid on 50 mm crusher dust bed",
      "Granite/marble ground & polished; joints ≤ 3 mm, grouted with white cement slurry",
    ],
    qcNe: [
      "भिट्रिफाइड/पोर्सिलेन टाइलको पानी सोस्ने क्षमता ≤ ०.५%; ग्रेनाइट/मार्बल बाक्लोपन सहनशीलता ± १ मिमी",
      "IPS फ्लोरिङ ≥ ७ दिन क्युरिङ; सतह ३ मिटर सोझो किनारमा ३ मिमी भित्र सोझो",
      "इन्टरलकिङ ब्लक: कम्प्रेसिभ शक्ति ≥ ३० MPa, ५० मिमी क्रसर डस्ट बेडमा राखिने",
      "ग्रेनाइट/मार्बल ग्राइन्ड र पोलिस गरिएको; जोर्नी ≤ ३ मिमी, सेतो सिमेन्ट स्लरीले भरिने",
    ],
  },
  "plaster-paint": {
    id: "plaster-paint",
    titleEn: "Plaster, Putty & Painting",
    titleNe: "प्लास्टर, पुट्टी र पेन्टिङ",
    refCode: "DUDBC Sec I1–J29 / DOR Sec 25.4",
    measureEn:
      "Measured in Sqm; standard overlapping coefficients apply for doors/windows — Panelled: 1.5x each side, Flush: 1.0x, Fully Glazed: 0.5x, Corrugated Sheet: 1.14x. No deduction for openings < 0.5 sqm.",
    measureNe:
      "Sqm मा नापिन्छ; ढोका/झ्यालमा मानक ओभरल्याप गुणांक लागू हुन्छ — प्यानल्ड: दुवैतर्फ १.५ गुणा, फ्लस: १.० गुणा, पूर्ण ग्लेज्ड: ०.५ गुणा, कोरुगेटेड पाना: १.१४ गुणा। ०.५ वर्ग मिटरभन्दा साना खुला भागमा कटौती हुँदैन।",
    qcEn: [
      "Plaster thickness tolerance ± 3 mm; surface true within 3 mm over 3 m straight edge",
      "Paint system: 1 primer + 2 coats; dry film thickness ≥ 25 microns per coat",
      "Wall putty conforming to IS 419; sanded smooth before priming",
      "Distemper/emulsion applied on cured, dry plaster (≥ 14 days old)",
    ],
    qcNe: [
      "प्लास्टर बाक्लोपन सहनशीलता ± ३ मिमी; सतह ३ मिटर सोझो किनारमा ३ मिमी भित्र सोझो",
      "पेन्ट प्रणाली: १ प्राइमर + २ कोट; प्रति कोट ड्राइ फिल्म बाक्लोपन ≥ २५ माइक्रोन",
      "वाल पुट्टी IS 419 अनुसार; प्राइमरअघि चिल्लो बनाइएको",
      "डिस्टेम्पर/इमल्सन क्युर भएको, सुख्खा प्लास्टरमा (≥ १४ दिन पुरानो) लगाइने",
    ],
  },
  electrical: {
    id: "electrical",
    titleEn: "Electrical Works",
    titleNe: "विद्युतीय कार्य",
    refCode: "DUDBC Sec L / IS 732 (Wiring Rules)",
    measureEn:
      "Measured in the specified unit (Point / Set / Rm). Wiring points include the specified length of wire; extra length beyond the norm is measured in Rm.",
    measureNe:
      "निर्दिष्ट एकाइ (Point / Set / Rm) मा नापिन्छ। वायरिङ पोइन्टमा निर्दिष्ट लम्बाइको तार समावेश हुन्छ; नर्मभन्दा बढी लम्बाइ Rm मा नापिन्छ।",
    qcEn: [
      "Copper conductors conforming to IS 8130; PVC insulation ≥ 1 MΩ",
      "Earthing resistance ≤ 5 Ω; earth wire 8 SWG bare copper",
      "Modular switches/sockets conforming to IS 1293; LED fittings with BIS mark",
      "All points tested for continuity & polarity before energising",
    ],
    qcNe: [
      "तामाको कन्डक्टर IS 8130 अनुसार; PVC इन्सुलेसन ≥ १ MΩ",
      "अर्थिङ प्रतिरोध ≤ ५ Ω; ८ SWG नाङ्गो तामाको अर्थ तार",
      "मोडुलर स्विच/सकेट IS 1293 अनुसार; LED फिटिङ BIS चिन्हसहित",
      "सबै पोइन्ट चालु गर्नुअघि निरन्तरता र पोलारिटी परीक्षण गरिएको",
    ],
  },
  sanitary: {
    id: "sanitary",
    titleEn: "Sanitary & Water Supply Works",
    titleNe: "सरसफाइ र पानी आपूर्ति कार्य",
    refCode: "DUDBC Sec M (Sanitary)",
    measureEn:
      "Measured in the specified unit (Set / No / Rm). Pipe laying includes joints and fittings within the norm length; manholes are measured complete with cover.",
    measureNe:
      "निर्दिष्ट एकाइ (Set / No / Rm) मा नापिन्छ। पाइप बिछ्याउनेमा नर्म लम्बाइभित्रका जोर्नी र फिटिङ समावेश छन्; म्यानहोल ढक्कनसहित पूर्ण नापिन्छ।",
    qcEn: [
      "CPVC pipes IS 15778 (SDR-11); uPVC soil pipes IS 13592",
      "Trap seal ≥ 50 mm; WC cistern flushing volume 6–9 litres",
      "All joints pressure-tested at 1.5× working pressure before concealment",
      "CI manhole covers load-rated; chambers plastered & benched",
    ],
    qcNe: [
      "CPVC पाइप IS 15778 (SDR-11); uPVC माटो पाइप IS 13592",
      "ट्र्याप सिल ≥ ५० मिमी; WC सिस्टर्न फ्लसिङ आयतन ६–९ लिटर",
      "सबै जोर्नी लुकाउनुअघि कार्य चापको १.५ गुणा परीक्षण गरिएको",
      "CI म्यानहोल ढक्कन लोड-रेटेड; चेम्बर प्लास्टर र बेन्च गरिएको",
    ],
  },
  general: {
    id: "general",
    titleEn: "General Works",
    titleNe: "सामान्य कार्य",
    refCode: "DUDBC / DOR General Specifications 2075",
    measureEn:
      "Measured net in the specified unit (Cum / Sqm / Rm / Kg / No) as per the approved drawing and specification. No extra payment for wastage beyond the norm allowance.",
    measureNe:
      "स्वीकृत ड्रइङ र स्पेसिफिकेसन अनुसार निर्दिष्ट एकाइ (Cum / Sqm / Rm / Kg / No) मा खुद नापिन्छ। नर्म भत्ताभन्दा बढी खेर जाने सामानको लागि अतिरिक्त भुक्तानी हुँदैन।",
    qcEn: [
      "Materials conforming to the relevant NS/IS standards and approved brands",
      "Workmanship per DUDBC Building Norms / DOR Road & Bridge Norms 2075",
      "Test certificates for cement, steel and other structural materials",
      "Finished work true to line, level and plumb within specified tolerances",
    ],
    qcNe: [
      "सामग्री सम्बन्धित NS/IS मापदण्ड र स्वीकृत ब्रान्ड अनुसार",
      "कार्यशैली DUDBC भवन नर्म / DOR सडक तथा पुल नर्म २०७५ अनुसार",
      "सिमेन्ट, स्टील र अन्य संरचनात्मक सामग्रीको परीक्षण प्रमाणपत्र",
      "तयार काम निर्दिष्ट सहनशीलताभित्र लाइन, तह र ठाडोपनमा मिलेको",
    ],
  },
};

/** Keyword classifier — specific categories first (mirrors classifyAocHead). */
const SPEC_RULES: { id: SpecCategoryId; re: RegExp }[] = [
  { id: "bio-engineering", re: /grass seed|grass slip|fascine|turfing|grass sod|broadcasting|bio-?engineering|jute netting|mulch/i },
  { id: "maintenance", re: /pot-?hole|patch repair|hill side drain|drain clearance|landslide clearance|premix/i },
  { id: "gabion-drainage", re: /gabion|geotextile|sub-?surface drain|aggregate sub/i },
  { id: "road-base", re: /granular sub|sub-?base|sub-?grade|water bound macadam|wbm|crusher run|embankment|capping|shoulders/i },
  { id: "earthwork", re: /excavat|earthwork|dismantl|borrow|filling|marshy|chiseling|blasting/i },
  { id: "rebar", re: /reinforcement|rebar|hysd|bar reinforcement/i },
  { id: "formwork", re: /formwork|shuttering/i },
  { id: "concrete", re: /concrete|\bpcc\b|\brcc\b|plum concrete/i },
  { id: "masonry", re: /masonry|soling|pointing|\bbrick\b|stone masonry|dpc|damp proof/i },
  { id: "flooring", re: /flooring|tile|granite|marble|interlock|paving|\bips\b|neat cement|skirting/i },
  { id: "plaster-paint", re: /plaster|paint|putty|distemper|emulsion|weathercoat|snowcem|enamel|primer/i },
  { id: "electrical", re: /\bled\b|ceiling fan|socket|switch|wiring|cable|earthing|changeover|downlight/i },
  { id: "sanitary", re: /water closet|\bwc\b|wash basin|urinal|cpvc|upvc|manhole|water tank|soil\/waste|drainage pipe/i },
];

/** Classify a norm/item description into its technical-specification category. */
export const specCategoryFor = (desc: string): SpecCategoryId => {
  const s = String(desc ?? "");
  for (const rule of SPEC_RULES) {
    if (rule.re.test(s)) return rule.id;
  }
  return "general";
};

/** Full technical specification (ref code + measurement rule + QC) for an item. */
export const specForNorm = (desc: string): WorkSpec => WORK_SPECS[specCategoryFor(desc)];
