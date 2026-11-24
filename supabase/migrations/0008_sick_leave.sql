-- New enum values cannot be used in the same transaction that adds them.
alter type public.attendance_status add value if not exists 'sick_leave';
