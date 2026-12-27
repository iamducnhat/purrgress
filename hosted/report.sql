-- All production actions over the current and preceding six UTC dates.
-- The labels break down those totals. Rows are not unique people.
SELECT day, event, label, total
FROM (
  SELECT * FROM daily_totals
  UNION ALL SELECT * FROM feature_totals
  UNION ALL SELECT * FROM followup_totals
  UNION ALL SELECT * FROM service_totals
  UNION ALL SELECT * FROM capability_totals
  UNION ALL SELECT * FROM display_totals
  UNION ALL SELECT * FROM tracking_totals
)
WHERE day >= date('now', '-6 days') AND day <= date('now')
ORDER BY day DESC, event, label;
