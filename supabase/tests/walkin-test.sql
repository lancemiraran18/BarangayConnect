-- After stub.sql, schema.sql, walkin.sql:  psql -v ON_ERROR_STOP=1 -d bc_test -f tests/walkin-test.sql
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 's@t.co', '{"full_name":"Staff One"}'),
  ('00000000-0000-0000-0000-00000000000b', 'r@t.co', '{"full_name":"Res Two","address":"Purok 2","phone":"09170000000"}');
update profiles set status = 'approved' where email in ('s@t.co', 'r@t.co');
update profiles set role = 'staff' where email = 's@t.co';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select file_for('residency', 'School', 'Kid Two', '2015-01-01', 'Male', 'Child', 'Fake address', '09999999999');
do $$ begin
  assert (select holder_address = 'Purok 2' and holder_phone is null from requests where holder_name = 'Kid Two'), 'resident cannot set address or phone';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select file_for('residency', 'Work', 'Walk A', '1950-01-01', 'Female', null, 'Purok 1');
select file_for('residency', 'Work', 'Walk B', '1950-01-01', 'Female', null, 'Purok 1');
select review_request(id, true) from requests where holder_name = 'Walk A';
do $$ begin
  assert (select holder_name from certificates) = 'Walk A', 'certificate names the person, not the staff';
  begin
    delete from profiles where email = 's@t.co';
    raise exception 'staff with walk-ins was deleted';
  exception when others then assert sqlerrm like '%walk-in%', sqlerrm;
  end;
end $$;
\echo PASS
