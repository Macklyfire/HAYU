export type NormAuthority = 'DOR' | 'DUDBC' | 'DWRI' | 'CUSTOM';

export type NormCategory =
  | 'Earthwork'
  | 'Concrete'
  | 'Masonry'
  | 'Reinforcement'
  | 'Pavement & Road'
  | 'Gabion & River Training'
  | 'Canal & Irrigation'
  | 'Plaster & Finishing'
  | 'Pipe & Plumbing';

export interface NormResourceItem {
  resourceCode: string;
  nameEn: string;
  nameNp: string;
  category: 'manpower' | 'material' | 'equipment';
  unit: string;
  coefficient: number;
  isVatable: boolean;
  dorEquipmentSn?: number;
}

export interface UnifiedNormItem {
  id: string;
  authority: NormAuthority;
  normRefCode: string;
  category: NormCategory;
  descriptionEn: string;
  descriptionNp: string;
  baseQuantity: number;
  outputUnit: string;
  toolsAndPlantsPct?: number;
  resources: NormResourceItem[];
}
