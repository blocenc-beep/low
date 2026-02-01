-- Allow admins to view all deposit requests (for admin panel)
DROP POLICY IF EXISTS "Admins can view all deposit requests" ON deposit_requests;
CREATE POLICY "Admins can view all deposit requests"
  ON deposit_requests FOR SELECT
  USING (true);

-- Allow admins to update deposit requests
DROP POLICY IF EXISTS "Admins can update deposit requests" ON deposit_requests;
CREATE POLICY "Admins can update deposit requests"
  ON deposit_requests FOR UPDATE
  USING (true);

-- Allow admins to view all withdraw requests
DROP POLICY IF EXISTS "Admins can view all withdraw requests" ON withdraw_requests;
CREATE POLICY "Admins can view all withdraw requests"
  ON withdraw_requests FOR SELECT
  USING (true);

-- Allow admins to update withdraw requests
DROP POLICY IF EXISTS "Admins can update withdraw requests" ON withdraw_requests;
CREATE POLICY "Admins can update withdraw requests"
  ON withdraw_requests FOR UPDATE
  USING (true);