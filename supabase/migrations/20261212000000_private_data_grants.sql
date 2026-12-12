-- Private money, contract and account tables must not be readable with the
-- public anon/authenticated keys. The site reads them through the edge API
-- with the service role and publishes a redacted cache instead.
revoke select on public."Driver Finances" from anon, authenticated;
revoke select on public."TP Finances" from anon, authenticated;
revoke select on public."Team Finances" from anon, authenticated;
revoke select on public."Contracts" from anon, authenticated;
revoke select on public."Contract Offers" from anon, authenticated;
revoke select on public."contract_history" from anon, authenticated;
revoke select on public."Spo" from anon, authenticated;
revoke select on public."Mail" from anon, authenticated;
revoke select on public."Users" from anon, authenticated;
revoke select on public."Team Principals" from anon, authenticated;
