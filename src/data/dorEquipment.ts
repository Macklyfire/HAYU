/**
 * Department of Roads (DoR), Nepal — Plant & Machinery Hourly Rate Norms
 * सडक विभाग — प्लान्ट तथा मेसिनरी घण्टा दर नर्म्स
 *
 * All 48 official DoR norms (SN 1–48) with the official calculation formula
 * (Page 2 Note). District rates (diesel, heating oil, electricity, crew
 * daily rates) are supplied by the user at calculation time.
 *
 * Formula:
 *   crewHourlyRate     = (30 × skilledCrewDailyRate) / (8 × 26)
 *   assistantHourlyRate= (30 × unskilledAssistantDailyRate) / (8 × 26)
 *   fuelCost           = fuelLph × dieselRatePerLiter / 1.13        (VAT removed)
 *   heatingOilCost     = fuelOilHeatingLph × heatingOilRatePerLiter / 1.13
 *   electricityCost    = electricityUnits × electricityRatePerUnit
 *   crewAssistantCost  = crewSkilledHr × crewHourlyRate
 *                      + assistantHelperHr × assistantHourlyRate
 *   operationalCost    = servicing + maintenance + crewAssistant
 *                      + fuel + heatingOil + electricity
 *   totalHourlyRate    = ownershipCost + operationalCost
 */

export interface DorEquipmentNorm {
  sn: number;
  equipment: string;
  equipmentNp: string;
  activity: string;
  ownershipCost: number; // NRs/Hr
  servicingCost: number; // NRs/Hr
  maintenanceCost: number; // NRs/Hr
  fuelLph: number; // Fuel (L/hr)
  electricityUnits: number; // Electricity (Units/hr)
  fuelOilHeatingLph: number; // Fuel Oil Heating (L/hr)
  crewSkilledHr: number; // Crew, hr (Skilled)
  assistantHelperHr: number; // Assistant, hr (Helper/Unskilled)
}

export interface DistrictEquipmentInputs {
  dieselRatePerLiter: number; // NRs/L (with VAT at site; formula divides by 1.13)
  heatingOilRatePerLiter: number; // NRs/L (with VAT at site; formula divides by 1.13)
  electricityRatePerUnit: number; // NRs/Unit
  skilledCrewDailyRate: number; // NRs/Day (District Rate)
  unskilledAssistantDailyRate: number; // NRs/Day (District Rate)
}

export interface CalculatedEquipmentRate {
  crewHourlyRate: number;
  assistantHourlyRate: number;
  fuelCost: number;
  heatingOilCost: number;
  electricityCost: number;
  crewAssistantCost: number;
  operationalCost: number;
  totalHourlyRate: number;
}

/** Official DoR Calculation Formula (Page 2 Note). */
export function calculateDorEquipmentHourlyRate(
  norm: DorEquipmentNorm,
  inputs: DistrictEquipmentInputs,
): CalculatedEquipmentRate {
  const crewHourlyRate = (30 * inputs.skilledCrewDailyRate) / (8 * 26);
  const assistantHourlyRate = (30 * inputs.unskilledAssistantDailyRate) / (8 * 26);

  const fuelCost = (norm.fuelLph * inputs.dieselRatePerLiter) / 1.13;
  const heatingOilCost = (norm.fuelOilHeatingLph * inputs.heatingOilRatePerLiter) / 1.13;
  const electricityCost = norm.electricityUnits * inputs.electricityRatePerUnit;

  const crewAssistantCost =
    norm.crewSkilledHr * crewHourlyRate + norm.assistantHelperHr * assistantHourlyRate;

  const operationalCost =
    norm.servicingCost +
    norm.maintenanceCost +
    crewAssistantCost +
    fuelCost +
    heatingOilCost +
    electricityCost;

  const totalHourlyRate = norm.ownershipCost + operationalCost;

  return {
    crewHourlyRate,
    assistantHourlyRate,
    fuelCost,
    heatingOilCost,
    electricityCost,
    crewAssistantCost,
    operationalCost,
    totalHourlyRate,
  };
}

/** All 48 Official DoR Plant & Machinery Norms. */
export const DOR_EQUIPMENT_NORMS: DorEquipmentNorm[] = [
  { sn: 1, equipment: "Air compressor / compressor with pneumatic breaker", equipmentNp: "एयर कम्प्रेसर (न्युमेटिक ब्रेकर सहित)", activity: "General", ownershipCost: 192, servicingCost: 42, maintenanceCost: 50, fuelLph: 5.73, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 2, equipment: "Asphalt Plant (Batch mix HMP/Drum mix plant/Hot Mix Plant)", equipmentNp: "अस्फाल्ट प्लान्ट (हट मिक्स प्लान्ट)", activity: "Asphalt/DBM Production", ownershipCost: 693, servicingCost: 108, maintenanceCost: 173, fuelLph: 6.91, electricityUnits: 15.0, fuelOilHeatingLph: 200.0, crewSkilledHr: 0.125, assistantHelperHr: 0.25 },
  { sn: 3, equipment: "Batching Plant", equipmentNp: "ब्याचिङ प्लान्ट", activity: "Concrete Production", ownershipCost: 352, servicingCost: 44, maintenanceCost: 88, fuelLph: 6.14, electricityUnits: 25.0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.25 },
  { sn: 4, equipment: "Bentonite pump", equipmentNp: "बेन्टोनाइट पम्प", activity: "Drilled Hole Stabilization", ownershipCost: 26, servicingCost: 3, maintenanceCost: 8, fuelLph: 0, electricityUnits: 2.0, fuelOilHeatingLph: 0, crewSkilledHr: 0, assistantHelperHr: 0 },
  { sn: 5, equipment: "Bitumen boiler", equipmentNp: "बिटुमिन बोइलर", activity: "Bitumen Heating", ownershipCost: 40, servicingCost: 3, maintenanceCost: 8, fuelLph: 1.96, electricityUnits: 0, fuelOilHeatingLph: 5.0, crewSkilledHr: 0, assistantHelperHr: 0 },
  { sn: 6, equipment: "Bitumen pressure distributor/Bitumen Distributor/Bitumen Sprayer", equipmentNp: "बिटुमिन प्रेसर डिस्ट्रिब्युटर / स्प्रेयर", activity: "Bitumen Spray", ownershipCost: 443, servicingCost: 63, maintenanceCost: 176, fuelLph: 10.24, electricityUnits: 0, fuelOilHeatingLph: 3.0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 7, equipment: "Chip spreader", equipmentNp: "चिप स्प्रेडर", activity: "Surface Dressing/Chips Seal/Otta Seal", ownershipCost: 196, servicingCost: 30, maintenanceCost: 64, fuelLph: 7.06, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 8, equipment: "Cold mix plant", equipmentNp: "कोल्ड मिक्स प्लान्ट", activity: "Cold Mix Asphalt/Premix", ownershipCost: 375, servicingCost: 50, maintenanceCost: 75, fuelLph: 3.89, electricityUnits: 20.0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 9, equipment: "Concrete Pump", equipmentNp: "कङ्क्रिट पम्प", activity: "Concreting", ownershipCost: 80, servicingCost: 5, maintenanceCost: 10, fuelLph: 3.06, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 10, equipment: "Crane", equipmentNp: "क्रेन", activity: "Lifting", ownershipCost: 820, servicingCost: 145, maintenanceCost: 338, fuelLph: 10.13, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 11, equipment: "Crane (3 T)", equipmentNp: "क्रेन (३ टन)", activity: "Lifting", ownershipCost: 599, servicingCost: 106, maintenanceCost: 170, fuelLph: 6.75, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 12, equipment: "Crane 15 t capacity", equipmentNp: "क्रेन (१५ टन क्षमता)", activity: "Lifting", ownershipCost: 1147, servicingCost: 163, maintenanceCost: 431, fuelLph: 14.63, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 13, equipment: "Crane with grab bucket/dredger crane", equipmentNp: "ग्र्याब बकेट सहितको क्रेन / ड्रेजर क्रेन", activity: "Dredging", ownershipCost: 1000, servicingCost: 120, maintenanceCost: 200, fuelLph: 8.96, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 14, equipment: "Dozer", equipmentNp: "डोजर", activity: "Earthwork", ownershipCost: 1300, servicingCost: 330, maintenanceCost: 550, fuelLph: 14.14, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 15, equipment: "Drilling machine with bit and accessories", equipmentNp: "ड्रिलिङ मेसिन (बिट र एसेसरिज सहित)", activity: "Earth Hole Drilling", ownershipCost: 126, servicingCost: 24, maintenanceCost: 36, fuelLph: 1.3, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 16, equipment: "Electric generator", equipmentNp: "इलेक्ट्रिक जेनेरेटर", activity: "Electricity", ownershipCost: 77, servicingCost: 10, maintenanceCost: 17, fuelLph: 4.54, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 17, equipment: "Electric hand driller (HDEP work)", equipmentNp: "इलेक्ट्रिक ह्यान्ड ड्रिलर (HDPE कार्य)", activity: "Hole Drilling", ownershipCost: 105, servicingCost: 0, maintenanceCost: 10, fuelLph: 0, electricityUnits: 1.0, fuelOilHeatingLph: 0, crewSkilledHr: 0, assistantHelperHr: 0 },
  { sn: 18, equipment: "Electric heating plate", equipmentNp: "इलेक्ट्रिक हिटिङ प्लेट", activity: "Connection work", ownershipCost: 63, servicingCost: 6, maintenanceCost: 12, fuelLph: 0, electricityUnits: 1.0, fuelOilHeatingLph: 0, crewSkilledHr: 0, assistantHelperHr: 0 },
  { sn: 19, equipment: "Emulsion pressure distributor", equipmentNp: "इमल्सन प्रेसर डिस्ट्रिब्युटर", activity: "Emulsion distribution", ownershipCost: 46, servicingCost: 4, maintenanceCost: 8, fuelLph: 1.15, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 20, equipment: "Excavator", equipmentNp: "एक्स्काभेटर", activity: "Excavation/Earthwork", ownershipCost: 620, servicingCost: 165, maintenanceCost: 275, fuelLph: 14.4, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 21, equipment: "Grout Injection Equipment", equipmentNp: "ग्राउट इन्जेक्सन उपकरण", activity: "Crack Repair", ownershipCost: 68, servicingCost: 12, maintenanceCost: 24, fuelLph: 0, electricityUnits: 1.0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 22, equipment: "Grouting pump with agitator", equipmentNp: "एजिटेटर सहितको ग्राउटिङ पम्प", activity: "PSC Bridge construction related", ownershipCost: 147, servicingCost: 28, maintenanceCost: 56, fuelLph: 0, electricityUnits: 2.0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 23, equipment: "Hacking Machine", equipmentNp: "ह्याकिङ मेसिन", activity: "Jacketing purpose", ownershipCost: 42, servicingCost: 8, maintenanceCost: 16, fuelLph: 1.3, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 24, equipment: "Hydraulic Jack (40 tonne capacity)", equipmentNp: "हाइड्रोलिक ज्याक (४० टन क्षमता)", activity: "Bearing Installation/Repair", ownershipCost: 105, servicingCost: 20, maintenanceCost: 40, fuelLph: 0, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0, assistantHelperHr: 0 },
  { sn: 25, equipment: "Hydraulic Jack (required capacity normally 200 tonne)", equipmentNp: "हाइड्रोलिक ज्याक (२०० टन क्षमता)", activity: "Bearing Installation/Repair", ownershipCost: 256, servicingCost: 33, maintenanceCost: 56, fuelLph: 0, electricityUnits: 5.0, fuelOilHeatingLph: 0, crewSkilledHr: 0, assistantHelperHr: 0 },
  { sn: 26, equipment: "Jack hammer / Rock drill / Portable rock driller", equipmentNp: "ज्याक ह्यामर / रक ड्रिल", activity: "Earthwork", ownershipCost: 22, servicingCost: 3, maintenanceCost: 5, fuelLph: 1.62, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0, assistantHelperHr: 0 },
  { sn: 27, equipment: "Loader", equipmentNp: "लोडर", activity: "Material Loading", ownershipCost: 543, servicingCost: 136, maintenanceCost: 227, fuelLph: 9.79, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 28, equipment: "Mastic cooker", equipmentNp: "मास्टिक कुकर", activity: "Mastic Asphalt Production", ownershipCost: 69, servicingCost: 5, maintenanceCost: 16, fuelLph: 0, electricityUnits: 1.0, fuelOilHeatingLph: 2.88, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 29, equipment: "Mixture machine/Concrete Mixture Machine", equipmentNp: "मिक्स्चर मेसिन (कङ्क्रिट मिक्सर)", activity: "Concrete Production", ownershipCost: 31, servicingCost: 3, maintenanceCost: 11, fuelLph: 1.92, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0, assistantHelperHr: 0 },
  { sn: 30, equipment: "Mobile slurry seal equipment", equipmentNp: "मोबाइल स्लरी सिल उपकरण", activity: "Maintenance", ownershipCost: 211, servicingCost: 32, maintenanceCost: 86, fuelLph: 6.07, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 31, equipment: "Motor grader", equipmentNp: "मोटर ग्रेडर", activity: "Laying", ownershipCost: 1016, servicingCost: 256, maintenanceCost: 351, fuelLph: 8.67, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 32, equipment: "Paver finisher", equipmentNp: "पेभर फिनिसर", activity: "Asphalt", ownershipCost: 775, servicingCost: 119, maintenanceCost: 298, fuelLph: 6.94, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 33, equipment: "Piling rig (with all accessories)", equipmentNp: "पाइलिङ रिग (सबै एसेसरिज सहित)", activity: "Pile Construction upto 1.2m", ownershipCost: 1600, servicingCost: 267, maintenanceCost: 267, fuelLph: 7.84, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 34, equipment: "Plate compactor/power rammer", equipmentNp: "प्लेट कम्प्याक्टर / पावर र्‍यामर", activity: "Light Compaction", ownershipCost: 54, servicingCost: 9, maintenanceCost: 19, fuelLph: 1.46, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 35, equipment: "Pneumatic roller/Pneumatic tired roller", equipmentNp: "न्युमेटिक टायर रोलर", activity: "Compaction", ownershipCost: 539, servicingCost: 57, maintenanceCost: 296, fuelLph: 8.19, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 36, equipment: "Premix Mixer", equipmentNp: "प्रिमिक्स मिक्सर", activity: "Premix Production", ownershipCost: 115, servicingCost: 25, maintenanceCost: 25, fuelLph: 4.25, electricityUnits: 0, fuelOilHeatingLph: 20.0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 37, equipment: "Road marking machine", equipmentNp: "रोड मार्किङ मेसिन", activity: "Thermoplastic Painting", ownershipCost: 92, servicingCost: 8, maintenanceCost: 21, fuelLph: 1.3, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0, assistantHelperHr: 0 },
  { sn: 38, equipment: "Road sweeper/Mechanical broom", equipmentNp: "रोड स्विपर / मेकानिकल ब्रुम", activity: "Sweeping", ownershipCost: 297, servicingCost: 34, maintenanceCost: 68, fuelLph: 6.4, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 39, equipment: "Screw Jack", equipmentNp: "स्क्रु ज्याक", activity: "Pipe Connection", ownershipCost: 53, servicingCost: 0, maintenanceCost: 0, fuelLph: 0, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0, assistantHelperHr: 0 },
  { sn: 40, equipment: "Smooth wheeled roller/Smooth 3 wheeled steel roller", equipmentNp: "स्मुथ ३-ह्विल्ड स्टिल रोलर", activity: "Compaction", ownershipCost: 173, servicingCost: 13, maintenanceCost: 40, fuelLph: 5.4, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 41, equipment: "Stressing jack with pump", equipmentNp: "पम्प सहितको स्ट्रेसिङ ज्याक", activity: "Prestressing", ownershipCost: 104, servicingCost: 8, maintenanceCost: 20, fuelLph: 0, electricityUnits: 1.0, fuelOilHeatingLph: 0, crewSkilledHr: 0, assistantHelperHr: 0 },
  { sn: 42, equipment: "Tipper", equipmentNp: "टिपर", activity: "Transportation/Carry", ownershipCost: 148, servicingCost: 23, maintenanceCost: 55, fuelLph: 6.76, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 43, equipment: "Tractor with ripper attachment/Tractor Trolly", equipmentNp: "ट्र्याक्टर (रिपर / ट्रली सहित)", activity: "Ripping/Carry", ownershipCost: 83, servicingCost: 13, maintenanceCost: 33, fuelLph: 4.5, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 44, equipment: "Truck flat body/Trailer", equipmentNp: "फ्ल्याट बडी ट्रक / ट्रेलर", activity: "Carry", ownershipCost: 532, servicingCost: 37, maintenanceCost: 153, fuelLph: 10.8, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 45, equipment: "Vibratory roller", equipmentNp: "भाइब्रेटरी रोलर", activity: "Compaction", ownershipCost: 461, servicingCost: 66, maintenanceCost: 159, fuelLph: 7.28, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 46, equipment: "Water Tanker", equipmentNp: "वाटर ट्याङ्कर", activity: "Watering", ownershipCost: 270, servicingCost: 38, maintenanceCost: 110, fuelLph: 4.32, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0 },
  { sn: 47, equipment: "Wet mix plant", equipmentNp: "वेट मिक्स प्लान्ट", activity: "Base Production", ownershipCost: 433, servicingCost: 67, maintenanceCost: 100, fuelLph: 0, electricityUnits: 30.0, fuelOilHeatingLph: 0, crewSkilledHr: 0.125, assistantHelperHr: 0.125 },
  { sn: 48, equipment: "Cutter (Bitumen Pavement/RCC Cutter)", equipmentNp: "कटर (बिटुमिन / RCC कटर)", activity: "Cutting", ownershipCost: 168, servicingCost: 8, maintenanceCost: 12, fuelLph: 1.22, electricityUnits: 0, fuelOilHeatingLph: 0, crewSkilledHr: 0, assistantHelperHr: 0 },
];

/**
 * Maps a DoR norm to the estimator's existing equipment resource key, where
 * an equivalent exists. Used by "Apply to Master Rates" so the calculated
 * hourly rate lands in the same key the norms already reference.
 */
export const DOR_NORM_TO_RESOURCE_KEY: Record<number, string> = {
  14: "dozer_hr",
  16: "generator_hr",
  18: "heating_plate_hr",
  20: "excavator_hr",
  27: "loader_hr",
  29: "mixer_hr",
  31: "grader_hr",
  39: "screw_jack_hr",
  42: "tipper_hr",
  43: "tractor_hr",
  45: "roller_hr",
};

/** Default district inputs (editable in the calculator). */
export const DEFAULT_DISTRICT_INPUTS: DistrictEquipmentInputs = {
  dieselRatePerLiter: 180,
  heatingOilRatePerLiter: 180,
  electricityRatePerUnit: 12,
  skilledCrewDailyRate: 1272,
  unskilledAssistantDailyRate: 924,
};

/**
 * Coerce any persisted value (master_settings JSONB, localStorage, backup)
 * into a complete DistrictEquipmentInputs. Missing/invalid fields fall back
 * to DEFAULT_DISTRICT_INPUTS — never NaN, never null.
 */
export const normalizeDistrictEquipmentInputs = (v: unknown): DistrictEquipmentInputs => {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const num = (x: unknown, fallback: number): number => {
    const n = Number(x);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  return {
    dieselRatePerLiter: num(o.dieselRatePerLiter, DEFAULT_DISTRICT_INPUTS.dieselRatePerLiter),
    heatingOilRatePerLiter: num(o.heatingOilRatePerLiter, DEFAULT_DISTRICT_INPUTS.heatingOilRatePerLiter),
    electricityRatePerUnit: num(o.electricityRatePerUnit, DEFAULT_DISTRICT_INPUTS.electricityRatePerUnit),
    skilledCrewDailyRate: num(o.skilledCrewDailyRate, DEFAULT_DISTRICT_INPUTS.skilledCrewDailyRate),
    unskilledAssistantDailyRate: num(o.unskilledAssistantDailyRate, DEFAULT_DISTRICT_INPUTS.unskilledAssistantDailyRate),
  };
};
