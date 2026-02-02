-- Combined profile stats function for performance optimization
CREATE OR REPLACE FUNCTION get_profile_stats(p_user_id UUID)
RETURNS JSON
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
SELECT json_build_object(
  'profile', (SELECT row_to_json(p) FROM profiles p WHERE id = p_user_id),
  'holdings_count', (SELECT COUNT(*) FROM holdings WHERE user_id = p_user_id),
  'trades_count', (SELECT COUNT(*) FROM trades WHERE buyer_id = p_user_id OR seller_id = p_user_id),
  'followers_count', (SELECT COUNT(*) FROM friendships WHERE addressee_id = p_user_id AND status = 'accepted'),
  'following_count', (SELECT COUNT(*) FROM friendships WHERE requester_id = p_user_id AND status = 'accepted')
);
$$;