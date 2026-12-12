CREATE TABLE public.canvas_community_settings (
  key text PRIMARY KEY,
  value text NOT NULL
);
GRANT ALL ON public.canvas_community_settings TO service_role;
ALTER TABLE public.canvas_community_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.canvas_community_settings (key, value)
VALUES ('marker_pepper', replace(gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));

CREATE TABLE public.canvas_community_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_code text NOT NULL,
  course_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT canvas_community_links_class_course UNIQUE (class_code, course_id),
  CONSTRAINT canvas_community_links_class_code_format CHECK (class_code ~ '^[A-Z0-9&+./ _-]{2,40}$'),
  CONSTRAINT canvas_community_links_course_id_format CHECK (course_id ~ '^[0-9]{1,10}$')
);
GRANT ALL ON public.canvas_community_links TO service_role;
ALTER TABLE public.canvas_community_links ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.canvas_community_votes (
  link_id uuid NOT NULL REFERENCES public.canvas_community_links(id) ON DELETE CASCADE,
  student_marker text NOT NULL,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (link_id, student_marker),
  CONSTRAINT canvas_community_votes_kind CHECK (kind IN ('confirm', 'report')),
  CONSTRAINT canvas_community_votes_marker_format CHECK (student_marker ~ '^[0-9a-f]{64}$')
);
CREATE INDEX canvas_community_votes_marker_idx ON public.canvas_community_votes (student_marker);
GRANT ALL ON public.canvas_community_votes TO service_role;
ALTER TABLE public.canvas_community_votes ENABLE ROW LEVEL SECURITY;

-- The marker the browser sends is scrambled again with a secret that never leaves the database.
CREATE FUNCTION public.canvas_community_marker(p_marker text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT encode(sha256(convert_to((SELECT value FROM public.canvas_community_settings WHERE key = 'marker_pepper') || p_marker, 'UTF8')), 'hex');
$$;
REVOKE EXECUTE ON FUNCTION public.canvas_community_marker(text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.canvas_class_code(p_class_code text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT upper(regexp_replace(btrim(coalesce(p_class_code, '')), '\s+', ' ', 'g'));
$$;

-- Links, confirmation counts and report counts for the named classes, and the caller's own vote on each.
CREATE FUNCTION public.canvas_links_for(p_class_codes text[], p_marker text)
RETURNS TABLE (class_code text, course_id text, confirmations integer, reports integer, mine text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_marker text;
BEGIN
  IF p_class_codes IS NULL OR cardinality(p_class_codes) = 0 OR cardinality(p_class_codes) > 60 THEN
    RAISE EXCEPTION 'Between 1 and 60 classes can be asked for at once.';
  END IF;
  IF p_marker IS NULL OR p_marker !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'The student marker is not valid.';
  END IF;
  v_marker := public.canvas_community_marker(p_marker);
  RETURN QUERY
    SELECT l.class_code, l.course_id,
      (SELECT count(*)::integer FROM public.canvas_community_votes v WHERE v.link_id = l.id AND v.kind = 'confirm'),
      (SELECT count(*)::integer FROM public.canvas_community_votes v WHERE v.link_id = l.id AND v.kind = 'report'),
      (SELECT v.kind FROM public.canvas_community_votes v WHERE v.link_id = l.id AND v.student_marker = v_marker)
    FROM public.canvas_community_links l
    WHERE l.class_code IN (SELECT public.canvas_class_code(c) FROM unnest(p_class_codes) AS c);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.canvas_links_for(text[], text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.canvas_links_for(text[], text) TO anon, authenticated, service_role;

-- One student's confirmation, report or withdrawal for one class's link. Each student counts once per link
-- and confirms at most one link per class.
CREATE FUNCTION public.canvas_link_vote(p_class_code text, p_course_id text, p_marker text, p_kind text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_class text := public.canvas_class_code(p_class_code);
  v_marker text;
  v_link uuid;
BEGIN
  IF v_class !~ '^[A-Z0-9&+./ _-]{2,40}$' THEN RAISE EXCEPTION 'The class code is not valid.'; END IF;
  IF p_course_id IS NULL OR p_course_id !~ '^[0-9]{1,10}$' THEN RAISE EXCEPTION 'The Canvas course number is not valid.'; END IF;
  IF p_marker IS NULL OR p_marker !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'The student marker is not valid.'; END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('confirm', 'report', 'withdraw') THEN RAISE EXCEPTION 'Unknown action.'; END IF;
  v_marker := public.canvas_community_marker(p_marker);

  SELECT id INTO v_link FROM public.canvas_community_links WHERE class_code = v_class AND course_id = p_course_id;

  IF p_kind = 'withdraw' THEN
    IF v_link IS NOT NULL THEN
      DELETE FROM public.canvas_community_votes WHERE link_id = v_link AND student_marker = v_marker;
    END IF;
  ELSE
    IF v_link IS NULL THEN
      IF p_kind = 'report' THEN RETURN; END IF;
      IF (SELECT count(*) FROM public.canvas_community_links WHERE class_code = v_class) >= 20 THEN
        RAISE EXCEPTION 'This class already has too many shared links. Confirm or report one of them instead.';
      END IF;
      INSERT INTO public.canvas_community_links (class_code, course_id) VALUES (v_class, p_course_id)
      ON CONFLICT (class_code, course_id) DO UPDATE SET class_code = EXCLUDED.class_code
      RETURNING id INTO v_link;
    END IF;
    IF (SELECT count(*) FROM public.canvas_community_votes WHERE student_marker = v_marker) >= 300 THEN
      RAISE EXCEPTION 'Too many links confirmed or reported from this account.';
    END IF;
    IF p_kind = 'confirm' THEN
      DELETE FROM public.canvas_community_votes v USING public.canvas_community_links l
      WHERE v.link_id = l.id AND l.class_code = v_class AND l.id <> v_link AND v.student_marker = v_marker AND v.kind = 'confirm';
    END IF;
    INSERT INTO public.canvas_community_votes (link_id, student_marker, kind) VALUES (v_link, v_marker, p_kind)
    ON CONFLICT (link_id, student_marker) DO UPDATE SET kind = EXCLUDED.kind, created_at = now();
  END IF;

  -- A link nobody confirms any more is removed, with its reports.
  DELETE FROM public.canvas_community_links l
  WHERE l.class_code = v_class
    AND NOT EXISTS (SELECT 1 FROM public.canvas_community_votes v WHERE v.link_id = l.id AND v.kind = 'confirm');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.canvas_link_vote(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.canvas_link_vote(text, text, text, text) TO anon, authenticated, service_role;