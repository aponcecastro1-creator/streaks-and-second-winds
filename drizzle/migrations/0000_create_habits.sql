CREATE TABLE public.habits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid(),
  name TEXT NOT NULL,
  identity_label TEXT NOT NULL,
  counterpart_label TEXT NOT NULL,
  goal_days INTEGER NOT NULL DEFAULT 64 CHECK (goal_days BETWEEN 3 AND 1000),
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  icon TEXT NOT NULL DEFAULT 'sparkles',
  consequences TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.habits TO authenticated;
GRANT ALL ON public.habits TO service_role;
ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own habits" ON public.habits FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users create own habits" ON public.habits FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own habits" ON public.habits FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own habits" ON public.habits FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX habits_user_idx ON public.habits(user_id);

CREATE TABLE public.habit_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  habit_id UUID NOT NULL REFERENCES public.habits(id) ON DELETE CASCADE,
  user_id UUID NOT NULL DEFAULT auth.uid(),
  check_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (habit_id, check_date)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.habit_checks TO authenticated;
GRANT ALL ON public.habit_checks TO service_role;
ALTER TABLE public.habit_checks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own checks" ON public.habit_checks FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users create own checks" ON public.habit_checks FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.habits h WHERE h.id = habit_id AND h.user_id = auth.uid()));
CREATE POLICY "Users delete own checks" ON public.habit_checks FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX habit_checks_habit_idx ON public.habit_checks(habit_id, check_date);