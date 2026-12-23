export type Language = "ne" | "en";

import { EXECUTION_MODE_CONFIG, type ExecutionMode } from "@/lib/constants";

const englishToNepali: Array<[string, string]> = [
  ["MATERIAL", "लागत अनुमान तथा सामग्री विश्लेषण प्रणाली"],
  ["BREAKDOWN", ""],
  ["ESTIMATING WORKBOOK", "कार्यपालिकाको कार्यालय"],
  [" · Estimating Workbook", " · लागत अनुमान कार्यपुस्तिका"], ["Material Breakdown", "सामग्री विवरण"], ["Cost Estimate & Rate Analysis System", "लागत अनुमान तथा दर विश्लेषण प्रणाली"], ["Rural Municipality", "गाउँपालिका"],
  ["Saved locally", "ब्राउजरमा सुरक्षित"], ["Upload BOQ", "Excel अपलोड"], ["Print report", "प्रिन्ट / PDF"],
  ["Export CSV", "Excel / CSV डाउनलोड"], ["Export Full Report (CSV)", "Excel / CSV डाउनलोड"],
  ["Load sample", "नमूना डाटा"], ["Clear all", "सबै हटाउनुहोस्"],
  ["ENGINEERING & INFRASTRUCTURE", "इन्जिनियरिङ तथा पूर्वाधार"], ["Project estimate", "लागत अनुमान"],
  ["Rate analysis & resource planning workbook", "दर विश्लेषण तथा स्रोत योजना कार्यपुस्तिका"],
  ["PROJECT PARTICULARS", "आयोजना विवरण"], ["DRAFT ESTIMATE", "प्रारम्भिक लागत अनुमान"],
  ["Project name", "आयोजनाको नाम"], ["Location", "ठेगाना / स्थान"], ["Fiscal year", "आर्थिक वर्ष"],
  ["Prepared by", "तयार गर्ने (प्राविधिक)"], ["Name / designation", "नाम / पद"],
  ["Live labour rates", "कामदारको दैनिक ज्याला दररेट"], ["NRs. per man-day", "प्रति श्रम-दिन नेपाली रुपैयाँ"],
  ["Skilled", "दक्ष कामदार"], ["Semi-skilled", "अर्धदक्ष कामदार"], ["Unskilled", "अदक्ष कामदार (ज्यामी)"],
  ["Rates update live", "दररेट तत्काल अद्यावधिक"], ["Building works", "भवन निर्माण"],
  ["Road & protection", "सडक तथा संरक्षण"], ["Cost report", "कुल लागत प्रतिवेदन"], ["Rates & norms", "दररेट तथा नर्म्स"],
  ["Building works estimator", "भवन निर्माण परिमाण प्रविष्टि"], ["Road & protection estimator", "सडक तथा संरक्षण परिमाण प्रविष्टि"],
  ["Enter quantities against the approved F/Y 2083/084 rate analysis norms.", "स्वीकृत आ.व. ०८३/०८४ दर विश्लेषण नर्म्सअनुसार परिमाण प्रविष्ट गर्नुहोस्।"],
  ["Paste BOQ", "BOQ टाँस्नुहोस्"], ["Add item", "+ नयाँ आइटम थप्नुहोस्"], ["Add first item", "पहिलो आइटम थप्नुहोस्"],
  ["S.N.", "क्र.सं."], ["Norms no. & work description", "नर्म्स नं. र कामको विवरण"],
  ["Norms no. & Work Description", "नर्म्स नं. र कामको विवरण"], ["Unit", "एकाइ"], ["Quantity", "परिमाण"], ["Actions", "कार्य"],
  ["Select a norm…", "नर्म्स छान्नुहोस्…"], ["Your estimate starts here", "लागत अनुमान यहाँबाट सुरु गर्नुहोस्"],
  ["Add a norm and enter its quantity, or paste multiple BOQ rows from Excel.", "नर्म्स छानेर परिमाण प्रविष्ट गर्नुहोस् वा Excel बाट धेरै BOQ पङ्क्ति टाँस्नुहोस्।"],
  ["line items", "आइटम"], ["Rates and amounts appear in the consolidated cost report.", "दररेट र रकम एकीकृत लागत प्रतिवेदनमा देखिन्छ।"],
  ["View cost report", "लागत प्रतिवेदन हेर्नुहोस्"], ["CONSOLIDATED SUMMARY & COST REPORT", "एकीकृत सारांश तथा लागत प्रतिवेदन"],
  ["Estimate summary", "लागत अनुमान सारांश"], ["Combined quantities, live unit pricing and statutory additions.", "एकीकृत परिमाण, अद्यावधिक एकाइ दर तथा लागू थप खर्च।"],
  ["Direct estimate", "प्रत्यक्ष लागत"], ["Total line items", "कुल आइटम संख्या"], ["Grand total", "कुल जम्मा लागत - भ्याट सहित"],
  ["Materials, labour & equipment", "निर्माण सामग्री, जनशक्ति तथा मेसिनरी"], ["Including applicable additions", "लागू थप खर्चसहित"],
  ["Itemized BOQ & unit rate analysis", "क. आइटम अनुसारको दररेट र कुल रकम"], ["Combined schedule · Building and road works", "भवन तथा सडक निर्माणको एकीकृत विवरण"],
  ["Category", "क्षेत्र"], ["Unit rate (NRs.)", "प्रति एकाइ दर (रु.)"], ["Total amount (NRs.)", "जम्मा रकम (रु.)"],
  ["Building", "भवन निर्माण"], ["Road", "सडक तथा संरक्षण"], ["Add BOQ items to either estimator sheet to build this report.", "प्रतिवेदन तयार गर्न परिमाण प्रविष्टि पानामा BOQ आइटम थप्नुहोस्।"],
  ["Consolidated bill of materials", "ख. निर्माण सामग्री खर्च विवरण"], ["Total physical quantities & material cost", "आवश्यक भौतिक परिमाण तथा सामग्री लागत"],
  ["Material", "निर्माण सामग्री"], ["Amount (NRs.)", "रकम (रु.)"], ["Materials appear as you add norms.", "नर्म्स थपेपछि सामग्री विवरण यहाँ देखिन्छ।"],
  ["Cement shown in tonnes and 50 kg bags · 20 bags / tonne · NRs. 690 per bag", "सिमेन्ट बोरा तथा मेट्रिक टनमा · १ टन = २० बोरा · प्रति बोरा रु. ६९०"],
  ["Manpower & wage schedule", "ग. जनशक्ति ज्याला खर्च विवरण"], ["Man-days × editable daily rate", "श्रम-दिन × सम्पादनयोग्य दैनिक दररेट"],
  ["Labour category", "कामदारको वर्ग"], ["Man-days", "श्रम-दिन"], ["Daily rate (NRs.)", "दैनिक दर (रु.)"],
  ["Cost (NRs.)", "लागत (रु.)"], ["Total labour cost", "कुल जनशक्ति ज्याला खर्च"],
  ["Equipment & machinery hire", "घ. मेसिनरी भाडा खर्च विवरण"], ["Operating hours × hourly hire rate", "सञ्चालन घण्टा × प्रतिघण्टा भाडा दर"],
  ["Equipment / machinery", "मेसिनरी तथा उपकरण"], ["Total hours", "कुल घण्टा"], ["Hourly hire rate (NRs.)", "प्रतिघण्टा भाडा दर (रु.)"],
  ["Total cost (NRs.)", "जम्मा लागत (रु.)"], ["Equipment hire quantities will appear here.", "मेसिनरी भाडाको परिमाण यहाँ देखिन्छ।"],
  ["ESTIMATED PROJECT COST", "अनुमानित आयोजना लागत"], ["Cost summary & statutory additions", "लागत सारांश तथा लागू थप खर्च"],
  ["Direct cost (materials + labour + equipment)", "प्रत्यक्ष लागत (सामग्री + जनशक्ति + मेसिनरी)"],
  ["Tools & Plants (T&P)", "औजार तथा प्लान्ट खर्च - ज्यालाको ३%"], ["3% of labour cost", "ज्यालाको ३%"],
  ["Contractor overhead", "निर्माण व्यवसायी ओभरहेड - १५%"], ["15% on direct cost + T&P", "प्रत्यक्ष लागत तथा T&P को १५%"],
  ["Value added tax (VAT)", "मूल्य अभिवृद्धि कर - १३%"], ["13% on subtotal", "उप-जम्माको १३%"],
  ["Total Local Material Cost (VAT-Exempt)", "कुल लोकल सामग्री लागत (VAT नलाग्ने)"], ["Total VAT-Applicable Cost", "कुल VAT लाग्ने सामग्री लागत"],
  ["VAT Mode", "VAT मोड"], ["Selective VAT (आइटम अनुसार - VAT लाग्ने सामग्रीमा मात्र १३%)", "छनौट VAT (VAT लाग्ने सामग्रीमा मात्र १३%)"],
  ["Execution Mode", "कार्यान्वयन विधि"], ["Total Contract Agreement Amount", "कुल ठेक्का रकम"],
  ["Net Municipality Payable Amount", "गाउँपालिकाले भुक्तानी गर्ने खुद रकम"], ["Net Municipality Payable", "गाउँपालिकाले भुक्तानी गर्ने खुद रकम"],
  ["Final Payable Amount", "अन्तिम भुक्तानी योग्य रकम"], ["Total Cost incl. Material VAT", "कुल लागत अनुमान (किन्ने सामानमा मात्र १३% VAT सहित)"],
  ["Less: User Committee Public Contribution", "घटाउनुहोस्: जनसहभागिता"], ["Less: Total Public Contribution", "घटाउनुहोस्: कुल जनसहभागिता"],
  ["Less: Public Contribution", "घटाउनुहोस्: जनसहभागिता"], ["Detailed Measurement Sheet", "विस्तृत नापी खाता"],
  ["Abstract of Cost (AOC)", "लागत सारांश (AOC)"], ["Contract BOQ", "ठेक्का BOQ"],
  ["IPC Measurement Sheet", "रनिङ बिल नापी खाता"], ["Thekka Bill Abstract", "ठेक्का बिल तथा भुक्तानी सारांश"],
  ["Work Completion / Variation Statement", "कार्य सम्पन्न / भिन्नता विवरण"],
  ["Less: Retention Money", "घटाउनुहोस्: धरौटी कट्टी"], ["Less: Advance Income Tax / TDS", "घटाउनुहोस्: अग्रिम आयकर कट्टी"],
  ["Less: Mobilization Advance Recovery", "घटाउनुहोस्: पेश्की फर्छ्यौट"], ["Net Payable Amount to Contractor", "खुद भुक्तानी योग्य रकम"],
  ["Final Bill Statement", "अन्तिम बिल विवरण"], ["Less: Total Retention Deducted", "घटाउनुहोस्: कुल धरौटी कट्टी"],
  ["Less: Total TDS Deducted", "घटाउनुहोस्: कुल अग्रिम आयकर कट्टी"], ["Less: Total Mobilization Advance Recovered", "घटाउनुहोस्: कुल पेश्की फर्छ्यौट"],
  ["Add: Retention Money Released with Final Bill", "थप्नुहोस्: अन्तिम बिलसँग फिर्ता धरौटी रकम"], ["Add / Less: Other Final Adjustments", "थप्नुहोस् / घटाउनुहोस्: अन्य अन्तिम समायोजन"],
  ["Retention Still Held", "रोक्का धरौटी (DLP सम्म)"], ["Total Retention Money", "कुल धरौटी रकम"],
  ["Total TDS", "कुल अग्रिम आयकर"], ["Net Paid to Contractor", "खुद भुक्तानी"],
  ["Full Contract VAT (ठेक्का बिल अनुसार - कुल जम्मा रकममा १३%)", "पूर्ण ठेक्का VAT (कुल जम्मा रकममा १३%)"],
  ["13% on total (Full Contract VAT)", "कुल जम्मा रकममा १३%"], ["13% on VAT-applicable items only (Selective VAT)", "VAT लाग्ने सामग्रीमा मात्र १३%"],
  ["VAT लाग्ने सामग्री हो? (Subject to 13% VAT)", "VAT लाग्ने सामग्री हो?"],
  ["GRAND TOTAL · NEPALESE RUPEES", "कुल जम्मा रकम"],
  ["MASTER RATE & CUSTOM NORMS MANAGER", "मुख्य दररेट तालिका तथा अनुकूलित नर्म्स व्यवस्थापन"], ["Rates & norms library", "दररेट तथा नर्म्स सूची"],
  ["District rates. Changes are saved automatically.", "जिल्ला दररेट। परिवर्तन स्वतः सुरक्षित हुन्छ।"],
  ["Reset default rates", "पुरानो दररेट कायम गर्नुहोस्"], ["Verified district rates", "प्रमाणित स्थानीय दररेट"], ["Standard norms", "प्रचलित नर्म्स"],
  ["Custom norms", "अनुकूलित नर्म्स"], ["rates", "दररेट"], ["added", "थपिएको"], ["Add custom norm", "अनुकूलित नर्म्स थप्नुहोस्"],
  ["Labour rates", "कामदारको ज्याला दररेट"], ["NRs. per operating hour", "प्रति सञ्चालन घण्टा रु."],
  ["Material district rates", "स्थानीय निर्माण सामग्री दररेट"], ["Edit the verified rate schedule · rate per listed unit", "प्रमाणित दररेट सम्पादन गर्नुहोस् · दर उल्लेखित एकाइअनुसार"],
  ["Add project-specific work items and define resource coefficients.", "आयोजना विशेष काम थपेर स्रोत परिमाण निर्धारण गर्नुहोस्।"],
  ["Add / paste custom norms", "अनुकूलित नर्म्स थप्नुहोस् / टाँस्नुहोस्"],
  ["No custom norms yet. Add a norm to make it available in either BOQ sheet.", "हालसम्म अनुकूलित नर्म्स छैनन्। BOQ पानामा उपलब्ध गराउन नर्म्स थप्नुहोस्।"],
  ["Upload Excel BOQ", "Excel अपलोड"], ["Print / Save PDF", "प्रिन्ट / PDF"], ["Load Sample", "नमूना डाटा"], ["Clear All", "सबै हटाउनुहोस्"],
  ["Workbook sections", "कार्यपुस्तिकाका खण्डहरू"], ["Sheet 1 · Building works", "पाना १ · भवन निर्माण"], ["Sheet 2 · Road & protection", "पाना २ · सडक तथा संरक्षण"],
  ["MASTER RATE & NORMS DATABASE", "मुख्य दररेट तथा नर्म्स तालिका"], ["Norms No.", "नर्म्स नं."], ["Description", "कामको विवरण"],
  ["Calculated Unit Rate (NRs.)", "गणना गरिएको एकाइ दर (रु.)"], ["Edit Norms Coefficients", "नर्म्स गुणांक सम्पादन"], ["Duplicate (कपी)", "कपी गर्नुहोस्"],
  ["Add Resource to Norm", "नर्म्समा स्रोत थप्नुहोस्"], ["Save Norm", "नर्म्स सेभ गर्नुहोस्"], ["Excavator with Breaker", "ब्रेकरसहितको एक्साभेटर"],
  ["Hydraulic Excavator 111–150 HP", "हाइड्रोलिक एक्साभेटर १११–१५० HP"], ["Wheel Loader up to 2.2 m³", "ह्वील लोडर २.२ घन मिटर सम्म"],
  ["Tractor / Ripper", "ट्र्याक्टर / रिपर"], ["Tipper 8 Tonnes", "टिपर ८ टन"], ["Motor Grader 90 HP", "मोटर ग्रेडर ९० HP"],
  ["Vibratory Roller", "भाइब्रेटरी रोलर"], ["Concrete Mixer", "कंक्रिट मिक्सर"], ["Needle Vibrator", "निडल भाइब्रेटर"],
  ["Generator", "जेनेरेटर"], ["Screw Jack", "स्क्रु ज्याक"], ["Electric Heating Plate", "विद्युतीय तताउने प्लेट"],
  ["Clay / Mud", "चिम्ट्याइलो माटो"], ["Borrowpit Soil", "ऋण खानीको माटो"], ["Concrete Admixture", "कंक्रिट रासायनिक मिश्रण"],
  ["Cement OPC", "सिमेन्ट (OPC)"], ["Coarse Sand", "खस्रो बालुवा"], ["Fine Sand", "मसिनो बालुवा"],
  ["Machine Made 1st Class Brick", "मेसिन निर्मित प्रथम श्रेणीको इँटा"], ["Chimney Fired 1st Class Brick", "चिम्नीबाट पकाइएको प्रथम श्रेणीको इँटा"], ["Chimney Fired 2nd Class Brick", "चिम्नीबाट पकाइएको दोस्रो श्रेणीको इँटा"],
  ["White Cement", "सेतो सिमेन्ट"], ["Porcelain Glazed Tile", "पोर्सिलेन ग्लेज्ड टायल"], ["Glazed Ceramic Tile", "ग्लेज्ड सिरामिक टायल"],
  ["Granite 12mm Plain", "ग्रेनाइट १२ मि.मि. सादा"], ["Marble 16mm", "मार्बल १६ मि.मि."], ["Interlocking Block 50mm Grey", "इन्टरलकिङ ब्लक ५० मि.मि. खैरो"],
  ["Wall Putty", "वाल पुट्टी"], ["Cement / Wall Primer", "सिमेन्ट / वाल प्राइमर"], ["Enamel Primer", "इनामेल प्राइमर"],
  ["Washable Distemper", "धुने मिल्ने डिस्टेम्पर"], ["Plastic Emulsion Paint", "प्लास्टिक इमल्सन रङ"], ["Weathercoat Exterior Paint", "वेदरकोट बाहिरी रङ"],
  ["Enamel Paint", "इनामेल रङ"], ["Waterproof Cement Paint / Snowcem", "वाटरप्रुफ सिमेन्ट रङ / स्नोसेम"], ["Bitumen", "बिटुमिन"],
  ["Tarfelt Sheet", "टारफेल्ट पाना"], ["Sal Wood", "सालको काठ"], ["Shisham Wood", "सिसमको काठ"],
  ["Plain Glass 4mm", "सादा सिसा ४ मि.मि."], ["MS Grill / Structural Steel", "एम.एस. ग्रिल / स्ट्रक्चरल स्टिल"], ["Stainless Steel Railing Pipe", "स्टेनलेस स्टिल रेलिङ पाइप"],
  ["Round Aggregate 40mm", "गोलो गिट्टी ४० मि.मि."], ["Round Aggregate 20mm", "गोलो गिट्टी २० मि.मि."], ["Round Aggregate 10mm", "गोलो गिट्टी १० मि.मि."],
  ["Crushed Aggregate 40mm", "क्रसर गिट्टी ४० मि.मि."], ["Crushed Aggregate 20mm", "क्रसर गिट्टी २० मि.मि."], ["Crushed Aggregate 10mm", "क्रसर गिट्टी १० मि.मि."],
  ["Stone Dust", "ढुङ्गाको धुलो"], ["River Rubble / Boulder", "खोलाको बोल्डर ढुङ्गा"], ["Quarry Rubble Stone", "खानीको ढुङ्गा"],
  ["HYSD Rebar", "फलामे छड / डण्डी"], ["Binding Wire", "बाइन्डिङ तार"], ["Shuttering Ply 12mm", "सटरिङ प्लाई १२ मि.मि."],
  ["Shuttering Ply 9mm", "सटरिङ प्लाई ९ मि.मि."], ["Softwood Timber", "फर्मा काठ / बल्ली"], ["Iron Nails", "फलामे किला"],
  ["Gabion Box 3×1×1", "ग्याबियन जाली बक्स (3x1x1m)"], ["Gabion Box 2×1×1", "ग्याबियन जाली बक्स (2x1x1m)"], ["Gabion Box 1.5×1×1", "ग्याबियन जाली बक्स (1.5x1x1m)"],
  ["Geotextile Filter", "जियोटेक्सटाइल कपडा"], ["Sub-base Material S1/S2", "सब-बेस ग्राभेल"], ["Capping Layer Soil", "सब-ग्रेड माटो"], ["Water", "पानी"],
  ["HDPE Pipe 110/125mm", "HDPE पाइप ११०/१२५ मि.मि."], ["RCC NP3 Pipe 300mm", "RCC NP3 पाइप ३०० मि.मि."],
  ["RCC NP3 Pipe 450mm", "RCC NP3 पाइप ४५० मि.मि."], ["RCC NP3 Pipe 600mm", "RCC NP3 पाइप ६०० मि.मि."],
  ["RCC NP3 Pipe 900mm", "RCC NP3 पाइप ९०० मि.मि."], ["RCC NP3 Pipe 1200mm", "RCC NP3 पाइप १२०० मि.मि."], ["RCC Collar", "RCC कलर"],
  ["Select a norm…", "नर्म्स छान्नुहोस्…"], ["Cancel", "रद्द गर्नुहोस्"], ["Create norm", "नर्म्स बनाउनुहोस्"],
  ["Prepared by", "तयार गर्ने (प्राविधिक)"], ["Checked by", "जाँच गर्ने"], ["Approved by", "स्वीकृत गर्ने"],
  ["Engineer / overseer", "इन्जिनियर / सब-इन्जिनियर"], ["Authorized official", "अधिकृत पदाधिकारी"],
  ["Rural Municipality", "गाउँपालिका"], ["Rate Analysis & Estimate Workbook", "दर विश्लेषण तथा लागत अनुमान कार्यपुस्तिका"],
  ["Autosaved in this browser", "यस ब्राउजरमा स्वतः सुरक्षित"], ["Delete row", "पङ्क्ति हटाउनुहोस्"], ["Expand resource quantities", "स्रोत परिमाण देखाउनुहोस्"],
  ["SHEET", "पाना"], ["BUILDING WORKS", "भवन निर्माण"], ["ROAD & PROTECTION WORKS", "सडक तथा संरक्षण कार्य"], ["RESOURCE QUANTITIES", "स्रोत परिमाण"],
  ["Reset all rates to verified defaults?", "सबै दररेट प्रमाणित प्रारम्भिक दरमा फर्काउने?"], ["Clear all BOQ rows and project data?", "सबै BOQ पङ्क्ति र आयोजना विवरण हटाउने?"],
  ["Upload & map BOQ", "Excel / CSV बाट BOQ अपलोड गर्नुहोस्"], ["Choose an Excel workbook or CSV file to detect quantities and match norms.", "परिमाण पहिचान र नर्म्ससँग मिलान गर्न Excel वा CSV फाइल छान्नुहोस्।"],
  ["Import into estimator", "आयात गर्ने परिमाण प्रविष्टि पाना"], ["Choose .xlsx / .xls / .csv", "Excel / CSV फाइल छान्नुहोस्"],
  ["Choose another file", "अर्को फाइल छान्नुहोस्"], ["Source sheet", "स्रोत सिट"], ["Original BOQ description", "मूल BOQ कामको विवरण"],
  ["Extracted quantity & unit", "पहिचान गरिएको परिमाण तथा एकाइ"], ["Matched norm", "मिलाइएको नर्म्स"], ["Skip / no match", "छोड्नुहोस् / मिलेन"],
  ["Converted from kg to tonnes", "के.जी.बाट मेट्रिक टनमा रूपान्तरण गरिएको"], ["Import selected items", "छानिएका आइटमहरू आयात गर्नुहोस्"],
  ["Select a workbook worksheet with description, unit and quantity columns.", "कामको विवरण, एकाइ र परिमाण भएका Excel सिट छान्नुहोस्।"],
  ["Paste BOQ from Excel", "Excel बाट BOQ टाँस्नुहोस्"], ["Paste norm number or description, then a tab or comma and quantity.", "नर्म्स नम्बर वा विवरणपछि Tab वा Comma र परिमाण राखेर टाँस्नुहोस्।"],
  ["Work description", "कामको विवरण"], ["Assigned sheet", "तोकिएको पाना"],
  ["No custom norms yet. Add a norm to make it available in either BOQ sheet.", "हालसम्म अनुकूलित नर्म्स छैनन्। BOQ पानामा उपलब्ध गराउन नर्म्स थप्नुहोस्।"],
  ["Reset default rates", "पुरानो दररेट कायम गर्नुहोस्"], ["F/Y", "आ.व."], ["2083/084", "०८३/०८४"],
  ["All", "सबै"], ["Building Works", "भवन निर्माण"], ["Road & Protection", "सडक तथा संरक्षण"],
  ["1. BOQ & Measurement Entry", "१. परिमाण प्रविष्टि (BOQ)"], ["2. Material & Manpower Breakdown", "२. सामग्री र जनशक्ति"], ["3. Cost Report, Rates & Norms", "३. कुल लागत प्रतिवेदन र दररेट"],
  ["Total Material Cost", "कुल निर्माण सामग्री खर्च"], ["Total Labour Cost", "कुल जनशक्ति ज्याला खर्च"], ["Total Equipment Cost", "कुल मेसिनरी भाडा खर्च"], ["Grand Total (incl. VAT)", "कुल जम्मा लागत (भ्याट सहित)"],
  ["Total materials", "कुल निर्माण सामग्री खर्च"], ["Total manpower", "कुल जनशक्ति ज्याला खर्च"], ["Total equipment", "कुल मेसिनरी भाडा खर्च"],
  ["Project & Labour Settings", "सेटिङ र ज्याला दर"], ["Settings", "सेटिङ"], ["Excel अपलोड", "Upload Excel BOQ"], ["Excel / CSV डाउनलोड", "Export CSV"],
  ["प्रिन्ट / PDF", "Print / Save PDF"], ["नमूना डाटा", "Load Sample"], ["सबै हटाउनुहोस्", "Clear All"],
  ["१. परिमाण प्रविष्टि (BOQ)", "1. BOQ & Measurement Entry"], ["२. सामग्री र जनशक्ति", "2. Material & Manpower Breakdown"], ["३. कुल लागत प्रतिवेदन र दररेट", "3. Cost Report, Rates & Norms"],
  ["कुल निर्माण सामग्री खर्च", "Total Material Cost"], ["कुल जनशक्ति ज्याला खर्च", "Total Labour Cost"], ["कुल मेसिनरी भाडा खर्च", "Total Equipment Cost"], ["कुल जम्मा लागत (भ्याट सहित)", "Grand Total (incl. VAT)"],
  ["सबै", "All"], ["भवन निर्माण", "Building Works"], ["सडक तथा संरक्षण", "Road & Protection"], ["क्र.सं.", "S.N."],
  ["नर्म्स नं. र कामको विवरण", "Norms & Description"], ["क्षेत्र", "Category"], ["एकाइ", "Unit"], ["परिमाण", "Quantity"],
  ["प्रति एकाइ दर (रु.)", "Unit Rate (NRs.)"], ["जम्मा रकम (रु.)", "Total Amount (NRs.)"],
  ["सिमेन्ट (OPC)", "OPC Cement"], ["खस्रो बालुवा", "Coarse Sand"], ["मसिनो बालुवा", "Fine Sand"],
  ["गोलो गिट्टी ४० मि.मि.", "Round Aggregate 40mm"], ["गोलो गिट्टी २० मि.मि.", "Round Aggregate 20mm"], ["गोलो गिट्टी १० मि.मि.", "Round Aggregate 10mm"],
  ["क्रसर गिट्टी ४० मि.मि.", "Broken Aggregate 40mm"], ["क्रसर गिट्टी २० मि.मि.", "Broken Aggregate 20mm"], ["क्रसर गिट्टी १० मि.मि.", "Broken Aggregate 10mm"],
  ["खोलाको बोल्डर ढुङ्गा", "River Boulder Stone"], ["खानीको ढुङ्गा", "Quarry Rubble Stone"], ["फलामे छड / डण्डी", "HYSD Rebar Steel"],
  ["बाइन्डिङ तार", "Binding Wire"], ["दक्ष कामदार", "Skilled Labour"], ["अर्धदक्ष कामदार", "Semi-Skilled Labour"], ["अदक्ष कामदार (ज्यामी)", "Unskilled Labour (Helper)"],
  ["आयोजनाको नाम", "Project Name"], ["ठेगाना / स्थान", "Location"], ["आर्थिक वर्ष", "Fiscal Year"], ["तयार गर्ने (प्राविधिक)", "Prepared By (Technical Staff)"],
  ["मुख्य दररेट तालिका तथा नर्म्स तालिका", "Master Rates & Norms Database"], ["मुख्य दररेट तथा नर्म्स तालिका", "Master Rates & Norms Database"],
  ["सेटिङ र ज्याला दर", "Project & Labour Settings"], ["नर्म्स परिमार्जन / सम्पादन", "Edit Norms Coefficients"], ["नर्म्स गुणांक सम्पादन", "Edit Norms Coefficients"],
  ["गणना गरिएको एकाइ दर (रु.)", "Calculated Unit Rate (NRs.)"], ["स्रोत सारांश (सामग्री, जनशक्ति, मेसिनरी)", "Resource Summary (Materials, Labour, Equipment)"],
  ["Edit", "सम्पादन"], ["Duplicate", "कपी"], ["नर्म्स नं.", "Norms No."], ["कामको विवरण", "Description"],
  ["क. आवश्यक निर्माण सामग्रीहरूको सूची", "A. Bill of Materials"], ["ख. आवश्यक जनशक्ति विवरण", "B. Manpower Requirement - Man-days"], ["ग. आवश्यक मेसिनरी तथा उपकरण", "C. Equipment Hours"],
  ["प्रति एकाइ दररेट", "Unit rate"], ["योजना", "Project"], ["स्थानीय सामग्री", "Materials"], ["जनशक्ति", "Labour"], ["मेसिनरी", "Equipment"],
  ["Norms number or description", "नर्म्स नं. वा विवरण"], ["नर्म्स नं. वा विवरण खोज्नुहोस्…", "Search norms number or description…"],
  ["Export Excel", "Excel डाउनलोड"], ["Amount in words", "शब्दमा रकम"], ["Amount (NRs.)", "रकम (रु.)"], ["Duplicate row", "पङ्क्ति कपी गर्नुहोस्"],
  ["BOQ & Cost Summary", "BOQ र लागत सारांश"], ["Materials", "सामग्री"], ["Manpower", "जनशक्ति"], ["Equipment", "मेसिनरी"],
  ["Machine Made 1st Class Brick", "मेसिन निर्मित प्रथम श्रेणीको इँटा"], ["Chimney Fired 1st Class Brick", "चिम्नीबाट पकाइएको प्रथम श्रेणीको इँटा"], ["Chimney Fired 2nd Class Brick", "चिम्नीबाट पकाइएको द्वितीय श्रेणीको इँटा"],
  ["White Cement", "सेतो सिमेन्ट"], ["Porcelain Glazed Tile", "पोर्सिलेन ग्लेज्ड टायल"], ["Glazed Ceramic Tile", "ग्लेज्ड सिरामिक टायल"],
  ["Granite 12mm Plain", "ग्रेनाइट १२ मि.मि. सादा"], ["Marble 16mm", "मार्बल १६ मि.मि."], ["Interlocking Block 50mm Grey", "इन्टरलकिङ ब्लक ५० मि.मि. खैरो"],
  ["Wall Putty", "वाल पुट्टी"], ["Cement / Wall Primer", "सिमेन्ट / वाल प्राइमर"], ["Enamel Primer", "इनामेल प्राइमर"],
  ["Washable Distemper", "धुने मिल्ने डिस्टेम्पर"], ["Plastic Emulsion Paint", "प्लास्टिक इमल्सन रङ"], ["Weathercoat Exterior Paint", "वेदरकोट बाहिरी रङ"],
  ["Enamel Paint", "इनामेल रङ"], ["Waterproof Cement Paint / Snowcem", "वाटरप्रुफ सिमेन्ट रङ / स्नोसेम"], ["Bitumen", "बिटुमेन"],
  ["Tarfelt Sheet", "टारफेल्ट पाना"], ["Sal Wood", "साल काठ"], ["Shisham Wood", "सिसम काठ"],
  ["Plain Glass 4mm", "सादा गिलास ४ मि.मि."], ["MS Grill / Structural Steel", "एम.एस. ग्रिल / संरचनात्मक स्टिल"], ["Stainless Steel Railing Pipe", "स्टेनलेस स्टिल रेलिङ पाइप"],
  ["LED Panel Light 36W", "LED प्यानल बत्ती ३६W"], ["LED Panel Light 18W", "LED प्यानल बत्ती १८W"], ["LED Panel Light 12W", "LED प्यानल बत्ती १२W"], ["LED Panel Light 6W", "LED प्यानल बत्ती ६W"],
  ["Ceiling Fan 48\"", "सिलिङ फ्यान ४८\""], ["15A Modular Power Socket Set", "१५A मोडुलर पावर सकेट सेट"], ["Modular Switch & Socket Board Set", "मोडुलर स्विच र सकेट बोर्ड सेट"],
  ["Multi-strand Flexible Cu Wire 2.5 sqmm", "मल्टी-स्ट्र्यान्ड फ्लेक्सिबल तामाको तार २.५ वर्ग मि.मि."], ["Multi-strand Flexible Cu Wire 4.0 sqmm", "मल्टी-स्ट्र्यान्ड फ्लेक्सिबल तामाको तार ४.० वर्ग मि.मि."],
  ["4 Core 4 sqmm Copper Cable", "४ कोर ४ वर्ग मि.मि. तामाको केबल"], ["8 SWG Bare Copper Earth Wire", "८ SWG नाङ्गो तामाको अर्थ तार"], ["Manual Changeover Switch 40A", "म्यानुअल चेन्जओभर स्विच ४०A"],
  ["Water Closet (Commode) Complete Set", "वाटर क्लोजेट (कमोड) पूर्ण सेट"], ["Wash Basin Complete Set", "वाश बेसिन पूर्ण सेट"], ["Urinal Set with Auto Valve", "अटो भल्भसहितको युरिनल सेट"],
  ["Stainless Steel Water Tank", "स्टेनलेस स्टिल पानी ट्याङ्की"], ["CPVC Pipe 15mm SDR-11", "CPVC पाइप १५ मि.मि. SDR-11"], ["CPVC Pipe 20mm SDR-11", "CPVC पाइप २० मि.मि. SDR-11"], ["CPVC Pipe 25mm SDR-11", "CPVC पाइप २५ मि.मि. SDR-11"],
  ["uPVC Drainage Pipe 75mm", "uPVC ड्रेनेज पाइप ७५ मि.मि."], ["uPVC Drainage Pipe 110mm", "uPVC ड्रेनेज पाइप ११० मि.मि."], ["CI Manhole Cover 600mm", "CI म्यानहोल ढकनी ६०० मि.मि."],
  ["Gypsum Board 12mm False Ceiling", "जिप्सम बोर्ड १२ मि.मि. झुटो सिलिङ"], ["Water Resistant Gypsum Board 6mm", "पानी प्रतिरोधी जिप्सम बोर्ड ६ मि.मि."],
  ["Aluminium Sliding Window", "एल्युमिनियम स्लाइडिङ झ्याल"], ["Colour CGI Roofing Sheet 0.40mm", "रङ्गीन CGI छाना पाना ०.४० मि.मि."],
  ["Machine Made Roofing Clay Tile", "मेसिन निर्मित छाना माटोको टायल"], ["Rolling Shutter 16-18G", "रोलिङ सटर १६-१८ गेज"],
  ["Collapsible Gate", "कोलाप्सिबल गेट"], ["Chainlink Wiremesh 2\"x2\"", "चेनलिङ्क तारजाली २\"x२\""],
  ["Polythene Sheet 500 Gauge", "पोलिथिन पाना ५०० गेज"], ["Crushed Stone 150mm", "क्रसर ढुङ्गा १५० मि.मि."],
  ["Self Tapping Screw", "सेल्फ ट्यापिङ स्क्रु"], ["Bitumen Washer", "बिटुमेन वासर"],
  ["MS Sheet 14G", "एम.एस. पाना १४ गेज"], ["MS Pipe 40mm", "एम.एस. पाइप ४० मि.मि."], ["Nuts & Bolts 6mm", "नट र बोल्ट ६ मि.मि."],
  ["Project", "आयोजना"], ["Date", "मिति"], ["Itemized BOQ", "आइटम अनुसारको BOQ"], ["Consolidated Materials", "एकीकृत निर्माण सामग्री"],
  ["Manpower Summary", "जनशक्ति सारांश"], ["Equipment Summary", "मेसिनरी सारांश"], ["Direct cost", "प्रत्यक्ष लागत"],
  ["T&P", "औजार तथा प्लान्ट (T&P)"], ["VAT", "मूल्य अभिवृद्धि कर (VAT)"], ["Grand total", "कुल जम्मा लागत"],
  ["Hours", "घण्टा"], ["Labour", "जनशक्ति"], ["Equipment", "मेसिनरी"], ["Remarks / Equivalent", "टिप्पणी / बराबर"],
  ["Rate (NRs.)", "दर (रु.)"], ["Amount (NRs.)", "रकम (रु.)"], ["Daily Rate (NRs.)", "दैनिक दर (रु.)"],
  ["Total Cost (NRs.)", "जम्मा लागत (रु.)"], ["Hourly Rate (NRs.)", "प्रतिघण्टा दर (रु.)"], ["Unit Rate (NRs.)", "एकाइ दर (रु.)"],
  ["Total Amount (NRs.)", "जम्मा रकम (रु.)"], ["Fiscal Year", "आर्थिक वर्ष"], ["Prepared By", "तयार गर्ने"],
  ["Contractor overhead", "निर्माण व्यवसायी ओभरहेड"], ["Total labour cost", "कुल जनशक्ति ज्याला खर्च"],
  ["आयोजना", "Project"], ["मिति", "Date"], ["आइटम अनुसारको BOQ", "Itemized BOQ"], ["एकीकृत निर्माण सामग्री", "Consolidated Materials"],
  ["जनशक्ति सारांश", "Manpower Summary"], ["मेसिनरी सारांश", "Equipment Summary"], ["प्रत्यक्ष लागत", "Direct cost"],
  ["औजार तथा प्लान्ट (T&P)", "T&P"], ["मूल्य अभिवृद्धि कर (VAT)", "VAT"], ["कुल जम्मा लागत", "Grand total"],
  ["घण्टा", "Hours"], ["जनशक्ति", "Labour"], ["मेसिनरी", "Equipment"], ["टिप्पणी / बराबर", "Remarks / Equivalent"],
  ["दर (रु.)", "Rate (NRs.)"], ["रकम (रु.)", "Amount (NRs.)"], ["दैनिक दर (रु.)", "Daily Rate (NRs.)"],
  ["जम्मा लागत (रु.)", "Total Cost (NRs.)"], ["प्रतिघण्टा दर (रु.)", "Hourly Rate (NRs.)"], ["एकाइ दर (रु.)", "Unit Rate (NRs.)"],
  ["जम्मा रकम (रु.)", "Total Amount (NRs.)"], ["आर्थिक वर्ष", "Fiscal Year"], ["तयार गर्ने", "Prepared By"],
  ["निर्माण व्यवसायी ओभरहेड", "Contractor overhead"], ["कुल जनशक्ति ज्याला खर्च", "Total labour cost"],
  ["एम.एस. पाना १४ गेज", "MS Sheet 14G"], ["एम.एस. पाइप ४० मि.मि.", "MS Pipe 40mm"], ["नट र बोल्ट ६ मि.मि.", "Nuts & Bolts 6mm"],
  ["०. नापी खाता (Estimate Sheet)", "0. Estimate Sheet (नापी खाता)"], ["Estimate / Measurement Sheet (नापी खाता)", "Estimate / Measurement Sheet (नापी खाता)"],
  ["Linked from Estimate Sheet", "नापी खाताबाट लिङ्क गरिएको"], ["Synced to BOQ", "BOQ मा सिङ्क गरिएको"], ["Manual in BOQ", "BOQ मा म्यानुअल"],
  ["Sub-Description / Location", "उप-विवरण / स्थान"], ["Length (L)", "लम्बाइ (L)"], ["Breadth (B)", "चौडाइ (B)"], ["Height / Depth (H)", "उचाइ / गहिराइ (H)"],
  ["Row Qty", "पङ्क्ति परिमाण"], ["Deduction", "कटौती"], ["Total Measured Qty", "कुल नापिएको परिमाण"],
  ["Bar Dia (mm)", "बार डिया (मि.मि.)"], ["No. of Bars", "बार संख्या"], ["Cutting Length (m)", "काट्ने लम्बाइ (मि.)"],
  ["Bar-bending helper (Rebar)", "बार-बेन्डिङ हेल्पर (रिबार)"], ["Add measurement row", "नापी पङ्क्ति थप्नुहोस्"], ["Add rebar row", "रिबार पङ्क्ति थप्नुहोस्"],
  ["Abstract of Cost (AOC) — लागत सारांश", "लागत सारांश (AOC)"], ["Sub-Head No.", "उप-शीर्षक नं."], ["Description of Work Head", "कामको शीर्षक विवरण"],
  ["% of Total Cost", "कुल लागतको %"], ["Total Civil / Direct Cost (A)", "कुल प्रत्यक्ष लागत (A)"],
  ["Tools & Plants (T&P - 3% on Labour)", "औजार तथा प्लान्ट (T&P - ज्यालाको ३%)"], ["Contractor Overhead & Profit (15%)", "निर्माण व्यवसायी ओभरहेड तथा नाफा (१५%)"],
  ["Value Added Tax (VAT - 13%)", "मूल्य अभिवृद्धि कर (VAT - १३%)"], ["GRAND TOTAL COST AS PER AOC (NRs.)", "AOC अनुसार कुल जम्मा लागत (रु.)"],
  ["Amount in words (English)", "शब्दमा रकम (English)"], ["Amount in words (Nepali)", "शब्दमा रकम (नेपाली)"],
  ["Detailed Measurement Sheet (नापी खाता)", "विस्तृत नापी खाता"], ["Earthwork & Site Clearance", "माटो खन्ने तथा साइट सफाइ"],
  ["Stone / Brick Masonry & Soling", "ढुङ्गा / इँटा गाह्रो तथा सोलिङ"], ["Plain & Reinforced Concrete (PCC / RCC / Rebar / Formwork)", "सादा तथा आर.सी.सी. कंक्रिट (PCC / RCC / रिबार / फर्मवर्क)"],
  ["Finishing, Wood, Metal, Electrical & Sanitary", "फिनिसिङ, काठ, मेटल, विद्युत तथा सरसफाइ"], ["Road Sub-base, Base, Gabion & Culverts", "सडक सब-बेस, बेस, ग्याबियन तथा कल्भर्ट"],
  /* ---- Execution-Mode pure language (contract = pure English, UC = pure Nepali) ---- */
  ["Project Details", "योजना विवरण"], ["Quantity Estimate", "परिमाण अनुमान"], ["Rate Analysis", "दर विश्लेषण"],
  ["Running Bill", "रनिङ बिल"], ["Work Completion", "कार्य सम्पन्न"], ["Thekka Bill", "ठेक्का बिल"],
  ["BOQ & Rates", "BOQ र दररेट"], ["AoC", "लागत सारांश"],
  ["Project Details (योजना विवरण)", "योजना विवरण"], ["BOQ & Rates (BOQ र दररेट)", "BOQ र दररेट"],
  ["Quantity Estimate (परिमाण अनुमान)", "परिमाण अनुमान"], ["Rate Analysis (दर विश्लेषण)", "दर विश्लेषण"],
  ["AoC (लागत सारांश)", "लागत सारांश"], ["Running Bill (रनिङ बिल - IPC)", "रनिङ बिल (IPC)"],
  ["Thekka Bill (ठेक्का बिल / भुक्तानी सारांश)", "ठेक्का बिल"], ["Work Completion (कार्य सम्पन्न प्रमाणपत्र)", "कार्य सम्पन्न प्रमाणपत्र"],
  ["ड्यासबोर्ड (Dashboard)", "ड्यासबोर्ड"],
  ["Estimate / Measurement Sheet (नापी खाता)", "नापी खाता"], ["Detailed Measurement Sheet (नापी खाता)", "विस्तृत नापी खाता"],
  ["Abstract of Cost (AOC) — लागत सारांश", "लागत सारांश (AOC)"],
  ["BOQ र दररेट (Bill of Quantities & Rates)", "BOQ र दररेट"],
  ["रनिङ र ठेक्का बिल (Running & Thekka Bill — IPC)", "रनिङ बिल (IPC)"],
  ["कार्य सम्पन्न र सारांश (Work Completion & Summary)", "कार्य सम्पन्न र सारांश"],
  ["अन्तिम बिल विवरण (Final Bill Statement)", "अन्तिम बिल विवरण"],
  ["प्रगति फोटोहरू (Progress Photos)", "प्रगति फोटोहरू"],
  ["योजना विवरण (Project Detail)", "योजना विवरण"],
  ["लागत अनुमान (Cost Estimate & AOC)", "लागत अनुमान"],
  ["Cost Estimate & Abstract of Cost", "लागत अनुमान तथा लागत सारांश"],
  ["Itemized Cost Estimate", "आइटम अनुसार लागत अनुमान"],
  ["Summary of Cost", "लागत सारांश"], ["Funding Breakdown", "कोष विभाजन"],
  ["कोष विभाजन (Funding Breakdown)", "कोष विभाजन"], ["लागत सारांश (Summary of Cost)", "लागत सारांश"],
  ["Direct Civil Cost", "प्रत्यक्ष निर्माण लागत"], ["Total Estimated / Contract Cost", "कुल अनुमानित / सम्झौता लागत"],
  ["Gross IPC Work Done", "कुल IPC कार्य सम्पन्न"], ["Net Payable to Contractor", "निर्माण व्यवसायीलाई खुद भुक्तानी"],
  ["Retention Money", "धरौटी रकम"], ["Advance Tax (TDS)", "अग्रिम आयकर (TDS)"],
  ["Mobilization Advance Recovery", "पेश्की फर्छ्यौट"],
  ["Name of Contractor / Construction Firm", "निर्माण व्यवसायी / निर्माण कम्पनीको नाम"],
  ["Contract / Agreement No.", "सम्झौता नं."], ["Agreement Amount", "सम्झौता रकम"],
  ["Intended Completion Date", "सम्पन्न गर्नुपर्ने मिति"], ["Performance Bond / Insurance Info", "जमानत / बीमा विवरण"],
  ["User Committee Name", "उपभोक्ता समितिको नाम"], ["Chairperson / Treasurer Name", "अध्यक्ष / कोषाध्यक्षको नाम"],
  /* ---- Executive Dashboard / Sidebar / Project List (complete entries —
     no partial "Project" -> mixed-phrase replacements) ---- */
  ["Project Management System", "आयोजना व्यवस्थापन प्रणाली"],
  ["Executive Dashboard", "कार्यकारी ड्यासबोर्ड"],
  ["Project List", "योजना सूची"],
  ["Project Workspace (9 Tabs)", "योजना कार्यक्षेत्र (९ ट्याब)"],
  ["Project Workspace (9 tabs)", "योजना कार्यक्षेत्र (९ ट्याब)"],
  ["Rates & Norms", "दररेट र नर्म्स"],
  ["Users", "प्रयोगकर्ताहरू"],
  ["Settings", "सेटिङ"],
  ["Total Projects", "कुल योजनाहरू"],
  ["Add New Project", "नयाँ योजना थप्नुहोस्"],
  ["Projects by Ward", "वडा अनुसार योजनाहरू"],
  ["Recent Projects", "हालका आयोजनाहरू"],
  ["Search projects…", "योजना खोज्नुहोस्..."],
  ["Search projects...", "योजना खोज्नुहोस्..."],
  ["Project Name", "योजनाको नाम"],
  ["Draft (Sub-Engineer)", "मस्यौदा (सब-इन्जिनियर)"],
  ["Submitted to Engineer", "इन्जिनियर समक्ष पेश"],
  ["Sent to CAO", "प्र.प्र.अ. (CAO) समक्ष पेश"],
  ["Checked by Engineer (Sent to CAO)", "प्र.प्र.अ. (CAO) समक्ष पेश"],
  ["Approved by CAO", "प्र.प्र.अ. (CAO) बाट स्वीकृत"],
  ["Ward No. 1", "वडा नं. १"], ["Ward No. 2", "वडा नं. २"], ["Ward No. 3", "वडा नं. ३"],
  ["Ward No. 4", "वडा नं. ४"], ["Ward No. 5", "वडा नं. ५"], ["Ward No. 6", "वडा नं. ६"],
  ["Ward No. 7", "वडा नं. ७"],
  ["Unassigned / वडा नतोकिएको", "वडा नतोकिएको"],
];

const extraEnglish: Record<string,string> = {
  "लागत अनुमान तथा सामग्री विश्लेषण प्रणाली": "Cost Estimate & Resource Analysis System",
  "कार्यपालिकाको कार्यालय": "Office of the Municipal Executive",
  "सेटिङ र ज्याला दर": "Project & Labour Settings", "Excel अपलोड": "Upload Excel BOQ", "Excel / CSV डाउनलोड": "Export CSV", "प्रिन्ट / PDF": "Print / Save PDF", "नमूना डाटा": "Load Sample", "सबै हटाउनुहोस्": "Clear All",
  "१. परिमाण प्रविष्टि (BOQ)": "1. BOQ & Measurement Entry", "२. सामग्री र जनशक्ति": "2. Material & Manpower Breakdown", "३. कुल लागत प्रतिवेदन र दररेट": "3. Cost Report, Rates & Norms",
  "कुल निर्माण सामग्री खर्च": "Total Material Cost", "कुल जनशक्ति ज्याला खर्च": "Total Labour Cost", "कुल मेसिनरी भाडा खर्च": "Total Equipment Cost", "कुल जम्मा लागत (भ्याट सहित)": "Grand Total (incl. VAT)",
  "सबै": "All", "भवन निर्माण": "Building Works", "सडक तथा संरक्षण": "Road & Protection", "क्र.सं.": "S.N.", "नर्म्स नं. र कामको विवरण": "Norms & Description", "क्षेत्र": "Category", "एकाइ": "Unit", "परिमाण": "Quantity", "प्रति एकाइ दर (रु.)": "Unit Rate (NRs.)", "जम्मा रकम (रु.)": "Total Amount (NRs.)",
  "सिमेन्ट (OPC)": "OPC Cement", "खस्रो बालुवा": "Coarse Sand", "मसिनो बालुवा": "Fine Sand", "गोलो गिट्टी ४० मि.मि.": "Round Aggregate 40mm", "गोलो गिट्टी २० मि.मि.": "Round Aggregate 20mm", "गोलो गिट्टी १० मि.मि.": "Round Aggregate 10mm", "क्रसर गिट्टी ४० मि.मि.": "Broken Aggregate 40mm", "क्रसर гिट्टी २० मि.मि.": "Broken Aggregate 20mm", "क्रसर गिट्टी १० मि.मि.": "Broken Aggregate 10mm", "खोलाको बोल्डर ढुङ्गा": "River Boulder Stone", "खानीको ढुङ्गा": "Quarry Rubble Stone", "फलामे छड / डण्डी": "HYSD Rebar Steel", "बाइन्डिङ तार": "Binding Wire", "दक्ष कामदार": "Skilled Labour", "अर्धदक्ष कामदार": "Semi-Skilled Labour", "अदक्ष कामदार (ज्यामी)": "Unskilled Labour (Helper)",
  "आयोजनाको नाम": "Project Name", "ठेगाना / स्थान": "Location", "आर्थिक वर्ष": "Fiscal Year", "तयार गर्ने (प्राविधिक)": "Prepared By (Technical Staff)", "मुख्य दररेट तालिका तथा नर्म्स तालिका": "Master Rates & Norms Database", "मुख्य दररेट तथा नर्म्स तालिका": "Master Rates & Norms Database", "नर्म्स परिमार्जन / सम्पादन": "Edit Norms Coefficients", "नर्म्स गुणांक सम्पादन": "Edit Norms Coefficients", "गणना गरिएको एकाइ दर (रु.)": "Calculated Unit Rate (NRs.)", "स्रोत सारांश (सामग्री, जनशक्ति, मेसिनरी)": "Resource Summary (Materials, Labour, Equipment)", "ग्याबियन जाली बक्स (3x1x1m)": "Gabion Box (3x1x1m)", "ग्याबियन जाली बक्स (2x1x1m)": "Gabion Box (2x1x1m)", "ग्याबियन जाली बक्स (1.5x1x1m)": "Gabion Box (1.5x1x1m)", "जियोटेक्सटाइल कपडा": "Geotextile Filter", "सब-बेस ग्राभेल": "Sub-base Gravel", "सब-ग्रेड माटो": "Capping Soil", "पानी": "Water",
  /* Execution-Mode pure English: collapse mixed bilingual labels to clean English */
  "योजना विवरण": "Project Details", "परिमाण अनुमान": "Quantity Estimate", "दर विश्लेषण": "Rate Analysis",
  "रनिङ बिल": "Running Bill", "कार्य सम्पन्न": "Work Completion", "ठेक्का बिल": "Thekka Bill",
  "BOQ र दररेट": "BOQ & Rates", "लागत सारांश": "AoC", "ड्यासबोर्ड": "Dashboard",
  "नापी खाता": "Estimate / Measurement Sheet", "विस्तृत नापी खाता": "Detailed Measurement Sheet",
  "लागत सारांश (AOC)": "Abstract of Cost (AOC)", "रनिङ बिल (IPC)": "Running Bill (IPC)",
  "कार्य सम्पन्न र सारांश": "Work Completion & Summary", "अन्तिम बिल विवरण": "Final Bill Statement",
  "प्रगति फोटोहरू": "Progress Photos", "लागत अनुमान": "Cost Estimate & Abstract of Cost",
  "लागत अनुमान तथा लागत सारांश": "Cost Estimate & Abstract of Cost",
  "आइटम अनुसार लागत अनुमान": "Itemized Cost Estimate", "कोष विभाजन": "Funding Breakdown",
  "प्रत्यक्ष निर्माण लागत": "Direct Civil Cost", "कुल अनुमानित / सम्झौता लागत": "Total Estimated / Contract Cost",
  "कुल IPC कार्य सम्पन्न": "Gross IPC Work Done", "निर्माण व्यवसायीलाई खुद भुक्तानी": "Net Payable to Contractor",
  "धरौटी रकम": "Retention Money", "अग्रिम आयकर (TDS)": "Advance Tax (TDS)", "पेश्की फर्छ्यौट": "Mobilization Advance Recovery",
  "निर्माण व्यवसायी / निर्माण कम्पनीको नाम": "Name of Contractor / Construction Firm",
  "सम्झौता नं.": "Contract / Agreement No.", "सम्झौता रकम": "Agreement Amount",
  "सम्पन्न गर्नुपर्ने मिति": "Intended Completion Date", "जमानत / बीमा विवरण": "Performance Bond / Insurance Info",
  "उपभोक्ता समितिको नाम": "User Committee Name", "अध्यक्ष / कोषाध्यक्षको नाम": "Chairperson / Treasurer Name",
  /* Executive Dashboard / Sidebar / Project List — clean English labels */
  "आयोजना व्यवस्थापन प्रणाली": "Project Management System",
  "कार्यकारी ड्यासबोर्ड": "Executive Dashboard",
  "योजना सूची": "Project List",
  "योजना कार्यक्षेत्र (९ ट्याब)": "Project Workspace (9 Tabs)",
  "दररेट र नर्म्स": "Rates & Norms",
  "प्रयोगकर्ताहरू": "Users",
  "सेटिङ": "Settings",
  "कुल योजनाहरू": "Total Projects",
  "नयाँ योजना थप्नुहोस्": "Add New Project",
  "वडा अनुसार योजनाहरू": "Projects by Ward",
  "हालका आयोजनाहरू": "Recent Projects",
  "योजना खोज्नुहोस्...": "Search projects...",
  "योजनाको नाम": "Project Name",
  "मस्यौदा (सब-इन्जिनियर)": "Draft (Sub-Engineer)",
  "इन्जिनियर समक्ष पेश": "Submitted to Engineer",
  "प्र.प्र.अ. (CAO) समक्ष पेश": "Sent to CAO",
  "प्र.प्र.अ. (CAO) बाट स्वीकृत": "Approved by CAO",
  "वडा नं. १": "Ward No. 1", "वडा नं. २": "Ward No. 2", "वडा नं. ३": "Ward No. 3",
  "वडा नं. ४": "Ward No. 4", "वडा नं. ५": "Ward No. 5", "वडा नं. ६": "Ward No. 6",
  "वडा नं. ७": "Ward No. 7",
  "वडा नतोकिएको": "Unassigned",
};

export const translations: Record<Language, Record<string,string>> = {
  ne: Object.fromEntries(englishToNepali),
  en: Object.assign(Object.fromEntries(englishToNepali.map(([en])=>[en,en])), extraEnglish),
};

const sourceByNode = new WeakMap<Node,{source:string;rendered:string}>();
const sourceByAttribute = new WeakMap<Element,Map<string,{source:string;rendered:string}>>();
const escapeRegExp=(value:string)=>value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
export function translateText(value:string,language:Language){
  const dictionary=translations[language]??translations.ne;
  const entries=Object.entries(dictionary).filter(([source,target])=>source&&target).sort(([a],[b])=>b.length-a.length);
  const lookup=new Map(entries.map(([source,target])=>[source.toLowerCase(),target] as const));
  const matcher=new RegExp(`(^|[^\\p{L}\\p{N}])(${entries.map(([source])=>escapeRegExp(source)).join("|")})(?=$|[^\\p{L}\\p{N}])`,"giu");
  return String(value??"").replace(matcher,(match,prefix:string,source:string)=>`${prefix}${lookup.get(source.toLowerCase())??match}`);
}
export function translateTextTree(root:ParentNode,language:Language="ne"){
  if(!root)return;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node:Node|null;
  while((node=walker.nextNode())){const current=node.nodeValue;if(current===null)continue;if(node.parentElement?.closest("input,textarea,select"))continue;if(node.parentElement?.closest("[data-no-translate]"))continue;const prior=sourceByNode.get(node);const source=prior&&current===prior.rendered?prior.source:current;const rendered=translateText(source,language);if(current!==rendered)node.nodeValue=rendered;sourceByNode.set(node,{source,rendered});}
  const elements=root instanceof Element?[root,...root.querySelectorAll("*")]:root.querySelectorAll("*");
  elements.forEach(element=>{if(element.closest("[data-no-translate]"))return;["placeholder","title","aria-label"].forEach(attribute=>{const current=element.getAttribute(attribute);if(!current)return;const states=sourceByAttribute.get(element)||new Map<string,{source:string;rendered:string}>();const prior=states.get(attribute);const source=prior&&current===prior.rendered?prior.source:current;const rendered=translateText(source,language);if(current!==rendered)element.setAttribute(attribute,rendered);states.set(attribute,{source,rendered});sourceByAttribute.set(element,states);});});
}
/** Bilingual translation helper: returns the appropriate language variant. */
export function L(nepali: string, english: string, language: Language = "ne") {
  return language === "en" ? english : nepali;
}
export function t(key:string,language:Language){return (translations[language]??translations.ne)[key]??key;}
/** Interface language matching an execution mode: Contract (ठेक्का) → English, User Committee (उपभोक्ता समिति) → Nepali. */
export function languageForExecutionMode(mode:ExecutionMode):Language{
  return EXECUTION_MODE_CONFIG[mode].language;
}

/**
 * Pure-language enforcement for Execution Mode.
 * - contract (en): strip every Nepali parenthetical / Devanagari fragment so
 *   labels read as a clean English NCB/Tender document.
 * - user_committee (ne): strip every English parenthetical so labels read as
 *   clean pure Nepali.
 * Applied to tab labels, ribbon text and print headings at render time.
 */
export function pureLabel(text: string, language: Language): string {
  const s = String(text ?? "");
  if (language === "en") {
    return s
      .replace(/\s*\([^)]*[\u0900-\u097F][^)]*\)/g, "")
      .replace(/[\u0900-\u097F][\u0900-\u097F\s·—–-]*/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }
  return s
    .replace(/\s*\([^)]*[A-Za-z][^)]*\)/g, (m) => (/[\u0900-\u097F]/.test(m) ? m : ""))
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Pure-language execution-mode label for the given interface language. */
export function modeLabel(mode: ExecutionMode, language: Language): string {
  return EXECUTION_MODE_CONFIG[mode].label[language];
}

/** The 9 workspace tab labels in the pure language of the execution mode. */
export function workspaceTabLabels(mode: ExecutionMode): Record<string, string> {
  if (!EXECUTION_MODE_CONFIG[mode].isUserCommittee) {
    return {
      dashboard: "Dashboard",
      detail: "1. Project Details",
      boq: "2. BOQ & Rates",
      estimate: "3. Quantity Estimate",
      resources: "4. Rate Analysis",
      aoc: "5. AoC",
      runningbill: "6. Running Bill",
      thekkabill: "7. Thekka Bill",
      completion: "8. Work Completion",
    };
  }
  return {
    dashboard: "ड्यासबोर्ड",
    detail: "१. योजना विवरण",
    boq: "२. BOQ र दररेट",
    estimate: "३. परिमाण अनुमान",
    resources: "४. दर विश्लेषण",
    aoc: "५. लागत सारांश",
    runningbill: "६. रनिङ बिल",
    thekkabill: "७. उपभोक्ता समिति बिल",
    completion: "८. कार्य सम्पन्न",
  };
}
export default translateTextTree;
