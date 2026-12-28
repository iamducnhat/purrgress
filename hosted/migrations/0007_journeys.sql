-- The app sends only a fixed event and label after explicit consent.
CREATE TABLE IF NOT EXISTS journey_totals (
  day TEXT NOT NULL CHECK (day = date(day) AND length(day) = 10),
  event TEXT NOT NULL,
  label TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 1 CHECK (total > 0),
  PRIMARY KEY(day,event,label),
  CHECK (
    (event = 'finder_action' AND label IN ('button','shortcut','browse','empty','suggestion','search','goal','task')) OR
    (event = 'report_action' AND label IN ('opened','preview_full','preview_masked','publish_full','publish_masked','refreshed','copied','revoked','ai_checked')) OR
    (event = 'collaboration' AND label IN ('invited','joined','paired')) OR
    (event = 'limit_hit' AND label IN ('projects','seats','group','links','suggestions')) OR
    (event = 'billing_action' AND label IN ('pricing','choose_pro','choose_team','open_pro','open_team','resume','portal','failure','from_report'))
  )
) WITHOUT ROWID;
