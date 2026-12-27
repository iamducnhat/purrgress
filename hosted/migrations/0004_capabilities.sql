-- Keep historical totals and constraints intact. Store aggregate daily counts
-- only. No project IDs, template names, excerpts, authors or review text.
CREATE TABLE IF NOT EXISTS capability_totals (
  day TEXT NOT NULL CHECK (day = date(day) AND length(day) = 10),
  event TEXT NOT NULL,
  label TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 1 CHECK (total > 0),
  PRIMARY KEY(day,event,label),
  CHECK (
    (event='plan_imported' AND label='1.2') OR
    (event='view_changed' AND label='gantt') OR
    (event='template_action' AND label IN ('project','workflow','bundle','published')) OR
    (event='planning_action' AND label IN ('replan','assign','deadline')) OR
    (event IN ('get_template_schema','list_templates','get_template','propose_template','instantiate_template',
       'get_change_schema','inspect_board','simulate_assignment','compare_deadlines','propose_changes','selection')
       AND label IN ('ok','rejected','unavailable'))
  )
) WITHOUT ROWID;
