-- A counter for each day and public label. No row per request or person.
CREATE TABLE IF NOT EXISTS daily_totals (
  day TEXT NOT NULL CHECK (day = date(day) AND length(day) = 10),
  event TEXT NOT NULL,
  label TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 1 CHECK (total > 0),
  PRIMARY KEY (day, event, label),
  CHECK (
    (event = 'product_open' AND label IN ('direct_or_other','portfolio','product_hunt','github','x','internal')) OR
    (event = 'docs_open' AND label = 'tour') OR
    (event = 'project_created' AND label IN ('manual','json','mcp')) OR
    (event = 'plan_imported' AND label IN ('1.0','1.1')) OR
    (event = 'task_completed' AND label IN ('simple','check','slider','mixed'))
  )
) WITHOUT ROWID;
