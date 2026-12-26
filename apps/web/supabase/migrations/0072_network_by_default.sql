-- Everyone is on the Network by default (owner, 2026-12-26: "The user should be added to the network by default with
-- the basic information you have"). `auto` marks a profile WonderWorks made from the member's basics (name, photo,
-- headline, place, skills): it follows their Career Profile until they save it themselves. Profiles members made are
-- not touched. Who left the network is kept in their own `wj.network` document, so nobody who left is added again.
alter table wonderjobs.network_profiles add column if not exists auto boolean not null default false;
notify pgrst, 'reload schema';
