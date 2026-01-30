-- Enable pg_cron extension if not exists
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Add cron job for trading-engine (every 5 seconds)
SELECT cron.schedule(
  'trading-engine-job',
  '*/1 * * * *', -- Every minute (cron minimum)
  $$
  SELECT net.http_post(
    url:='https://stfifivvilqgthwfecdi.supabase.co/functions/v1/trading-engine',
    headers:='{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN0ZmlmaXZ2aWxxZ3Rod2ZlY2RpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk2MzEzOTAsImV4cCI6MjA4NTIwNzM5MH0.LniTtw4zn2oqYc8rNPd7VwgxpN1yV0nYtltvsFaaxvU"}'::jsonb,
    body:='{}'::jsonb
  ) as request_id;
  $$
);

-- Add cron job for ai-traders (every minute)
SELECT cron.schedule(
  'ai-traders-job',
  '*/1 * * * *', -- Every minute
  $$
  SELECT net.http_post(
    url:='https://stfifivvilqgthwfecdi.supabase.co/functions/v1/ai-traders',
    headers:='{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN0ZmlmaXZ2aWxxZ3Rod2ZlY2RpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk2MzEzOTAsImV4cCI6MjA4NTIwNzM5MH0.LniTtw4zn2oqYc8rNPd7VwgxpN1yV0nYtltvsFaaxvU"}'::jsonb,
    body:='{}'::jsonb
  ) as request_id;
  $$
);

-- Add cron job for smart-market-maker (every minute)
SELECT cron.schedule(
  'smart-market-maker-job',
  '*/1 * * * *', -- Every minute
  $$
  SELECT net.http_post(
    url:='https://stfifivvilqgthwfecdi.supabase.co/functions/v1/smart-market-maker',
    headers:='{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN0ZmlmaXZ2aWxxZ3Rod2ZlY2RpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk2MzEzOTAsImV4cCI6MjA4NTIwNzM5MH0.LniTtw4zn2oqYc8rNPd7VwgxpN1yV0nYtltvsFaaxvU"}'::jsonb,
    body:='{}'::jsonb
  ) as request_id;
  $$
);

-- Add cron job for candle-generator (every minute)
SELECT cron.schedule(
  'candle-generator-job',
  '*/1 * * * *', -- Every minute
  $$
  SELECT net.http_post(
    url:='https://stfifivvilqgthwfecdi.supabase.co/functions/v1/candle-generator',
    headers:='{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN0ZmlmaXZ2aWxxZ3Rod2ZlY2RpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk2MzEzOTAsImV4cCI6MjA4NTIwNzM5MH0.LniTtw4zn2oqYc8rNPd7VwgxpN1yV0nYtltvsFaaxvU"}'::jsonb,
    body:='{}'::jsonb
  ) as request_id;
  $$
);