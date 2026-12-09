-- The two seven-day anxiety plans move to Companion, at the owner's request; Psalms Daily and
-- Meet Jesus in John stay free. Their days are then read through the premium gate on plan_days.
UPDATE public.reading_plans
SET is_premium = true
WHERE title IN ('Finding Peace in Anxious Times', 'Peace in Anxiety')
  AND is_premium = false;
