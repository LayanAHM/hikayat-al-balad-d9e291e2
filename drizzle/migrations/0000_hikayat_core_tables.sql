CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE,
  preferred_language text NOT NULL DEFAULT 'ar' CHECK (preferred_language IN ('ar','en','ur','id','tr','fr')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own profile select" ON public.profiles FOR SELECT TO authenticated USING ((select auth.uid()) = id);
CREATE POLICY "Own profile insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = id);
CREATE POLICY "Own profile update" ON public.profiles FOR UPDATE TO authenticated USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);

CREATE TABLE public.progress (
  user_id uuid NOT NULL,
  landmark_id text NOT NULL,
  visited_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, landmark_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.progress TO authenticated;
GRANT ALL ON public.progress TO service_role;
ALTER TABLE public.progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own progress select" ON public.progress FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Own progress insert" ON public.progress FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Own progress update" ON public.progress FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Own progress delete" ON public.progress FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.route_state (
  user_id uuid PRIMARY KEY,
  start_mode text NOT NULL DEFAULT 'beginning' CHECK (start_mode IN ('beginning','nearest')),
  minutes integer NOT NULL DEFAULT 60 CHECK (minutes BETWEEN 0 AND 600),
  current_index integer NOT NULL DEFAULT 0 CHECK (current_index >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.route_state TO authenticated;
GRANT ALL ON public.route_state TO service_role;
ALTER TABLE public.route_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own route select" ON public.route_state FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Own route insert" ON public.route_state FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Own route update" ON public.route_state FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Own route delete" ON public.route_state FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  stars smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment text CHECK (comment IS NULL OR (stars <= 3 AND char_length(comment) <= 1000)),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ratings_user_created_idx ON public.ratings (user_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ratings TO authenticated;
GRANT ALL ON public.ratings TO service_role;
ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own ratings select" ON public.ratings FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Own ratings insert" ON public.ratings FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Own ratings update" ON public.ratings FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Own ratings delete" ON public.ratings FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (NEW.id, NULLIF(NEW.raw_user_meta_data->>'username', ''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();