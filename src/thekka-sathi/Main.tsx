/* Live e-GP Bid Tracker → "Create Bid Docs": pre-fill the document
       generator (Contract ID / Project Name / Procuring Entity) from the
       tracked tender. Until reliable TrackedTender ↔ TenderRecord linkage
       is available, automatically matching by contractId + userId is
       unsafe and can select an unrelated TenderRecord. This handler now
       falls back to the Dashboard workflow where the contractor can
       manually select or create the correct tender.

       Flow:
       1. Prevent rapid duplicate clicks via processing ref
       2. Show that automatic linking is unavailable
       3. Direct user to Dashboard tender selection/creation */
    const handleCreateBidDocs = useCallback(async (t: TrackedTender) => {
      if (!profile || !session) return;
      
      // Deduplicate: prevent rapid clicks from creating duplicate tenders
      if (createBidDocsInProgressRef.current === t.id) return;
      createBidDocsInProgressRef.current = t.id;
      
      // Automatic TenderRecord matching by contractId + userId is
      // unreliable — multiple tenders may share the same contractId across
      // different profiles/projects. Do not silently select or overwrite.
      setProTab("dashboard");
      toast.info(uiLang === "np"
        ? `स्वचालित ठेक्का लिङ्क अघाडी उपलब्ध छैन — कृपया डॅशबोर्डबाट ठेक्का चयन वा सिर्जना गर्नुहोस्।`
        : `Automatic tender linking is unavailable — please select or create a tender from the Dashboard.`);
      
      // Clear processing ref on completion
      createBidDocsInProgressRef.current = null;
    }, [uiLang, profile, session, createBidDocsInProgressRef]);


  /* Sidebar "+ New Tender" shortcut: jump to the dashboard create dialog. */
  const handleSidebarNewTender = useCallback(() => {
    setProTab("dashboard");
    setTimeout(() => {
      const btn = document.querySelector<HTMLButtonElement>("[data-new-tender-cta]");
      if (btn) btn.click();
    }, 80);
  }, []);