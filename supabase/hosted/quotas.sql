-- Hosted workspaces only. Self-hosters opt in, local boards have no quota.
-- The owner is included in the member count, as in the local tier preview.
begin;
update tracker_internal.subscription_plans p set project_limit=s.projects,seat_limit=s.seats
from (values ('free',3,2),('pro',15,4),('team',40,12)) as s(code,projects,seats)
where p.code=s.code and p.revision=1;
commit;
