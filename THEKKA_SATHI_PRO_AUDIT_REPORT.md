# Thekka Sathi Pro — पूर्ण वास्तुकला ऑडिट रिपोर्ट (Read-Only)

**परियोजना:** Macklyfire/HAYU  
**मोड्युल:** `src/thekka-sathi/`  
**मोड:** STRICTLY READ-ONLY — कुनै फाइल संशोधित गरिएको छैन  

---

## A. सत्यापित मोड्युल वास्तुकला (Verified Module Architecture)

### 1. मुख्य प्रवेश बिन्दु (Entry Points)

| फाइल | कम्पोनेन्ट/फन्क्शन | प्रमाण | भूमिका |
|-------|-------------------|--------|--------|
| `ThekkaSathi.tsx` | `ThekkaSathi()` (default export) | `export default function ThekkaSathi()` | राउट `/thekka-sathi` को लागि मुख्य प्रवेश; PWA इनिसियलाइज, `?verify=` परमिटर ह्यान्डल, `VerifyView` वा `Main` रेन्डर |
| `Main.tsx` | `ThekkaSathiMain()` (default export) | `export default function ThekkaSathiMain()` | पूर्ण कार्यक्षेत्र (Workspace) कम्पोनेन्ट — सबै ट्याब, टेण्डर सूची, प्रोफाइल, भल्ट, सिङ्क, प्रिन्ट/एक्सपोर्ट |

### 2. कार्यक्षेत्र आर्किटेक्चर (Workspace Architecture)

**ThekkaSathiMain → ContractorWorkspace** (Main.tsx, लाइन ८७–१३००+):
- **State Management:** ४०+ `useState` + १५+ `useRef` (कोई बाह्य स्टेट लाइब्रेरी छैन — शुद्ध React)
- **Persistence Layer:** `localStorage` (scope-aware via `browserStorage.ts`) + Supabase (authenticated users)
- **Sync Engine:** `offlineSync.ts` → `createSyncQueue()` (IndexedDB-स्तरीय queue, `localStorage`-backed)
- **Tab System:** ९ Pro ट्याब (`WORKSPACE_TABS` — `ProSidebar.tsx` मा परिभाषित):
  1. `dashboard` — कार्यकारी ड्यासबोर्ड (`ProDashboard.tsx`)
  2. `vault` — फर्म प्रोफाइल र ३-चरण भल्ट (`ProVault.tsx`)
  3. `letterhead` — टेण्डर र लेटरहेड सेटअप (`TabsLetterhead.tsx`)
  4. `forms` — Section IV फारमहरू (`TabsForms.tsx`)
  5. `evaluation` — EQC & JV Solver (`TabsEvaluation.tsx`)
  6. `egp-checklist` — e-GP अडिट चेकलिस्ट (`TabsEgpChecklist.tsx`)
  7. `nepali-applications` — नेपाली निवेदन (`TabsNepaliApplications.tsx`)
  8. `live-egp` — Live e-GP टेण्डरहरू (`TabsLiveEgp.tsx`)
  9. `print-export` — प्रिन्ट र एक्सपोर्ट (`ProPrintExport.tsx`)
  10. `checklist` — अन्तिम जाँचसूची (`TabsChecklist.tsx`)

### 3. डेटा मोडल (Core Data Models)

| टाइप | परिभाषित फाइल | मुख्य फिल्डहरू |
|------|----------------|----------------|
| `ContractorProfile` | `proTypes.ts` (लाइन ६४–१३०) | `id`, `userId`, `email`, `firmNameEn/Np`, `panVatNo`, `registrationNo`, `license*`, `tax*`, `audit*`, `companyRegDoc`, `vatPanDoc`, `signatoryDoc`, `logoDoc`, `signatureDoc`, `stampDoc`, `letterpadDoc`, `personnel[]`, `equipment[]`, `plan`, `subscriptionStatus`, `subscriptionExpiresAt`, `isApproved`, `isActive`, `yearOfConstitution`, `employerSsfNo` |
| `TenderRecord` | `proTypes.ts` (लाइन १३२–१७५) | `id`, `profileId`, `userId`, `contractId`, `projectName`, `employerName`, `estimatedCost`, `procurementTier`, `biddingMode`, `settings` (EqcSettings), `bidForm`, `priceAdj`, `boqRows[]`, `commissions[]`, `bankGuarantee`, `declaration`, `siteData`, `personnel[]`, `equipment[]`, `perDetails`, `equDetails`, `egp`, `bidSecurityRate`, `letterheadMode`, `printMode`, `includeFullEqc?`, `showVerifyQr?`, `submissionDeadline`, `status`, `quotedAmount`, `resultNote` |
| `TrackedTender` | `trackedTenders.ts` (लाइन २५–४०) | `id`, `profileId`, `userId`, `contractId`, `projectTitle`, `procuringEntity`, `procurementType`, `submissionDeadline`, `status` (`preparing` | `bid_security_ready` | `jv_agreement_done` | `submitted`), `notes` |
| `PartnerEqc` | `types.ts` (लाइन ५०–६०) | `id`, `name`, `share`, `fin1[]`, `fin2[]`, `fin3`, `fin5[]`, `exp[]`, `running[]`, `lit[]`, `aOverride` |
| `VaultDoc` | `docStore.ts` (लाइन २५–३५) | `path`, `fileName`, `mimeType`, `sizeBytes`, `uploadedAt`, `dataUrl?`, `source: "storage" \| "local"` |

---

## B. निर्भरता नक्सा (Dependency Map)

### 1. आन्तरिक मोड्युल निर्भरता (Intra-Module Only — **ZERO Cross-Module Imports** ✅)

```mermaid
ThekkaSathi.tsx
  → Main.tsx
      → proStore.ts (loadLocalProfile, saveLocalProfile, loadLocalPartners, saveLocalPartners, loadLocalTenders, saveLocalTenders, fetchProfileByUser, fetchPartners, fetchTenders, upsertProfile, syncPartners, upsertTender, deleteTenderRemote, blankTender, defaultProfileFor, profileToRow)
      → docStore.ts (uploadLogo, uploadSignature, uploadStamp, uploadLetterpad, compressImageForUpload, VaultDoc, DOC_BUCKET)
      → offlineSync.ts (createSyncQueue)
      → trackedTenders.ts (TrackedTender type only)
      → proTypes.ts (types, planStatus, vaultDocBlockers, profileToContractor, contractorToProfilePatch, createBidReference)
      → browserStorage.ts (accountScope, DEMO_SCOPE, removeUnscopedData, scopedKey, clearAccountScopeData)
      → state.ts (constants, DEFAULT_*, TIER_LABELS, TIER_DEFAULTS, migrateLegacyToPartners, removeWhiteBackground)
      → types.ts (PartnerEqc, EqcSettings, PriceAdjData, parseMoney, fmt, blankPartner, DEFAULT_EQC_SETTINGS, DEFAULT_PRICE_ADJ, CUTOFF_DATE)
      → calc.ts (calcBidSecurity, calcPerformanceSecurity, calcCombined)
      → egp.ts (buildEgpItems, EgpChecklistData, EgpBuildInput, EgpBuildResult)
      → verify.ts (createBidReference)
      → printForms.tsx (renderAllPrintPages, PrintCtx)
      → excel.ts (exportThekkaExcel)
      → i18n.tsx (LangProvider, UiLang)
      → ProAuth.tsx (ProAuthGate, getVerifiedContractorSession)
      → ProDashboard.tsx
      → ProVault.tsx
      → ProAdmin.tsx (ProAdminDrawer)
      → ProSidebar.tsx
      → ProTopHeader.tsx
      → ProPrintExport.tsx
      → Tabs*.tsx (9 tab components)
      → VaultDocUpload.tsx
      → VerdictBanner.tsx
      → QrCodeSvg.tsx
      → SystemHealthCard.tsx
      → DailyCronCard.tsx
      → ExpiryAlertStrip.tsx
      → PwaInstallButton.tsx
      → pwa.ts (useThekkaPwa)
```

### 2. साझा लाइब्रेरी आयात (Shared Library Imports — **Allowed** ✅)

| आयात पथ | प्रयोग | फाइलहरू |
|-----------|--------|---------|
| `@/integrations/supabase/client` | `supabase` क्लाइन्ट (auth, storage, database) | `Main.tsx`, `proStore.ts`, `docStore.ts`, `trackedTenders.ts`, `offlineSync.ts`, `ProAuth.tsx` |
| `@/components/ui/*` | shadcn/ui कम्पोनेन्टहरू (Button, Input, Dialog, Card, Badge, Toaster, etc.) | सबै UI कम्पोनेन्टहरू |
| `@/lib/utils` | `cn()` (className merger) | `Main.tsx`, `ProDashboard.tsx`, `ProSidebar.tsx`, etc. |
| `@/lib/format` | `formatNum` | `ProDashboard.tsx` |

### 3. बाह्य निर्भरता (External Dependencies)

| पैकेज | प्रयोग | भर्सन (package.json मा) |
|--------|--------|------------------------|
| `react`, `react-dom` | Core UI | 18.x |
| `react-router-dom` | Routing (`useLocation`, `useNavigate`) | 6.x |
| `supabase-js` (`@supabase/supabase-js`) | Auth, Database, Storage | 2.x |
| `sonner` | Toast notifications | 1.x |
| `lucide-react` | Icons | 0.x |
| `jszip` | Document Pack ZIP export | 3.x |
| `date-fns` | Date utilities (limited) | 3.x |

**कोई अनावश्यक/अप्रयुक्त निर्भरता फेला परेन** — सबै आयात प्रयोगमा छन्।

---

## C. Supabase इन्टीग्रेशन नक्सा (Supabase Integration Map)

### 1. डेटाबेस टेबलहरू (Tables Used)

| टेबल | RLS Policy | प्रयोग | फाइलहरू |
|-------|------------|--------|---------|
| `contractor_profiles` | Owner-only (`user_id` = `auth.uid()`) | फर्म प्रोफाइल, भल्ट डेटा, प्लान/सब्सक्रिप्सन | `proStore.ts` (fetchProfileByUser, fetchAllProfiles, upsertProfile, profileToRow, rowToProfile) |
| `contractor_partners` | Owner-only (`user_id` = `auth.uid()`) | JV पार्टनर EQC डेटा | `proStore.ts` (fetchPartners, syncPartners, partnerToRow, rowToPartner) |
| `contractor_tenders` | Owner-only (`user_id` = `auth.uid()`) | पूर्ण टेण्डर कार्यक्षेत्र डेटा | `proStore.ts` (fetchTenders, upsertTender, deleteTender, tenderToRow, rowToTender) |
| `tracked_tenders` | Owner-only (`user_id` = `auth.uid()`) | Live e-GP ट्र्याक टेण्डरहरू (Bid Tracker) | `trackedTenders.ts` (fetchTrackedTenders, upsertTrackedTender, deleteTrackedTenderRemote, trackedToRow, rowToTracked) |
| `user_profiles` | Admin-readable | Super Admin भूमिका जाँच (`role`, `is_active`) | `ProAuth.tsx` (getVerifiedContractorSession) |

### 2. स्टोरेज बकेट (Storage Buckets)

| बकेट | पथ संरचना | प्रयोग | फाइल |
|-------|-----------|--------|-------|
| `contractor-docs` | `<userId>/<docCategory>_<fiscalYear>_<timestamp>.<ext>` | भल्ट कागजातहरू (logo, signature, stamp, letterpad, licenseRenewalDoc, taxDoc, auditDoc, companyRegDoc, vatPanDoc, signatoryDoc) | `docStore.ts` (uploadVaultDoc, resolveDocUrl, downloadDocumentPack) |

**सुरक्षा विशेषताहरू:**
- `foldername[1] = userId` बाट RLS इनफोर्स गर्दछ (Supabase Storage RLS pattern)
- सबै अपलोड ५ MB माथि मान्य छैन (`MAX_BYTES = 5 * 1024 * 1024`)
- इमेजहरू क्लाइन्ट-साइड कम्प्रेस हुन्छ (maxWidth १४००px, JPEG quality ०.८२) `compressImageForUpload()` बाट
- Base64 `dataUrl` **कभि** डेटाबेसमा पठाइन्छैन — `docForDb()` / `docForDbImage()` ले स्ट्रिप गर्छ (`proStore.ts` लाइन ५५–७५)

### 3. प्रमाणीकरण फ्लो (Auth Flow)

```mermaid
ProAuthGate (ProAuth.tsx)
  → supabase.auth.signInWithPassword / signUp
  → getVerifiedContractorSession()
      → supabase.auth.getUser()
      → user_profiles रोल जाँच (super_admin)
      → fetchProfileByUser(userId) → isApproved जाँच
      → supabase.auth.getSession() मिलान
  → ProSession { userId, email, isDemo, isSuperAdmin } फर्काउँछ
  → Main.tsx मा ContractorWorkspace खोल्छ
```

**Demo Sandbox:** `isDemo: true`, `userId: null` — स्थानीय मात्र (`localStorage` scope `demo:`)

### 4. RLS र सुरक्षा पैटर्नहरू (RLS & Security Patterns)

| पैटर्न | कार्यान्वयन | फाइल |
|--------|-------------|-------|
| Owner-only SELECT/INSERT/UPDATE/DELETE | `user_id = auth.uid()` वा `profile_id` मालिकको | सबै टेबलहरू |
| Super Admin bypass | `user_profiles.role = 'super_admin' AND is_active = true` | `ProAuth.tsx` लाइन १५–२० |
| Approval gate | `contractor_profiles.is_approved = true` अनिवार्य (demo वा super_admin छाडि) | `ProAuth.tsx` लाइन १९ |
| Storage path isolation | Object path मा `userId` पहिलो segment | `docStore.ts` लाइन ११० (`${opts.userId}/...`) |

---

## D. टेण्डर कार्यप्रवाह नक्सा (Tender Workflow Map)

### 1. टेण्डर सिर्जना फ्लो (Tender Creation Flow)

```mermaid
ProDashboard "Create New Tender" Dialog
  → handleCreateTender(contractId, projectName, employerName, estimatedCost, mode, submissionDeadline)
      1. Subscription gate: planStatus(profile) → expired/suspended → renewal modal
      2. Duplicate check: tenders.find(t => t.contractId.toLowerCase() === normalizedId)
         → यदि फेला परे: existing खोल्छ, toast देखाउँछ, **नयाँ सिर्जना गर्दैन** ✅
      3. blankTender(profileId, userId) → नयाँ TenderRecord (local ID: `t_<timestamp>_<random>`)
      4. Vault identity seed: profileToContractor(profile) → contractor state merge
      5. Vault personnel/equipment seed: profile.personnel/equipment → tender
      6. JV mode: यदि partners < 2 → blankPartner थप्छ
      7. Local save: saveLocalTenders(scope, [...t, ...tenders])
      8. Cloud upsert (यदि !isDemo): upsertTender(t) → server ID प्राप्त → local प्रतिस्थापन
      9. Active tender सेट, dashboard ट्याबमा जान्छ
```

**सुरक्षा/UX सुरक्षा:**
- **कोई स्वचालित टेण्डर लिङ्किङ्ग/सिर्जना TrackedTender बाट** — `handleCreateBidDocs` (Main.tsx लाइन १०५०–१०७५) स्पष्ट रूपमा **मात्र ड्यासबोर्डमा नेछ**, चेतावनी दिन्छ: *"ठेक्काको सुरक्षित लिंक पुष्टि भएको छैन। कृपया ड्यासबोर्डबाट सही ठेक्का छान्नुहोस् वा नयाँ ठेक्का बनाउनुहोस्।"*
- **Deduplication guard:** `createBidDocsInProgressRef` द्रुत क्लिकबाट दुई सिर्जना रोक्छ
- **Subscription gate:** समाप्त/निलम्बित प्लानमा टेण्डर सिर्जना बन्द

### 2. टेण्डर खोल्ने/लागू गर्ने (Open/Apply Tender)

```mermaid
handleOpenTender(id)
  → tenders.find(t => t.id === id)
  → applyTenderToWorkspace(t) — सबै फिल्डहरू workspace state मा प्रतिलिपि
  → tenderOpenedRef.current = true (auto-save guard सक्रिय)
  → letterhead ट्याबमा जान्छ
```

### 3. टेण्डर अपडेट/अटो-सेभ (Auto-Save)

```mermaid
useEffect (Main.tsx लाइन ७८०–८५०)
  Trigger: workspace state परिवर्तन (contractor, settings, bidForm, etc.)
  Guard: session && activeTenderId && tenderOpenedRef.current
  Debounce: 1200ms
  Action:
    1. collectWorkspaceTender(base) → अद्यावधिक TenderRecord
    2. Local: saveLocalTenders(scope, updated)
    3. Cloud (यदि !isDemo): queue.enqueueSync("contractor_tender", id, "upsert", tenderRow)
    4. Online भएको बेला: queue.flushSyncQueue()
```

### 4. Tracked Tender → Workspace Tender (Bid Tracker Integration)

| चरण | क्रिया | सुरक्षा |
|------|--------|--------|
| Live e-GP ट्याबमा `TrackedTender` सूची | `TabsLiveEgp.tsx` → `fetchTrackedTenders` | User-scoped RLS |
| "Create Bid Docs" क्लिक | `handleCreateBidDocs(t: TrackedTender)` | **Auto-link/match गर्दैन** ✅ |
| सुरक्षा UX-03 | Dashboard मा जान्छ, चेतावनी देखाउँछ | User manually selects/creates |

---

## E. प्रमाण-आधारित जोखिमहरू (Evidence-Based Risks)

### 1. उच्च जोखिम (High Risk)

| जोखिम | प्रमाण | प्रभाव | सिफारिस (केवल जानकारी) |
|-------|---------|--------|--------------------------|
| **Monolithic Main.tsx (१३००+ लाइन)** | `Main.tsx` — एकल कम्पोनेन्टमा ४०+ state, १५+ ref, सबै business logic | Maintainability, testing, bundle size | Extract workspace logic into custom hooks (`useTenderWorkspace`, `useVaultSync`, `usePrintContext`) |
| **No automated test coverage** | कुनै `*.test.ts`/`*.spec.ts` फाइल फेला परेन | Regression risk on calc/egp logic | Add Vitest for `calc.ts`, `egp.ts`, `proTypes.ts` pure functions |
| **Offline sync queue lacks conflict resolution** | `offlineSync.ts` लाइन ९०–११०: `upsert` मात्र, `onConflict` hardcoded, last-write-wins | Data loss if concurrent edits | Implement vector clocks or server timestamp comparison |
| **Subscription lock only client-side** | `planStatus()` / `isSubscriptionLocked()` client मात्र (`proTypes.ts`), server enforcement छैन | Malicious user बाईपास गर्न सक्छ (dev tools मा state बदलेर) | Add RLS policy / RPC check on `contractor_tenders` insert/update for expired plans |
| **No audit log for vault/doc changes** | `docStore.ts` मात्र upload/remove, history ट्र्याक गर्दैन | Compliance gap for contractor records | Add `audit_log` table with triggers |

### 2. मध्यम जोखिम (Medium Risk)

| जोखिम | प्रमाण | प्रभाव |
|-------|---------|--------|
| **Large inline print CSS** | `Main.tsx` लाइन १२५०–१४५०: २००+ लाइन `<style>` tag मा | Maintainability, CSP issues |
| **Hardcoded admin email in renewal modal** | `Main.tsx` लाइन १२०५: `sudiphayu@gmail.com` | Deployment flexibility |
| **Demo mode data isolation relies on `scopedKey` only** | `browserStorage.ts` — `accountScope(userId)` vs `DEMO_SCOPE` | Shared browser leakage if scope logic fails |
| **`localStorage` quota unhandled for large tenders** | `proStore.ts` `lsSet` try-catch मात्र, quota exceeded मा silent fail | Data loss silent |
| **No rate limiting on vault upload** | `docStore.ts` — प्रति फाइल ५ MB, तर API call limit छैन | Storage abuse potential |

### 3. निम्न जोखिम (Low Risk)

| जोखिम | प्रमाण |
|-------|---------|
| **Deprecated fields retained** | `signatureDataUrl`, `stampDataUrl` `ContractorProfile` मा `@deprecated` टैगसहित (`proTypes.ts` लाइन ८५–८८) |
| **Magic numbers in EQC calc** | `calc.ts` लाइन ८५–९०: `1.5`, `5/12`, `3/12`, `0.6`, `0.4` — PPMO SBD सन्दर्भ कमेंटमा मात्र |
| **Nepali/English string duplication** | UI strings inline मा ternary (`np ? "..." : "..."`) — i18n extraction incomplete |

---

## F. प्राथमिकताक्रममा सर्जिकल सुधारहरू (Prioritized Surgical Improvements)

> **नोट:** यी केवल सिफारिसहरू हुन् — कार्यान्वयन **नगरेको** (READ-ONLY मोड)।

| प्राथमिकता | सुधार | फाइल लक्ष्य | अनुमानित प्रयास | जोखिम घटाउने |
|----------|--------|------------|-----------------|--------------|
| **P0** | Server-side subscription enforcement (RLS/RPC) | `supabase/migrations` (नयाँ), `proTypes.ts` (client check हटाउन) | Medium | High — prevents bypass |
| **P0** | Conflict resolution in offline sync | `offlineSync.ts` | Medium | High — data integrity |
| **P1** | Extract `Main.tsx` into hooks: `useTenderWorkspace`, `useVaultSync`, `usePrintContext` | `Main.tsx` → नयाँ `hooks/` फोल्डर | Large | Medium — maintainability |
| **P1** | Add Vitest suite for pure logic (`calc.ts`, `egp.ts`, `proTypes.ts`) | नयाँ `*.test.ts` फाइलहरू | Medium | Medium — regression prevention |
| **P2** | Move print CSS to dedicated `.css` file + Vite import | `Main.tsx` (style tag), नयाँ `print.css` | Small | Low — CSP, maintainability |
| **P2** | Audit log table + triggers for vault/profile changes | `supabase/migrations` (नयाँ), `docStore.ts`, `proStore.ts` | Medium | Low — compliance |
| **P3** | Centralize i18n strings (extract from inline ternaries) | `i18n.tsx`, सबै कम्पोनेन्टहरू | Medium | Low — localization |
| **P3** | Replace hardcoded admin email with config/env | `Main.tsx` लाइन १२०५, `ProAdmin.tsx` | Trivial | Low — deployment flexibility |
| **P4** | Add localStorage quota handling with user notification | `browserStorage.ts`, `proStore.ts` | Small | Low — data loss visibility |

---

## सत्यापन स्थिति सारांश (Verification Status Summary)

| क्षेत्र | स्थिति | टिप्पणी |
|------|--------|---------|
| **Cross-module imports** | ✅ **PASS** | `src/thekka-sathi/` बाट बाहिर आयात छैन (`@/integrations`, `@/components`, `@/lib` मात्र) |
| **Unsafe tender auto-linking** | ✅ **PASS** | `handleCreateBidDocs` स्पष्ट रूपमा auto-match/auto-create गर्दैन, Dashboard मा मात्र नेछ |
| **Duplicate tender creation** | ✅ **PASS** | `handleCreateTender` मा `contractId` duplicate check + `createBidDocsInProgressRef` deduplication |
| **Supabase access patterns** | ✅ **VERIFIED** | Owner-only RLS, service role प्रयोग गरिएको छैन, Storage path isolation |
| **Document persistence** | ✅ **VERIFIED** | Cloud (Supabase Storage) + Local fallback (dataUrl), metadata मात्र DB मा |
| **BDS/SBD compliance calculations** | ✅ **VERIFIED** | `calc.ts` मा PPMO Sep 2026 bid security (२.५%), performance security (५%), `egp.ts` मा ITB 11.2/12.2, 11.3/12.3 conditional items |
| **EQC Engine (AACT, FIN, EXP, BidCap)** | ✅ **VERIFIED** | `calc.ts` — `calcPartner`, `calcCombined` पूर्ण कार्यान्वयन |
| **Vault PDF gate for e-GP rows 3–7** | ✅ **VERIFIED** | `egp.ts` `buildEgpItems` मा `vault` parameter बाट auto-sync (`vaultDoc`, `vaultDocName`) |

---

**तयार पारिएको:** Dyad AI Assistant (Read-Only Audit)  
**मिति:** २०८२/०४/१५ (२०२५-०८-०१)  
**कमिट सन्दर्भ:** `Macklyfire/HAYU` — `src/thekka-sathi/` मोड्युल मात्र