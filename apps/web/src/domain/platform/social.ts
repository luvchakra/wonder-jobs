/**
 * WonderWorks' own social accounts, the one list every page draws from (owner, 2026-12-27: "every time a new social handle
 * is created, automatically go and update the landing page"). A new account is one line here; a network that isn't in
 * `SocialNetwork` yet also needs its mark in `components/brand/SocialLinks.tsx`.
 */
export type SocialNetwork = "instagram" | "youtube";

export const SOCIAL_ACCOUNTS: readonly { network: SocialNetwork; label: string; href: string }[] = [
  { network: "instagram", label: "Instagram", href: "https://www.instagram.com/wonderworksskillup/" },
  { network: "youtube", label: "YouTube", href: "https://www.youtube.com/@WonderWorksSkillUp" },
];
