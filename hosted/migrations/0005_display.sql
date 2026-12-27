-- Daily aggregate counts only. No setting values, user IDs or links.
CREATE TABLE IF NOT EXISTS display_totals (
  day TEXT NOT NULL CHECK (day = date(day) AND length(day) = 10),
  event TEXT NOT NULL,
  label TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 1 CHECK (total > 0),
  PRIMARY KEY(day,event,label),
  CHECK (
    (event='plan_imported' AND label='1.3') OR
    (event='view_changed' AND label='eisenhower') OR
    (event IN ('get_display_options','suggest_display_settings') AND label IN ('ok','rejected','unavailable'))
  )
) WITHOUT ROWID;
