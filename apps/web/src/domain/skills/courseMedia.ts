/**
 * Where WonderWorks' course videos are kept: a private Cloudflare R2 bucket, in WonderWorks' own account since 2026-12-25
 * (WJ-1411). Read by the server that signs links and by the CSP.
 */
export const COURSE_MEDIA_ORIGIN = "https://8a1b11f72e8a6bcdeb33757971f4bb39.r2.cloudflarestorage.com";
/** The account they moved from. Lessons play from it until the new account's key is set and works; remove it once the owner has deleted that bucket. */
export const COURSE_MEDIA_OLD_ORIGIN = "https://b894268132173e18d6dcd735bb6f7f84.r2.cloudflarestorage.com";
export const COURSE_MEDIA_BUCKET = "skillup-courses-media-apac";
