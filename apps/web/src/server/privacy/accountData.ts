/**
 * Account data that deleting the tenant row does not reach: tables with no foreign key to `tenants`, so nothing
 * cascades. Each entry says what "Download my data" includes for it and how "Delete my account" removes it;
 * `subjectRights.ts` runs them all. A feature or module that stores a person's data in such a table adds its entry
 * here in the same PR (CLAUDE.md: Identity, tenant isolation and security).
 */
import { eraseHiring, exportHiring } from "../hiringAccount";
import { eraseCofounders, exportCofounders } from "../cofounders/account";
import { eraseContact, exportContact } from "../contact/exchange";
import { eraseSafety, exportSafety } from "../modules/safety";
import { eraseSent, exportSent } from "../sentAccount";
import { eraseMarketplace, exportMarketplace } from "../marketplace/account";
import { eraseNetwork, exportNetwork } from "../network/account";
import { eraseCourseInvites, exportCourseInvites } from "../skillup/catalogue";
import { erasePurchases, exportPurchases } from "../skillup/purchaseStore";
import { eraseCourseRequests, exportCourseRequests } from "../skillup/courseRequests";
import { erasePortfolio, exportPortfolio } from "../portfolio/portfolio";
import { eraseMemberSource, exportMemberSource } from "../memberSource";
import { eraseMemberNumber, exportMemberNumber } from "../network/founding";
import { eraseCommunities, exportCommunities } from "../network/communities";
import { eraseSuspension, exportSuspension } from "../suspensions";

export interface AccountData {
  /** The key this data has in the export. */
  key: string;
  export: (tenantId: string) => Promise<unknown>;
  erase: (tenantId: string) => Promise<void>;
  /**
   * Runs after every other entry has finished. The others run at the same time (WJ-1031: one after another, an empty
   * account's deletion took 16–30 s of database round trips), so an entry whose rows another entry also deletes waits
   * for them instead of racing them.
   */
  last?: boolean;
}

export const ACCOUNT_DATA: AccountData[] = [
  { key: "network", export: exportNetwork, erase: eraseNetwork },
  // Network communities and discussions: owned communities pass on, the person's posts go (WJ-835).
  { key: "communities", export: exportCommunities, erase: eraseCommunities },
  // The order they joined in, for the Founding member badge (it also cascades from the tenant row; the export needs it).
  { key: "memberNumber", export: exportMemberNumber, erase: eraseMemberNumber },
  // The portfolio page, its draft and its pictures (they also cascade from the tenant row; the export needs them).
  { key: "portfolio", export: exportPortfolio, erase: erasePortfolio },
  { key: "marketplace", export: exportMarketplace, erase: eraseMarketplace },
  // Hiring workspaces stay (owner, 2026-11-21): only the person's own part is handed on (hiringAccount.ts).
  { key: "hiring", export: exportHiring, erase: eraseHiring },
  { key: "cofounders", export: exportCofounders, erase: eraseCofounders },
  // Phone and email offered in any module's conversation, and those offered to the person.
  { key: "contact", export: exportContact, erase: eraseContact },
  // Reports and blocks in every module (module_reports, module_blocks), not only Network's and Buy & Sell's.
  // It deletes the same module_blocks and module_reports rows as network and marketplace do for their own module.
  { key: "safety", export: exportSafety, erase: eraseSafety, last: true },
  // What the person sent to companies and schools: Easy Apply applications, module requests, bookings (owner,
  // 2026-11-22: deleted with the account, with a full warning first).
  { key: "sent", export: exportSent, erase: eraseSent },
  // Skill Up courses an admin opened to chosen people, by email.
  { key: "courseInvites", export: exportCourseInvites, erase: eraseCourseInvites },
  // Skill Up courses bought. The payments themselves stay in the billing ledger, as the law asks.
  { key: "coursePurchases", export: exportPurchases, erase: erasePurchases },
  // Courses the person asked for in Skill Up (they also cascade from the tenant row; the export needs them).
  { key: "courseRequests", export: exportCourseRequests, erase: eraseCourseRequests },
  // Where they came from when they joined (it also goes with the sign-in identity; the export needs it).
  { key: "cameFrom", export: exportMemberSource, erase: eraseMemberSource },
  // A suspension by a platform admin: when and why (what the person is told); the name kept with it goes too.
  { key: "suspension", export: exportSuspension, erase: eraseSuspension },
];
