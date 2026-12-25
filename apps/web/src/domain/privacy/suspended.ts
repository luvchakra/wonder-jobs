/** What a member route answers while the account is suspended ("Locked"). Nothing else uses it. */
export const SUSPENDED_STATUS = 423;
/** What the suspended person is told: when and why, never who reported them or which admin. */
export interface SuspendedNotice {
  since: string;
  reason: string;
}
