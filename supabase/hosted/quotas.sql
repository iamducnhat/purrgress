-- Hosted limits only, applied after 0.23. Browser projects are unlimited.
-- Free allows four distinct people (including the owner) on one active
-- group project. Its other active projects allow two people each.
begin;
update tracker_internal.subscription_plans p set project_limit=s.projects,seat_limit=s.seats,
  regular_project_seats=s.regular
from (values ('free',3,4,2),('pro',15,4,null),('team',40,12,null)) as s(code,projects,seats,regular)
where p.code=s.code and p.revision=1;
commit;
