-- 停止を伴うリリースの通しの確認用（テストだけ）。中身は使わない。
-- 確認の後は、このファイルを削除する。本番へは出さない。
create table guest_activity.release_stop_trial (
  id integer primary key,
  note text not null
);
alter table guest_activity.release_stop_trial enable row level security;
revoke all on guest_activity.release_stop_trial from public, anon, authenticated;
