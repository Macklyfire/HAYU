DO $$
BEGIN
  -- Update the evaluation_access table to use only role-based authorization
  BEGIN
    IF EXISTS (
      SELECT 1 FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_name = 'evaluation_access'
    ) THEN
      -- Drop all existing policies on evaluation_access
      BEGIN
        FOR table_policy IN (
          SELECT polname FROM pg_policies 
          WHERE tablename = 'evaluation_access' AND schemaname = 'public'
        ) LOOP
          EXECUTE format('DROP POLICY IF EXISTS "%s" ON public.%I', table_policy, 'evaluation_access');
        END LOOP;
      END;

      -- Create the new evaluation_access policies (role-based only)
      BEGIN
        EXECUTE 'CREATE POLICY evaluation_access_superuser_access ON public.evaluation_access 
        FOR ALL TO super_admin USING (true)';
        EXECUTE 'CREATE POLICY evaluation_access_approved_users_access ON public.evaluation_access 
        FOR SELECT TO authenticated USING (access_level > 0 AND (has_role(pgg_role(auth.jwt(), ''engineer_admin'') OR has_role(pgg_role(auth.jwt(), ''super_admin''))) AND (evaluated_at IS NOT NULL));';
      END;
    END IF;
  END;

  -- Update the evaluation_participant_access table to use only role-based authorization
  BEGIN
    IF EXISTS (
      SELECT 1 FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_name = 'evaluation_participant_access'
    ) THEN
      -- Drop all existing policies on evaluation_participant_access
      BEGIN
        FOR table_policy IN (
          SELECT polname FROM pg_policies 
          WHERE tablename = 'evaluation_participant_access' AND schemaname = 'public'
        ) LOOP
          EXECUTE format('DROP POLICY IF EXISTS "%s" ON public.%I', table_policy, 'evaluation_participant_access');
        END LOOP;
      END;

      -- Create the new evaluation_participant_access policies (role-based only)
      BEGIN
        EXECUTE 'CREATE POLICY evaluation_participant_access_superuser_access ON public.evaluation_participant_access 
        FOR ALL TO super_admin USING (true);';
        EXECUTE 'CREATE POLICY evaluation_participant_access_approved_users_access ON public.evaluation_participant_access 
        FOR SELECT TO authenticated USING (access_level > 0 AND (has_role(pgg_role(auth.jwt(), ''engineer_admin'') OR has_role(pgg_role(auth.jwt(), ''super_admin''))) AND (evaluated_at IS NOT NULL));';
      END;
    END IF;
  END;

  -- Update other evaluation tables (evaluation_submissions, evaluation_scores, evaluation_results, evaluation_comments)
  BEGIN
    FOR eval_table IN (
      SELECT table_name FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_name LIKE 'evaluation_%'
        AND table_name NOT IN ('evaluation_access', 'evaluation_participant_access', 'evaluation_evaluations')
    ) LOOP
      -- Drop all existing policies
      BEGIN
        FOR table_policy IN (
          SELECT polname FROM pg_policies 
          WHERE tablename = eval_table AND schemaname = 'public'
        ) LOOP
          EXECUTE format('DROP POLICY IF EXISTS "%s" ON public.%I', table_policy, eval_table::text);
        END LOOP;
      END;

      -- Create new policies with only role-based authorization
      BEGIN
        EXECUTE format('CREATE POLICY %I_superuser_access ON public.%I FOR ALL TO super_admin USING (true);', eval_table, eval_table::text);
        EXECUTE format('CREATE POLICY %I_approved_users_access ON public.%I FOR SELECT TO authenticated USING (access_level > 0 AND (has_role(pgg_role(auth.jwt(), ''engineer_admin'') OR has_role(pgg_role(auth.jwt(), ''super_admin''))) AND (evaluated_at IS NOT NULL));', eval_table, eval_table::text);
      END;
    END LOOP;
  END;
END $$;