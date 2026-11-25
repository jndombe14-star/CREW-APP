-- The old nearby_* functions returned exact coordinates; discover_people (blurred,
-- block/pause aware) replaces them.
drop function if exists nearby_professionals(double precision, double precision, double precision);
drop function if exists nearby_creators(double precision, double precision, double precision);
