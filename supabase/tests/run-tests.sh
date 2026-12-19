#!/usr/bin/env bash
# Tests the schema on a plain local Postgres with minimal stand-ins for Supabase's auth and storage.
# Usage (needs a Postgres superuser): DB=bc_test ./run-tests.sh
# Prepare first: createdb bc_test; psql -d bc_test -f stub.sql; psql -d bc_test -f ../schema.sql
set -u
DB=${DB:-bc_test}
PSQL="psql -q -At -d $DB -v ON_ERROR_STOP=1"
pass=0; fail=0

# q ROLE UID SQL -> runs SQL as that database role and user, prints output
q() { $PSQL <<SQL 2>&1
begin;
set local role $1;
select set_config('request.jwt.claim.sub', '$2', true) \g /dev/null
$3
commit;
SQL
}
ok()   { if out=$(q "$2" "$3" "$4"); then pass=$((pass+1)); echo "  ok    $1"; else fail=$((fail+1)); echo "  FAIL  $1 -> $out"; fi; }
err()  { if out=$(q "$2" "$3" "$4"); then fail=$((fail+1)); echo "  FAIL  $1 (should be refused)"; else pass=$((pass+1)); echo "  ok    $1 (refused: $(echo "$out" | grep -m1 -o 'ERROR:.*' | cut -c1-70))"; fi; }
eq()   { out=$(q "$2" "$3" "$4" | tail -1); if [ "$out" = "$5" ]; then pass=$((pass+1)); echo "  ok    $1"; else fail=$((fail+1)); echo "  FAIL  $1 -> got '$out', want '$5'"; fi; }

R=11111111-1111-1111-1111-111111111111   # resident
S=22222222-2222-2222-2222-222222222222   # staff
A=33333333-3333-3333-3333-333333333333   # admin
O=44444444-4444-4444-4444-444444444444   # other resident

ADM=lancemiraran96@gmail.com
echo "Built-in administrator"
eq  "admin login is created as admin" postgres "" "select role||'/'||status from profiles where email='$ADM';" "admin/approved"
eq  "admin password works" postgres "" "select (encrypted_password = extensions.crypt('Admin@123', encrypted_password))::text from auth.users where email='$ADM';" "true"
eq  "admin is confirmed with an email identity" postgres "" "select (email_confirmed_at is not null and exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email'))::text from auth.users u where email='$ADM';" "true"
$PSQL -c "update auth.users set encrypted_password = extensions.crypt('Changed#1', extensions.gen_salt('bf')) where email='$ADM'; update profiles set role='resident' where email='$ADM';"
$PSQL -f "$(dirname "$0")/../schema.sql" >/dev/null 2>&1
eq  "running schema again restores admin" postgres "" "select role||'/'||status from profiles where email='$ADM';" "admin/approved"
eq  "running schema again keeps the changed password" postgres "" "select (encrypted_password = extensions.crypt('Changed#1', encrypted_password))::text from auth.users where email='$ADM';" "true"
eq  "running schema again adds no second login" postgres "" "select count(*) from auth.users where email='$ADM';" "1"

$PSQL -c "truncate auth.users cascade; truncate sms_log, certificates, requests, profiles cascade; truncate storage.objects; update settings set validity_days=180, barangay_name='Sample';" 
$PSQL <<SQL
insert into auth.users (id, email, raw_user_meta_data) values
 ('$R','r@test.ph','{"full_name":"Maria Santos","birthdate":"1990-05-14","sex":"Female","address":"Purok 3, Sample","phone":"09171234567","role":"admin","status":"approved"}'),
 ('$S','s@test.ph','{"full_name":"Staff One"}'),
 ('$A','a@test.ph','{"full_name":"Admin One"}'),
 ('$O','o@test.ph','{"full_name":"Other Person","phone":"09181234567"}');
update profiles set role='admin', status='approved' where id='$A';
SQL

echo "Signup"
eq  "metadata cannot grant role or status" postgres "$R" "select role||'/'||status from profiles where id='$R';" "resident/pending"
eq  "profile copied details" postgres "$R" "select full_name||'|'||phone from profiles where id='$R';" "Maria Santos|09171234567"

echo "Missing profiles"
$PSQL -c "delete from profiles where id='$O';"
err "create_profile is not callable by users" authenticated "$O" "select create_profile('$O');"
eq  "login without a profile can create its own" authenticated "$O" "select ensure_profile(); select role||'/'||status from profiles where id='$O';" "resident/pending"
eq  "own profile keeps sign-up details" authenticated "$O" "select phone from profiles where id='$O';" "09181234567"
ok  "asking again does nothing" authenticated "$O" "select ensure_profile();"
err "anonymous cannot create profiles" anon "" "select ensure_profile();"
$PSQL -c "delete from profiles where id='$O';"
$PSQL -c "select public.create_profile(id) from auth.users;" >/dev/null
eq  "backfill restores every missing profile" postgres "$A" "select count(*) from profiles;" "4"

echo "Roles"
ok  "admin promotes staff" authenticated "$A" "select set_user_role('$S','staff');"
eq  "promoted staff is approved" postgres "$A" "select status from profiles where id='$S';" "approved"
err "staff cannot change roles" authenticated "$S" "select set_user_role('$R','staff');"
err "admin cannot change own role" authenticated "$A" "select set_user_role('$A','resident');"

echo "Resident account"
err "pending resident cannot request" authenticated "$R" "insert into requests (resident_id,type,purpose) values ('$R','residency','Job application');"
err "resident cannot self-approve" authenticated "$R" "update profiles set status='approved' where id='$R';"
err "resident cannot change own role" authenticated "$R" "update profiles set role='admin' where id='$R';"
err "approve without ID photo refused" authenticated "$S" "select review_account('$R', true);"
err "approve with only the front photo refused" authenticated "$S" "update profiles set id_type='national' where id='$R'; select review_account('$R', true);"
ok  "resident saves ID type and both photos" authenticated "$R" "update profiles set id_type='national', id_front_path='$R/id-front-1.jpg', id_back_path='$R/id-back-1.jpg' where id='$R';"
err "unknown ID type refused" authenticated "$O" "update profiles set id_type='library-card' where id='$O';"
eq  "resident cannot read other profiles" authenticated "$R" "select count(*) from profiles where id <> '$R';" "0"
eq  "staff reads all profiles" authenticated "$S" "select count(*) from profiles;" "4"
err "reject needs a reason" authenticated "$S" "select review_account('$R', false, '  ');"
ok  "staff rejects with reason" authenticated "$S" "select review_account('$R', false, 'ID is blurry');"
eq  "resident sees reject reason" authenticated "$R" "select reject_reason from profiles where id='$R';" "ID is blurry"
ok  "resident resubmits" authenticated "$R" "select resubmit_account();"
ok  "staff approves" authenticated "$S" "select review_account('$R', true);"
err "approved resident cannot rename self" authenticated "$R" "update profiles set full_name='Someone Else' where id='$R';"
err "approved resident cannot swap ID photos" authenticated "$R" "update profiles set id_front_path='$R/other.jpg' where id='$R';"

echo "Passport needs no back photo"
ok  "resident saves passport with front only" authenticated "$O" "update profiles set id_type='passport', id_front_path='$O/p.jpg' where id='$O';"
ok  "passport with front only can be approved" authenticated "$S" "select review_account('$O', true);"

echo "Requests"
err "cannot request for another user" authenticated "$O" "insert into requests (resident_id,type,purpose) values ('$R','residency','x y z');"
ok  "approved resident requests residency" authenticated "$R" "insert into requests (resident_id,type,purpose) values ('$R','residency','Job application');"
err "second open request of same type refused" authenticated "$R" "insert into requests (resident_id,type,purpose) values ('$R','residency','Another');"
err "cannot choose own ref number" authenticated "$R" "insert into requests (resident_id,type,purpose,ref_no) values ('$R','clearance','Employment','BC-FAKE');"
err "cannot edit request status directly" authenticated "$R" "update requests set status='approved' where resident_id='$R';"
err "cannot delete request directly" authenticated "$R" "delete from requests where resident_id='$R';"
eq  "ref number format" authenticated "$R" "select ref_no ~ '^BC-[0-9]{4}-[0-9]{5}\$' from requests where resident_id='$R';" "t"
eq  "other resident sees none of it" authenticated "$O" "select count(*) from requests;" "0"
err "resident cannot approve" authenticated "$R" "select review_request((select id from requests limit 1), true);"
err "reject request needs a reason" authenticated "$S" "select review_request((select id from requests limit 1), false);"

echo "Approval, certificate, QR"
ok  "staff approves request" authenticated "$S" "select review_request((select id from requests where type='residency'), true);"
eq  "request is approved" authenticated "$R" "select status from requests where type='residency';" "approved"
eq  "certificate issued with snapshot" authenticated "$S" "select cert_no ~ '^RES-[0-9]{4}-[0-9]{5}\$' and holder_name='Maria Santos' and valid_until = issued_on + 180 from certificates;" "t"
eq  "resident cannot read certificates table" authenticated "$R" "select count(*) from certificates;" "0"
err "approve twice refused" authenticated "$S" "select review_request((select id from requests where type='residency'), true);"
err "cannot release before ready" authenticated "$S" "select mark_released((select id from requests where type='residency'));"
ok  "mark ready" authenticated "$S" "select mark_ready((select id from requests where type='residency'));"
err "resident cannot cancel a ready request" authenticated "$R" "select cancel_request((select id from requests where type='residency'));"
ok  "mark released" authenticated "$S" "select mark_released((select id from requests where type='residency'));"

echo "Public verification"
CODE=$($PSQL -c "select verify_code from certificates;")
eq  "anon sees valid certificate" anon "" "select verify_certificate('$CODE')->>'state';" "valid"
eq  "code works lowercase with dashes" anon "" "select verify_certificate(lower(substr('$CODE',1,4)||'-'||substr('$CODE',5,4)||'-'||substr('$CODE',9,4)))->>'state';" "valid"
eq  "result has holder name" anon "" "select verify_certificate('$CODE')->>'holder_name';" "Maria Santos"
eq  "result has no address or birthdate" anon "" "select (verify_certificate('$CODE') ? 'holder_address') or (verify_certificate('$CODE') ? 'holder_birthdate');" "f"
eq  "unknown code" anon "" "select verify_certificate('NOPE00000000')->>'state';" "not_found"
eq  "empty code" anon "" "select verify_certificate('')->>'state';" "not_found"
err "anon cannot read certificates" anon "" "select count(*) from certificates;"
err "anon cannot read profiles" anon "" "select count(*) from profiles;"
$PSQL -c "update certificates set valid_until = current_date - 1;"
eq  "past valid_until shows expired" anon "" "select verify_certificate('$CODE')->>'state';" "expired"
err "revoke needs a reason" authenticated "$S" "select revoke_certificate((select id from requests where type='residency'), '');"
ok  "staff cancels certificate" authenticated "$S" "select revoke_certificate((select id from requests where type='residency'), 'Issued to wrong person');"
eq  "cancelled shows revoked and hides name" anon "" "select verify_certificate('$CODE')::text like '%revoked%' and verify_certificate('$CODE')::text not like '%Maria%';" "t"
ok  "resident can request again after cancel" authenticated "$R" "insert into requests (resident_id,type,purpose) values ('$R','residency','Scholarship');"

echo "Resident cancel and settings"
ok  "resident cancels own pending request" authenticated "$R" "select cancel_request((select id from requests where purpose='Scholarship'));"
eq  "staff cannot edit settings" authenticated "$S" "update settings set barangay_name='Hacked'; select barangay_name from settings;" "Sample"
ok  "admin edits settings" authenticated "$A" "update settings set barangay_name='Poblacion', validity_days=90;"
eq  "anyone can read settings" anon "" "select barangay_name from settings;" "Poblacion"

echo "Storage"
ok  "resident uploads into own folder" authenticated "$R" "insert into storage.objects (bucket_id,name) values ('ids','$R/id-2.jpg');"
err "resident cannot upload into another folder" authenticated "$R" "insert into storage.objects (bucket_id,name) values ('ids','$O/id-2.jpg');"
eq  "resident cannot read another's ID" authenticated "$O" "select count(*) from storage.objects where bucket_id='ids';" "0"
eq  "staff can read IDs" authenticated "$S" "select count(*) from storage.objects where bucket_id='ids';" "1"
err "staff cannot write logo" authenticated "$S" "insert into storage.objects (bucket_id,name) values ('branding','logo.png');"
ok  "admin writes logo" authenticated "$A" "insert into storage.objects (bucket_id,name) values ('branding','logo.png');"

echo; echo "passed: $pass  failed: $fail"; [ "$fail" -eq 0 ]
