-- All production actions over the current and preceding six UTC dates.
-- The labels break down those totals. Rows are not unique people.
SELECT day, event, label, total
FROM daily_totals
WHERE day >= date('now', '-6 days') AND day <= date('now')
ORDER BY day DESC, event, label;
