-- Triple elimination (e.g. VCT Pacific Kickoff): a third bracket between upper and lower.
-- matches.bracket_side gets 'middle'. Stage format 'triple_elim' lives in tournaments.stages (jsonb, no constraint).
alter table public.matches drop constraint if exists matches_bracket_side_check;
alter table public.matches add constraint matches_bracket_side_check
  check (bracket_side is null or bracket_side in ('upper', 'middle', 'lower', 'final'));
