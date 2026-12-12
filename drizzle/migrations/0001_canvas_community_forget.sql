CREATE FUNCTION public.canvas_votes_forget(p_marker text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_marker IS NULL OR p_marker !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'The student marker is not valid.'; END IF;
  DELETE FROM public.canvas_community_votes WHERE student_marker = public.canvas_community_marker(p_marker);
  DELETE FROM public.canvas_community_links l
  WHERE NOT EXISTS (SELECT 1 FROM public.canvas_community_votes v WHERE v.link_id = l.id AND v.kind = 'confirm');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.canvas_votes_forget(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.canvas_votes_forget(text) TO anon, authenticated, service_role;