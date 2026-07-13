-- Allow get_relationship_balance from service role (e.g. seed / get_net_worth admin)

CREATE OR REPLACE FUNCTION get_relationship_balance(
  p_relationship_id UUID,
  p_viewer_user_id UUID
)
RETURNS NUMERIC
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance NUMERIC := 0;
  v_rec RECORD;
  v_set RECORD;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF NOT is_relationship_member(p_relationship_id, auth.uid()) THEN
      RAISE EXCEPTION 'Not a relationship member';
    END IF;
    IF p_viewer_user_id <> auth.uid() THEN
      RAISE EXCEPTION 'Can only query own balance view';
    END IF;
  ELSE
    IF NOT is_relationship_member(p_relationship_id, p_viewer_user_id) THEN
      RAISE EXCEPTION 'Viewer not a relationship member';
    END IF;
  END IF;

  FOR v_rec IN
    SELECT st.paid_by_user_id, sta.user_id, sta.amount
    FROM shared_transactions st
    JOIN shared_transaction_allocations sta ON sta.shared_transaction_id = st.id
    JOIN transactions t ON t.id = st.transaction_id
    WHERE st.relationship_id = p_relationship_id
      AND t.status = 'active'
  LOOP
    IF v_rec.paid_by_user_id = p_viewer_user_id AND v_rec.user_id <> p_viewer_user_id THEN
      v_balance := v_balance + v_rec.amount;
    ELSIF v_rec.user_id = p_viewer_user_id AND v_rec.paid_by_user_id <> p_viewer_user_id THEN
      v_balance := v_balance - v_rec.amount;
    END IF;
  END LOOP;

  FOR v_set IN
    SELECT s.from_user_id, s.to_user_id, s.amount
    FROM settlements s
    JOIN transactions t ON t.id = s.transaction_id
    WHERE s.relationship_id = p_relationship_id
      AND t.status = 'active'
  LOOP
    IF v_set.from_user_id = p_viewer_user_id THEN
      v_balance := v_balance + v_set.amount;
    END IF;
    IF v_set.to_user_id = p_viewer_user_id THEN
      v_balance := v_balance - v_set.amount;
    END IF;
  END LOOP;

  RETURN ROUND(v_balance, 2);
END;
$$;
