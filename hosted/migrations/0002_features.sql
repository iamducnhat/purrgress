-- New opt-in categories. Keep the original counters intact.
CREATE TABLE IF NOT EXISTS feature_totals (
  day TEXT NOT NULL CHECK (day = date(day) AND length(day) = 10),
  event TEXT NOT NULL,
  label TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 1 CHECK (total > 0),
  PRIMARY KEY (day, event, label),
  CHECK (
    (event = 'plan_reviewed' AND label IN ('manual','json','mcp')) OR
    (event = 'tool_used' AND label IN ('prompt_copy','mcp_copy','repair_copy','github')) OR
    (event = 'planning_started' AND label IN ('manual','json')) OR
    (event = 'board_action' AND label IN ('add','edit','remove','progress','export','complete','dependency')) OR
    (event = 'view_changed' AND label IN ('list','io','map','workload','milestone','task')) OR
    (event = 'problem' AND label IN ('read','save','draft')) OR
    (event = 'theme_saved' AND label IN ('black-cat','tabby-cat','ginger-cat','white-pearl','calico-cat','russian-blue'))
  )
) WITHOUT ROWID;

-- Aggregate API health. Only the service can record an outcome.
CREATE TABLE IF NOT EXISTS service_totals (
  day TEXT NOT NULL CHECK (day = date(day) AND length(day) = 10),
  event TEXT NOT NULL CHECK (event IN ('get_plan_schema','validate_plan','propose_project','review')),
  label TEXT NOT NULL CHECK (label IN ('ok','rejected','unavailable')),
  total INTEGER NOT NULL DEFAULT 1 CHECK (total > 0),
  PRIMARY KEY (day, event, label)
) WITHOUT ROWID;
