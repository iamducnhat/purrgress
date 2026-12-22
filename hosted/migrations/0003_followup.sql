-- Existing counters and private boards are never rewritten. No per-board rows.
CREATE TABLE IF NOT EXISTS followup_totals (
  day TEXT NOT NULL CHECK (day = date(day) AND length(day) = 10),
  event TEXT NOT NULL,
  label TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 1 CHECK (total > 0),
  PRIMARY KEY (day, event, label),
  CHECK (
    (event = 'project_source' AND label IN ('direct_or_other','portfolio','product_hunt','github','x','internal')) OR
    (event = 'board_edited' AND label = 'first_edit') OR
    (event = 'board_resumed' AND label IN ('next_day','days_2_6','days_7_29','days_30_plus'))
  )
) WITHOUT ROWID;
