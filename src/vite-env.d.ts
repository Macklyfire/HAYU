/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_SUBENG_ID?: string;
  readonly VITE_SUBENG_PASS?: string;
  readonly VITE_ADMIN_ID?: string;
  readonly VITE_ADMIN_PASSWORD?: string;
  readonly VITE_ENG_ID?: string;
  readonly VITE_ENG_PASS?: string;
  readonly VITE_CAO_ID?: string;
  readonly VITE_CAO_PASS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
