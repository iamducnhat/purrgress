-- Run against the new validator, never against the old upgrade fixture.
select tests.expect('project language ' || code,
  tests.is_valid(jsonb_set(tests.studio(), '{project,language}', to_jsonb(code))::text))
from unnest(array['vi','en','ja','ko','zh-Hans','fr','es','pt']) as languages(code);

select tests.expect('reject unsupported project languages',
  not tests.is_valid(jsonb_set(tests.studio(), '{project,language}', '"unsupported"')::text));
