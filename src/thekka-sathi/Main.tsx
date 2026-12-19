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
    const handleCreateBidDocs = useCallback(async (t: TrackedTender) => {\n      if (!profile || !session) return;\n      \n      // Deduplicate: prevent rapid clicks from creating duplicate tenders\n      if (createBidDocsInProgressRef.current === t.id) return;\n      createBidDocsInProgressRef.current = t.id;\n      \n      // Automatic TenderRecord matching by contractId + userId is
      // unreliable — multiple tenders may share the same contractId across
      // different profiles/projects. Do not silently select or overwrite.
      setProTab(\"dashboard\");\n      toast.info(uiLang === \"np\"\n        ? `स्वचालित ठेक्का लिङ्क अघाडी उपलब्ध छैन — कृपया डॅशबोर्डबाट ठेक्का चयन वा सिर्जना गर्नुहोस्।`\n        : `Automatic tender linking is unavailable — please select or create a tender from the Dashboard.`);\n      \n      // Clear processing ref on completion\n      createBidDocsInProgressRef.current = null;\n    }, [uiLang, profile, session, createBidDocsInProgressRef]);
\n\n  /* Sidebar \"+ New Tender\" shortcut: jump to the dashboard create dialog. */\n  const handleSidebarNewTender = useCallback(() => {\n    setProTab(\"dashboard\");\n    setTimeout(() => {\n      const btn = document.querySelector<HTMLButtonElement>(\"[data-new-tender-cta]\");\n      if (btn) btn.click();\n    }, 80);\n  }, []);\n