-- As for earlier imports, count the file format only. Never store project data.
CREATE TABLE IF NOT EXISTS tracking_totals (
  day TEXT NOT NULL CHECK (day = date(day) AND length(day) = 10),
  event TEXT NOT NULL CHECK (event = 'plan_imported'),
  label TEXT NOT NULL CHECK (label = '1.4'),
  total INTEGER NOT NULL DEFAULT 1 CHECK (total > 0),
  PRIMARY KEY(day,event,label)
) WITHOUT ROWID;
