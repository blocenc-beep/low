-- user_roles এর RLS Policy
CREATE POLICY "Admins can view all roles"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can view own role"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- deposit_requests এর পুরাতন unsafe policies drop
DROP POLICY IF EXISTS "Admins can view all deposit requests" ON deposit_requests;
DROP POLICY IF EXISTS "Admins can update deposit requests" ON deposit_requests;
DROP POLICY IF EXISTS "Anyone can view deposit requests" ON deposit_requests;

-- deposit_requests এ নতুন secure policies
CREATE POLICY "Users and admins can view deposit requests"
  ON deposit_requests FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Admins can update deposit requests"
  ON deposit_requests FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

-- withdrawal_requests এর পুরাতন unsafe policies drop
DROP POLICY IF EXISTS "Admins can view all withdrawal requests" ON withdrawal_requests;
DROP POLICY IF EXISTS "Admins can update withdraw requests" ON withdrawal_requests;
DROP POLICY IF EXISTS "Admins can update withdrawal requests" ON withdrawal_requests;
DROP POLICY IF EXISTS "Anyone can view withdrawal requests" ON withdrawal_requests;

-- withdrawal_requests এ নতুন secure policies
CREATE POLICY "Users and admins can view withdrawal requests"
  ON withdrawal_requests FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Secure admins update withdrawal requests"
  ON withdrawal_requests FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));