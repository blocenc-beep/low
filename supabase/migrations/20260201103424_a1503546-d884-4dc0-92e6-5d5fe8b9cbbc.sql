-- Prevent duplicate transaction IDs for deposits
ALTER TABLE deposit_requests 
ADD CONSTRAINT unique_transaction_id UNIQUE (transaction_id);

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_deposit_requests_user_status ON deposit_requests(user_id, status);
CREATE INDEX IF NOT EXISTS idx_withdraw_requests_user_status ON withdraw_requests(user_id, status);
CREATE INDEX IF NOT EXISTS idx_transfers_sender ON transfers(sender_id);
CREATE INDEX IF NOT EXISTS idx_transfers_recipient ON transfers(recipient_id);