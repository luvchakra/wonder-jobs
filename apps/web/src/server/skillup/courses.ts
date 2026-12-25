import type { Course } from "@/domain/skills/courses";
import { listed } from "./written";
import { WRITTEN_COURSES } from "./written/index";

/**
 * WonderWorks' own courses (owner, 2026-12-23: "connect all these videos to that module"). Server-only: a draft's lessons
 * never reach a member's browser.
 *
 * Each lesson's `file` is its name in the private media bucket: `<slug>/<file>.mp4`, with captions at `<slug>/<file>.vtt`
 * (`courseMedia.ts` signs a short-lived link). A course opens to members when its `status` is "live" and the bucket's keys
 * are set in Admin → Platform keys, unless Admin → Courses says otherwise (`catalogue.ts`); an admin sees every course. This file is written from the recorded courses, so a new season is a
 * new entry here plus its files in the bucket. Courses to read are in `written/` and join the list at its end.
 */
export const COURSES: readonly Course[] = [
  {
    slug: "iam-season-1",
    title: "IAM Season 1",
    area: "Identity",
    summary: "Foundations of identity and access management: identities, the access lifecycle and governance.",
    level: "beginner",
    interests: ["identity", "cybersecurity"],
    skills: ["IAM", "Identity and Access Management", "Identity & Access Management", "Identity Management", "Access Management", "Identity Governance", "Identity Governance and Administration", "IGA", "Access Governance", "RBAC", "Role-Based Access Control", "MFA", "Multi-Factor Authentication"],
    status: "live",
    modules: [
      {
        title: "The basics",
        lessons: [
          { id: "1.1", title: "What identity and access management is", goal: "Explain IAM and its three questions.", seconds: 107, file: "1-1-what-identity-and-access-management-is" },
          { id: "1.2", title: "Identities and accounts", goal: "Tell an identity from an account, and identify orphaned and shared accounts.", seconds: 115, file: "1-2-identities-and-accounts" },
          { id: "1.3", title: "Authentication and MFA", goal: "Explain multi-factor authentication, and compare common sign-in methods.", seconds: 103, file: "1-3-authentication-and-mfa" },
          { id: "1.4", title: "Authorisation", goal: "Read a permission clearly, and compare roles, attributes and direct access.", seconds: 110, file: "1-4-authorisation" },
        ],
      },
      {
        title: "The access lifecycle",
        lessons: [
          { id: "2.1", title: "Joiners", goal: "Plan first-day access that is ready on time and limited to what's needed.", seconds: 110, file: "2-1-joiners" },
          { id: "2.2", title: "Movers", goal: "Handle a job change without leaving old access in place.", seconds: 105, file: "2-2-movers" },
          { id: "2.3", title: "Leavers", goal: "Remove all access on time, including access that is easy to miss.", seconds: 113, file: "2-3-leavers" },
          { id: "2.4", title: "Access requests and approvals", goal: "Design a request process that supports a proper decision.", seconds: 111, file: "2-4-access-requests-and-approvals" },
        ],
      },
      {
        title: "Governance",
        lessons: [
          { id: "3.1", title: "Least privilege and roles", goal: "Apply least privilege, and design roles that remain useful.", seconds: 109, file: "3-1-least-privilege-and-roles" },
          { id: "3.2", title: "Access reviews", goal: "Run a review that removes access people no longer need.", seconds: 107, file: "3-2-access-reviews" },
          { id: "3.3", title: "Segregation of duties", goal: "Identify access combinations that let one person commit and hide fraud.", seconds: 109, file: "3-3-segregation-of-duties" },
          { id: "3.4", title: "Non-human identities and AI agents", goal: "Apply the access lifecycle to service accounts, keys and AI agents.", seconds: 118, file: "3-4-non-human-identities-and-ai-agents" },
        ],
      },
    ],
  },
  {
    slug: "iam-season-2",
    title: "IAM Season 2",
    area: "Identity",
    summary: "Intermediate: single sign-on, sessions, connecting applications, conditional access and passkeys.",
    level: "intermediate",
    interests: ["identity", "cybersecurity"],
    skills: ["SSO", "Single Sign-On", "SAML", "OAuth", "OAuth 2.0", "OpenID Connect", "OIDC", "SCIM", "Conditional Access", "Active Directory", "Microsoft Entra ID", "Azure Active Directory"],
    status: "live",
    modules: [
      {
        title: "Sign-in and sessions",
        lessons: [
          { id: "1.1", title: "Where identities live", goal: "Explain the role of a directory, and why one trusted record of each person matters.", seconds: 118, file: "1-1-where-identities-live" },
          { id: "1.2", title: "How single sign-on works", goal: "Describe each step of a single sign-on, and list the checks an application must make.", seconds: 131, file: "1-2-how-single-sign-on-works" },
          { id: "1.3", title: "When an app asks for permission", goal: "Evaluate an application's permission request, and control who can approve it.", seconds: 114, file: "1-3-when-an-app-asks-for-permission" },
          { id: "1.4", title: "Sessions and tokens", goal: "Set suitable session lengths, and end a session when required.", seconds: 116, file: "1-4-sessions-and-tokens" },
        ],
      },
      {
        title: "Applications and access",
        lessons: [
          { id: "2.1", title: "Connect an application", goal: "Choose a connection method, and test that it adds, changes and removes access.", seconds: 125, file: "2-1-connect-an-application" },
          { id: "2.2", title: "Match accounts to people", goal: "Build matching rules that link accounts safely, and resolve those that don't match.", seconds: 111, file: "2-2-match-accounts-to-people" },
          { id: "2.3", title: "Conditional access", goal: "Use facts about a sign-in to allow it, request more proof, or block it.", seconds: 116, file: "2-3-conditional-access" },
          { id: "2.4", title: "Roll out passkeys", goal: "Plan a passkey rollout, including lost devices and account recovery.", seconds: 122, file: "2-4-roll-out-passkeys" },
        ],
      },
    ],
  },
  {
    slug: "iam-season-3",
    title: "IAM Season 3",
    area: "Identity",
    summary: "Advanced: privileged access, machine identities, central policy, identity attacks and recovery.",
    level: "advanced",
    interests: ["identity", "cybersecurity"],
    skills: ["PAM", "Privileged Access Management", "Privileged Access", "Zero Trust", "Identity Security", "Policy as Code", "Secrets Management"],
    status: "live",
    modules: [
      {
        title: "Advanced controls",
        lessons: [
          { id: "1.1", title: "Control privileged access", goal: "Protect administrator access with a vault, limited duration and recorded activity.", seconds: 119, file: "1-1-control-privileged-access" },
          { id: "1.2", title: "Machine identities at scale", goal: "Find, own and renew the keys and certificates that programs use.", seconds: 118, file: "1-2-machine-identities-at-scale" },
          { id: "1.3", title: "Rules in one place", goal: "Move access decisions out of each application and into a central, tested policy.", seconds: 118, file: "1-3-rules-in-one-place" },
          { id: "1.4", title: "Access that reacts", goal: "Explain how systems share security events and end risky sessions quickly.", seconds: 119, file: "1-4-access-that-reacts" },
        ],
      },
      {
        title: "Attack, recovery and leadership",
        lessons: [
          { id: "2.1", title: "How attackers use identity", goal: "Recognise four common identity attacks, and the control that prevents each one.", seconds: 115, file: "2-1-how-attackers-use-identity" },
          { id: "2.2", title: "When an account is taken", goal: "Respond to a compromised account in the correct order, and confirm that the attacker is removed.", seconds: 112, file: "2-2-when-an-account-is-taken" },
          { id: "2.3", title: "When identity goes down", goal: "Prepare for an identity system outage, and recover in a controlled order.", seconds: 119, file: "2-3-when-identity-goes-down" },
          { id: "2.4", title: "Lead an identity programme", goal: "Prioritise the work, measure progress, and explain it to business leaders.", seconds: 118, file: "2-4-lead-an-identity-programme" },
        ],
      },
    ],
  },
  {
    slug: "identity-for-ai-agents",
    title: "Identity for AI Agents",
    area: "Identity",
    summary: "Give AI agents their own identity, access for one task, and a way to stop them.",
    level: "intermediate",
    interests: ["identity", "cybersecurity", "ai"],
    skills: ["AI Agent Security"],
    status: "live",
    modules: [
      {
        title: "Identity and access",
        lessons: [
          { id: "1.1", title: "What makes an agent different", goal: "Tell an AI agent from a chatbot or a script, and explain why it needs its own controls.", seconds: 116, file: "1-1-what-makes-an-agent-different" },
          { id: "1.2", title: "An identity of its own", goal: "Give an agent its own identity, owner and record instead of a borrowed login.", seconds: 110, file: "1-2-an-identity-of-its-own" },
          { id: "1.3", title: "Acting on someone's behalf", goal: "Limit an agent to what both it and its user are allowed to do.", seconds: 108, file: "1-3-acting-on-someones-behalf" },
          { id: "1.4", title: "Access for one task", goal: "Replace standing access with small, short-lived permissions.", seconds: 105, file: "1-4-access-for-one-task" },
        ],
      },
      {
        title: "Control and oversight",
        lessons: [
          { id: "2.1", title: "Prompt injection", goal: "Explain prompt injection, and limit the damage it can cause.", seconds: 109, file: "2-1-prompt-injection" },
          { id: "2.2", title: "Rules outside the model", goal: "Enforce access decisions in a separate system that the agent can't influence.", seconds: 102, file: "2-2-rules-outside-the-model" },
          { id: "2.3", title: "When to ask a person", goal: "Choose which actions need approval, and make each approval meaningful.", seconds: 107, file: "2-3-when-to-ask-a-person" },
          { id: "2.4", title: "Monitor, stop and retire an agent", goal: "Keep evidence, stop an agent quickly, and close it down correctly.", seconds: 102, file: "2-4-monitor-stop-and-retire-an-agent" },
        ],
      },
    ],
  },
  {
    slug: "identity-for-ai-agents-season-2",
    title: "Identity for AI Agents Season 2",
    area: "Identity",
    summary: "Run AI agents safely across a company: registration, delegation, monitoring and response.",
    level: "advanced",
    interests: ["identity", "cybersecurity", "ai"],
    skills: ["AI Agent Security", "Workload Identity", "Non-Human Identity"],
    status: "live",
    modules: [
      {
        title: "Connect and authorise",
        lessons: [
          { id: "1.1", title: "How a platform vouches for an agent", goal: "Explain how a platform verifies a running agent and gives it a short-lived identity.", seconds: 109, file: "1-1-how-a-platform-vouches-for-an-agent" },
          { id: "1.2", title: "OAuth for agents: whose access is it?", goal: "Choose between an agent's own access and access on behalf of a user.", seconds: 111, file: "1-2-oauth-for-agents-whose-access-is-it" },
          { id: "1.3", title: "Token exchange, audience and scope", goal: "Exchange a user's token for a narrower one, and check it correctly at the API.", seconds: 104, file: "1-3-token-exchange-audience-and-scope" },
          { id: "1.4", title: "Connect tools with MCP-style authorisation", goal: "Connect an agent to a remote tool server without sharing or forwarding tokens.", seconds: 112, file: "1-4-connect-tools-with-mcp-style-authorisation" },
        ],
      },
      {
        title: "Operate and respond",
        lessons: [
          { id: "2.1", title: "Fine-grained policy for agent actions", goal: "Write, test and introduce a policy that decides on each individual action.", seconds: 108, file: "2-1-fine-grained-policy-for-agent-actions" },
          { id: "2.2", title: "Multi-agent chains and delegated limits", goal: "Keep authority, evidence and control intact when one agent calls another.", seconds: 106, file: "2-2-multi-agent-chains-and-delegated-limits" },
          { id: "2.3", title: "Discover and govern agents at scale", goal: "Find unregistered agents, classify them by risk, and automate their governance.", seconds: 109, file: "2-3-discover-and-govern-agents-at-scale" },
          { id: "2.4", title: "Measure, audit and mature the programme", goal: "Choose useful measures, test the evidence, and plan the next stage of improvement.", seconds: 108, file: "2-4-measure-audit-and-mature-the-programme" },
        ],
      },
    ],
  },
  {
    slug: "ai-automation-season-1",
    title: "AI Automation Season 1",
    area: "AI at work",
    summary: "Build workflows with AI steps, without code: map, build, test and launch.",
    level: "beginner",
    interests: ["ai", "operations"],
    skills: ["Workflow Automation", "Process Automation", "Business Process Automation", "No-Code", "Low-Code", "AI Automation"],
    status: "live",
    modules: [
      {
        title: "Understand automation",
        lessons: [
          { id: "1.1", title: "What workflow automation is", goal: "Explain workflow automation, and tell a fixed workflow from an AI step and an AI agent.", seconds: 119, file: "1-1-what-workflow-automation-is" },
          { id: "1.2", title: "Map a process before you automate", goal: "Document a process clearly enough to automate it.", seconds: 108, file: "1-2-map-a-process-before-you-automate" },
          { id: "1.3", title: "Triggers, actions and conditions", goal: "Use the building blocks of a no-code workflow correctly.", seconds: 115, file: "1-3-triggers-actions-and-conditions" },
          { id: "1.4", title: "Where AI fits in a workflow", goal: "Decide when to use a rule and when to use an AI step.", seconds: 111, file: "1-4-where-ai-fits-in-a-workflow" },
        ],
      },
      {
        title: "Build a workflow",
        lessons: [
          { id: "2.1", title: "Build your first workflow", goal: "Build a workflow that records a form, applies a rule and sends a notification.", seconds: 107, file: "2-1-build-your-first-workflow" },
          { id: "2.2", title: "Add an AI step", goal: "Write a clear instruction for an AI step, and validate its output.", seconds: 119, file: "2-2-add-an-ai-step" },
          { id: "2.3", title: "Handle errors and exceptions", goal: "Detect failures, recover safely, and make sure that no item is lost.", seconds: 106, file: "2-3-handle-errors-and-exceptions" },
          { id: "2.4", title: "Test, launch and maintain", goal: "Launch a workflow safely, document it, and measure the result.", seconds: 93, file: "2-4-test-launch-and-maintain" },
        ],
      },
    ],
  },
  {
    slug: "ai-automation-season-2",
    title: "AI Automation Season 2",
    area: "AI at work",
    summary: "Build an AI agent without code: instructions, tools, knowledge, testing and approval.",
    level: "intermediate",
    interests: ["ai", "operations"],
    skills: ["AI Agents", "Agentic AI", "AI Agent Development"],
    status: "live",
    modules: [
      {
        title: "Build an agent",
        lessons: [
          { id: "1.1", title: "What an AI agent is", goal: "Explain what an AI agent is, and decide when to use one instead of a workflow.", seconds: 94, file: "1-1-what-an-ai-agent-is" },
          { id: "1.2", title: "Write an agent's instructions", goal: "Write clear instructions that define an agent's role, rules and limits.", seconds: 104, file: "1-2-write-an-agents-instructions" },
          { id: "1.3", title: "Connect tools and data", goal: "Give an agent the tools it needs, with the minimum access.", seconds: 84, file: "1-3-connect-tools-and-data" },
          { id: "1.4", title: "Give an agent reliable knowledge", goal: "Prepare the documents that an agent uses, and require it to show its sources.", seconds: 90, file: "1-4-give-an-agent-reliable-knowledge" },
        ],
      },
      {
        title: "Control and launch",
        lessons: [
          { id: "2.1", title: "Require human approval", goal: "Add approval steps that allow a person to make a real decision.", seconds: 85, file: "2-1-require-human-approval" },
          { id: "2.2", title: "Test and evaluate an agent", goal: "Create a test set, score the results, and decide whether an agent is ready.", seconds: 85, file: "2-2-test-and-evaluate-an-agent" },
          { id: "2.3", title: "Protect an agent from misuse", goal: "Identify how an agent can be manipulated, and limit the possible damage.", seconds: 88, file: "2-3-protect-an-agent-from-misuse" },
          { id: "2.4", title: "Launch and supervise an agent", goal: "Introduce an agent in stages, monitor it, and know when to stop it.", seconds: 92, file: "2-4-launch-and-supervise-an-agent" },
        ],
      },
    ],
  },
  {
    slug: "ai-automation-season-3",
    title: "AI Automation Season 3",
    area: "AI at work",
    summary: "Run automation across a company: choose projects, monitor, secure and govern them.",
    level: "advanced",
    interests: ["ai", "operations"],
    skills: ["Intelligent Automation", "Automation Strategy", "Intelligent Document Processing"],
    status: "live",
    modules: [
      {
        title: "Automate real work",
        lessons: [
          { id: "1.1", title: "Choose what to automate", goal: "Collect ideas, score them, and select the best automation projects for a company.", seconds: 85, file: "1-1-choose-what-to-automate" },
          { id: "1.2", title: "Process documents and invoices", goal: "Extract data from documents, check it, and send exceptions to a person.", seconds: 89, file: "1-2-process-documents-and-invoices" },
          { id: "1.3", title: "Automate customer support", goal: "Classify enquiries, answer simple ones, and transfer the others to a person.", seconds: 94, file: "1-3-automate-customer-support" },
          { id: "1.4", title: "Workflows with several agents", goal: "Divide a complex task between agents, with clear roles and controls.", seconds: 88, file: "1-4-workflows-with-several-agents" },
        ],
      },
      {
        title: "Manage it in a company",
        lessons: [
          { id: "2.1", title: "Monitor quality and cost", goal: "Track the performance of every automation, and act when a measure changes.", seconds: 84, file: "2-1-monitor-quality-and-cost" },
          { id: "2.2", title: "Security and access control", goal: "Protect the accounts, data and connections that automations use.", seconds: 83, file: "2-2-security-and-access-control" },
          { id: "2.3", title: "Ownership and governance", goal: "Define who owns each automation, and which rules apply.", seconds: 87, file: "2-3-ownership-and-governance" },
          { id: "2.4", title: "Lead an automation programme", goal: "Plan, communicate and measure automation across a company.", seconds: 95, file: "2-4-lead-an-automation-programme" },
        ],
      },
    ],
  },
  {
    slug: "ai-governance-foundations",
    title: "AI Governance Foundations",
    area: "AI at work",
    summary: "Know what AI a company uses, sort it by risk and stay answerable for it.",
    level: "beginner",
    interests: ["ai", "privacy"],
    skills: ["AI Governance", "Responsible AI", "AI Risk Management", "AI Ethics"],
    status: "live",
    modules: [
      {
        title: "Know and sort",
        lessons: [
          { id: "1.1", title: "Why AI needs governance", goal: "Explain who decides, who checks and who is accountable for an AI system.", seconds: 89, file: "1-1-why-ai-needs-governance" },
          { id: "1.2", title: "Know what AI you have", goal: "Build an AI inventory, including tools that staff adopted themselves.", seconds: 82, file: "1-2-know-what-ai-you-have" },
          { id: "1.3", title: "Sort by risk", goal: "Classify AI uses by their possible effect on people.", seconds: 93, file: "1-3-sort-by-risk" },
          { id: "1.4", title: "The rules in plain words", goal: "Understand the EU AI Act, India's rules and ISO 42001.", seconds: 98, file: "1-4-the-rules-in-plain-words" },
        ],
      },
      {
        title: "Run it",
        lessons: [
          { id: "2.1", title: "Roles and a usable policy", goal: "Assign owners, and write a one-page AI policy.", seconds: 89, file: "2-1-roles-and-a-usable-policy" },
          { id: "2.2", title: "Check before you use it", goal: "Run an impact assessment and a simple fairness test.", seconds: 84, file: "2-2-check-before-you-use-it" },
          { id: "2.3", title: "Keep people in charge", goal: "Design human review, transparency and a way to appeal.", seconds: 88, file: "2-3-keep-people-in-charge" },
          { id: "2.4", title: "Watch, record, improve", goal: "Monitor a live system, and prepare for an audit.", seconds: 90, file: "2-4-watch-record-improve" },
        ],
      },
    ],
  },
  {
    slug: "ai-governance-season-2",
    title: "AI Governance Season 2",
    area: "AI at work",
    summary: "Run an AI management system: impact assessments, bias tests, documents, audits and board reports.",
    level: "intermediate",
    interests: ["ai", "privacy"],
    skills: ["ISO 42001", "AI Audit", "AI Risk Assessment"],
    status: "live",
    modules: [
      {
        title: "Assess and document",
        lessons: [
          { id: "1.1", title: "Set up an AI management system", goal: "Turn separate AI rules into one management system with a clear scope.", seconds: 104, file: "1-1-set-up-an-ai-management-system" },
          { id: "1.2", title: "Complete an impact assessment", goal: "Work through a full example, from the description to a signed decision.", seconds: 103, file: "1-2-complete-an-impact-assessment" },
          { id: "1.3", title: "Test for bias with simple measures", goal: "Calculate three fairness measures, and know what each one can't show.", seconds: 111, file: "1-3-test-for-bias-with-simple-measures" },
          { id: "1.4", title: "Document models and data", goal: "Write a short model card and a data sheet that other people can use.", seconds: 102, file: "1-4-document-models-and-data" },
        ],
      },
      {
        title: "Oversee and improve",
        lessons: [
          { id: "2.1", title: "Transparency notices and labels", goal: "Write a clear AI notice, and label AI content correctly.", seconds: 108, file: "2-1-transparency-notices-and-labels" },
          { id: "2.2", title: "Govern general-purpose AI and agents", goal: "Approve each use of a general model, and set the freedom that an agent has.", seconds: 104, file: "2-2-govern-general-purpose-ai-and-agents" },
          { id: "2.3", title: "Prepare for an AI audit", goal: "Collect the right evidence, answer an auditor well, and close the findings.", seconds: 100, file: "2-3-prepare-for-an-ai-audit" },
          { id: "2.4", title: "Report to the board and improve", goal: "Set limits with the board, report against them, and correct the causes.", seconds: 104, file: "2-4-report-to-the-board-and-improve" },
        ],
      },
    ],
  },
  {
    slug: "ai-governance-season-3",
    title: "AI Governance Season 3",
    area: "AI at work",
    summary: "Govern AI across countries and suppliers, monitor it, handle incidents and plan three years ahead.",
    level: "advanced",
    interests: ["ai", "privacy"],
    skills: ["AI Governance Strategy", "Model Monitoring", "AI Policy"],
    status: "live",
    modules: [
      {
        title: "Set the rules",
        lessons: [
          { id: "1.1", title: "Govern AI across several countries", goal: "Build one global baseline for AI, and add local rules without creating confusion.", seconds: 111, file: "1-1-govern-ai-across-several-countries" },
          { id: "1.2", title: "Set risk appetite and approval levels", goal: "Turn a statement about acceptable risk into clear levels of approval.", seconds: 109, file: "1-2-set-risk-appetite-and-approval-levels" },
          { id: "1.3", title: "Monitor drift, complaints and overrides", goal: "Calculate three monitoring signals, and decide when to act.", seconds: 115, file: "1-3-monitor-drift-complaints-and-overrides" },
          { id: "1.4", title: "Govern AI from many suppliers", goal: "Control purchased and embedded AI when you have too many suppliers to review equally.", seconds: 108, file: "1-4-govern-ai-from-many-suppliers" },
        ],
      },
      {
        title: "Lead the programme",
        lessons: [
          { id: "2.1", title: "Report AI incidents and put them right", goal: "Create a simple reporting process, and correct the result for everyone affected.", seconds: 120, file: "2-1-report-ai-incidents-and-put-them-right" },
          { id: "2.2", title: "Prepare the workforce", goal: "Define skills for each role, check that training works, and consult staff early.", seconds: 118, file: "2-2-prepare-the-workforce" },
          { id: "2.3", title: "Make independent review work", goal: "Set up independent checks and an ethics committee with real authority.", seconds: 119, file: "2-3-make-independent-review-work" },
          { id: "2.4", title: "Plan a three-year governance roadmap", goal: "Create a realistic three-year plan, with priorities, resources and decision points.", seconds: 103, file: "2-4-plan-a-three-year-governance-roadmap" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-marketing",
    title: "AI for Marketing",
    area: "AI at work",
    summary: "Use AI in marketing work, with checks before anything is published.",
    level: "beginner",
    interests: ["ai", "marketing"],
    skills: ["AI Marketing", "AI in Marketing"],
    status: "live",
    modules: [
      {
        title: "Start well",
        lessons: [
          { id: "1.1", title: "What AI does well, and badly", goal: "Choose marketing tasks that suit AI, and identify those that don't.", seconds: 88, file: "1-1-what-ai-does-well-and-badly" },
          { id: "1.2", title: "Write a brief AI can follow", goal: "Turn a vague request into a brief that produces a usable draft.", seconds: 85, file: "1-2-write-a-brief-ai-can-follow" },
          { id: "1.3", title: "Keep your brand's voice", goal: "Write a short voice guide, and use it to keep AI drafts consistent.", seconds: 85, file: "1-3-keep-your-brands-voice" },
          { id: "1.4", title: "Check before you publish", goal: "Find incorrect facts, risky claims and copied work before publication.", seconds: 83, file: "1-4-check-before-you-publish" },
        ],
      },
      {
        title: "Use it in campaigns",
        lessons: [
          { id: "2.1", title: "Learn from customers' words", goal: "Use AI to analyse reviews and comments, and check the results.", seconds: 84, file: "2-1-learn-from-customers-words" },
          { id: "2.2", title: "One idea, many formats", goal: "Adapt one strong piece of content into posts, emails and scripts.", seconds: 82, file: "2-2-one-idea-many-formats" },
          { id: "2.3", title: "AI images, consent and labels", goal: "Use AI images and voices honestly, with permission and clear labels.", seconds: 94, file: "2-3-ai-images-consent-and-labels" },
          { id: "2.4", title: "Test, measure, repeat", goal: "Compare versions fairly, and create a weekly routine.", seconds: 92, file: "2-4-test-measure-repeat" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-hr",
    title: "AI for HR",
    area: "AI at work",
    summary: "Use AI in hiring and HR fairly, with a person making each decision.",
    level: "beginner",
    interests: ["ai", "hr"],
    skills: ["AI in HR", "HR Technology"],
    status: "live",
    modules: [
      {
        title: "Start well",
        lessons: [
          { id: "1.1", title: "What AI does well, and badly, in HR", goal: "Choose HR tasks that suit AI, and keep decisions about people with people.", seconds: 90, file: "1-1-what-ai-does-well-and-badly-in-hr" },
          { id: "1.2", title: "Write a brief AI can follow", goal: "Turn a vague request into a brief that produces a usable job post.", seconds: 87, file: "1-2-write-a-brief-ai-can-follow" },
          { id: "1.3", title: "Fair and clear job posts", goal: "Write posts in plain language, with real requirements and no biased wording.", seconds: 96, file: "1-3-fair-and-clear-job-posts" },
          { id: "1.4", title: "Check before you send", goal: "Find incorrect facts, accidental promises, policy errors and private data.", seconds: 91, file: "1-4-check-before-you-send" },
        ],
      },
      {
        title: "Use it with people",
        lessons: [
          { id: "2.1", title: "Screening without unfairness", goal: "Use AI to organise applications, compare groups, and keep the decision with a person.", seconds: 109, file: "2-1-screening-without-unfairness" },
          { id: "2.2", title: "Better interviews", goal: "Ask structured questions, take notes with consent, and score against criteria.", seconds: 102, file: "2-2-better-interviews" },
          { id: "2.3", title: "Answer staff questions from policy", goal: "Base answers on current sources, and send sensitive cases to a person.", seconds: 97, file: "2-3-answer-staff-questions-from-policy" },
          { id: "2.4", title: "Measure and improve", goal: "Measure time, quality and candidate experience, and create a weekly routine.", seconds: 93, file: "2-4-measure-and-improve" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-finance",
    title: "AI for Finance",
    area: "AI at work",
    summary: "Use AI in finance work, with controls on numbers and confidential figures.",
    level: "beginner",
    interests: ["ai", "finance"],
    skills: ["AI in Finance"],
    status: "live",
    modules: [
      {
        title: "Start well",
        lessons: [
          { id: "1.1", title: "What AI does well and badly with money", goal: "Use AI for text and patterns, and keep calculations in a spreadsheet.", seconds: 90, file: "1-1-what-ai-does-well-and-badly-with-money" },
          { id: "1.2", title: "Write a brief AI can follow", goal: "Turn a vague request into a brief that produces a usable variance note.", seconds: 87, file: "1-2-write-a-brief-ai-can-follow" },
          { id: "1.3", title: "Formulas and spreadsheets", goal: "Ask AI for a formula instead of a number, and test it on a small example.", seconds: 92, file: "1-3-formulas-and-spreadsheets" },
          { id: "1.4", title: "Check before you share", goal: "Find incorrect totals, mixed periods and invented figures before anyone acts on them.", seconds: 87, file: "1-4-check-before-you-share" },
        ],
      },
      {
        title: "Use it with numbers",
        lessons: [
          { id: "2.1", title: "Invoices and matching", goal: "Let AI read, let rules match, and let a person approve each payment.", seconds: 93, file: "2-1-invoices-and-matching" },
          { id: "2.2", title: "Month-end notes and reports", goal: "Explain why figures changed, using evidence, and write for the reader.", seconds: 82, file: "2-2-month-end-notes-and-reports" },
          { id: "2.3", title: "Confidential numbers and controls", goal: "Keep sensitive figures in approved tools, and maintain your financial controls.", seconds: 90, file: "2-3-confidential-numbers-and-controls" },
          { id: "2.4", title: "Measure and improve", goal: "Measure time saved and errors found, and create a reliable routine.", seconds: 85, file: "2-4-measure-and-improve" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-sales",
    title: "AI for Sales",
    area: "AI at work",
    summary: "Use AI for research, preparation, follow-ups and proposals.",
    level: "beginner",
    interests: ["ai", "sales"],
    skills: ["AI in Sales"],
    status: "live",
    modules: [
      {
        title: "Start well",
        lessons: [
          { id: "1.1", title: "What AI does well, and badly", goal: "Choose the sales tasks that suit AI, and keep the ones that need you.", seconds: 88, file: "1-1-what-ai-does-well-and-badly" },
          { id: "1.2", title: "Write a brief AI can follow", goal: "Brief AI for a first email that a busy buyer will read.", seconds: 80, file: "1-2-write-a-brief-ai-can-follow" },
          { id: "1.3", title: "Research a customer properly", goal: "Prepare a one-page customer summary from public sources, and verify each statement.", seconds: 86, file: "1-3-research-a-customer-properly" },
          { id: "1.4", title: "Check before you send", goal: "Find invented facts, risky promises, unsuitable tone and private data.", seconds: 85, file: "1-4-check-before-you-send" },
        ],
      },
      {
        title: "Use it with customers",
        lessons: [
          { id: "2.1", title: "Prepare for a call", goal: "Plan your questions and answers, and practise with AI as the buyer.", seconds: 85, file: "2-1-prepare-for-a-call" },
          { id: "2.2", title: "Notes and follow-ups", goal: "Turn a call into clear next steps, with permission and without errors.", seconds: 87, file: "2-2-notes-and-follow-ups" },
          { id: "2.3", title: "Proposals that fit", goal: "Write a short proposal based on the customer's problem, with figures you can explain.", seconds: 85, file: "2-3-proposals-that-fit" },
          { id: "2.4", title: "Measure and improve", goal: "Send fewer, more relevant messages, and measure the results that matter.", seconds: 86, file: "2-4-measure-and-improve" },
        ],
      },
    ],
  },
  {
    slug: "prompt-writing-for-work",
    title: "Prompt Writing for Work",
    area: "AI at work",
    summary: "Write clear requests to AI tools, improve the answers and reuse what works.",
    level: "beginner",
    interests: ["ai"],
    skills: ["Prompt Engineering", "Prompt Writing", "Generative AI", "ChatGPT"],
    status: "live",
    modules: [
      {
        title: "Write a clear prompt",
        lessons: [
          { id: "1.1", title: "What a prompt is, and why wording matters", goal: "Explain what a prompt is, and turn a vague request into a specific one.", seconds: 90, file: "1-1-what-a-prompt-is-and-why-wording-matters" },
          { id: "1.2", title: "The five parts of a clear prompt", goal: "Write a prompt with a role, a task, context, a format and limits.", seconds: 95, file: "1-2-the-five-parts-of-a-clear-prompt" },
          { id: "1.3", title: "Give useful context and examples", goal: "Select the context that a tool needs, and use examples to show the result you want.", seconds: 97, file: "1-3-give-useful-context-and-examples" },
          { id: "1.4", title: "Ask for the right format and length", goal: "Request a layout, a length and a tone that suit the reader.", seconds: 93, file: "1-4-ask-for-the-right-format-and-length" },
        ],
      },
      {
        title: "Improve and reuse",
        lessons: [
          { id: "2.1", title: "Break a complex task into steps", goal: "Divide a large task into smaller prompts, and check each result before you continue.", seconds: 91, file: "2-1-break-a-complex-task-into-steps" },
          { id: "2.2", title: "Improve an answer with feedback", goal: "Give precise feedback that corrects a draft without losing its good parts.", seconds: 93, file: "2-2-improve-an-answer-with-feedback" },
          { id: "2.3", title: "Check answers and protect private data", goal: "Find errors and invented facts in an answer, and keep private data out of your prompts.", seconds: 104, file: "2-3-check-answers-and-protect-private-data" },
          { id: "2.4", title: "Build a reusable prompt library", goal: "Turn your best prompts into tested templates that you and your team can reuse.", seconds: 97, file: "2-4-build-a-reusable-prompt-library" },
        ],
      },
    ],
  },
  {
    slug: "advanced-prompt-writing",
    title: "Advanced Prompt Writing",
    area: "AI at work",
    summary: "Structured prompts, reliable output, long documents, prompt chains, scored tests and team libraries.",
    level: "intermediate",
    interests: ["ai"],
    skills: ["Advanced Prompt Engineering", "Prompt Testing", "LLM Evaluation"],
    status: "live",
    modules: [
      {
        title: "Get reliable output",
        lessons: [
          { id: "1.1", title: "Structure a prompt with sections and variables", goal: "Write a prompt with labelled sections, and use variables for the parts that change.", seconds: 100, file: "1-1-structure-a-prompt-with-sections-and-variables" },
          { id: "1.2", title: "Ask for structured output and check it", goal: "Request a table or JSON with defined fields, and check both the format and the values.", seconds: 117, file: "1-2-ask-for-structured-output-and-check-it" },
          { id: "1.3", title: "Work with long documents: quote, then answer", goal: "Ask for exact quotes before an answer, and verify them in the original document.", seconds: 108, file: "1-3-work-with-long-documents-quote-then-answer" },
          { id: "1.4", title: "Write prompts for reasoning tasks", goal: "State criteria and steps for a decision, and check the result independently.", seconds: 105, file: "1-4-write-prompts-for-reasoning-tasks" },
        ],
      },
      {
        title: "Test and scale",
        lessons: [
          { id: "2.1", title: "Build a chain of prompts with checks", goal: "Connect prompts in a chain, and place a check at each handoff.", seconds: 113, file: "2-1-build-a-chain-of-prompts-with-checks" },
          { id: "2.2", title: "Compare prompts with a scored test set", goal: "Score two versions of a prompt on the same cases, and choose between them with evidence.", seconds: 119, file: "2-2-compare-prompts-with-a-scored-test-set" },
          { id: "2.3", title: "Prompts for images, meetings and data", goal: "Write prompts for three common tasks, and handle consent and labels correctly.", seconds: 109, file: "2-3-prompts-for-images-meetings-and-data" },
          { id: "2.4", title: "Manage prompts in a team", goal: "Control versions, owners and safety for the prompts that a team shares.", seconds: 124, file: "2-4-manage-prompts-in-a-team" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-customer-support",
    title: "AI for Customer Support",
    area: "AI at work",
    summary: "Use AI to draft replies, sort tickets and hand over to a person well.",
    level: "beginner",
    interests: ["ai", "support"],
    skills: ["Customer Support", "Customer Service", "Help Desk"],
    status: "live",
    modules: [
      {
        title: "Write better replies",
        lessons: [
          { id: "1.1", title: "What AI does well, and badly, in support", goal: "Choose the support tasks that suit AI, and keep the ones that need your judgement.", seconds: 96, file: "1-1-what-ai-does-well-and-badly-in-support" },
          { id: "1.2", title: "Draft replies with a clear brief", goal: "Give AI the facts, the outcome and the limits it needs to draft a usable reply.", seconds: 89, file: "1-2-draft-replies-with-a-clear-brief" },
          { id: "1.3", title: "Keep the tone right with upset customers", goal: "Reply to an upset customer with a specific apology, a clear action and suitable words.", seconds: 96, file: "1-3-keep-the-tone-right-with-upset-customers" },
          { id: "1.4", title: "Check before you send", goal: "Check every draft for wrong facts, unauthorised promises and private data.", seconds: 96, file: "1-4-check-before-you-send" },
        ],
      },
      {
        title: "Run the support desk",
        lessons: [
          { id: "2.1", title: "Sort and prioritise tickets", goal: "Use AI labels and simple priority rules, so that urgent customers are answered first.", seconds: 99, file: "2-1-sort-and-prioritise-tickets" },
          { id: "2.2", title: "Help articles and approved answers", goal: "Turn repeated questions into accurate help articles that people and AI can use.", seconds: 94, file: "2-2-help-articles-and-approved-answers" },
          { id: "2.3", title: "Chatbots and handing over to a person", goal: "Plan a clear handover, and continue a chatbot conversation without repeated questions.", seconds: 88, file: "2-3-chatbots-and-handing-over-to-a-person" },
          { id: "2.4", title: "Measure quality and improve", goal: "Review replies fairly, choose useful measures, and improve one thing each week.", seconds: 98, file: "2-4-measure-quality-and-improve" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-operations",
    title: "AI for Operations",
    area: "AI at work",
    summary: "Use AI for minutes, procedures, bottlenecks, project plans and supplier emails.",
    level: "beginner",
    interests: ["ai", "operations"],
    skills: ["Operations Management", "Process Improvement", "Project Coordination"],
    status: "live",
    modules: [
      {
        title: "Start well",
        lessons: [
          { id: "1.1", title: "What AI does well and badly in operations", goal: "Choose operations tasks that suit AI, and keep the decisions that need a person.", seconds: 88, file: "1-1-what-ai-does-well-and-badly-in-operations" },
          { id: "1.2", title: "Turn meetings into actions and minutes", goal: "Produce short minutes and a complete action list from meeting notes.", seconds: 93, file: "1-2-turn-meetings-into-actions-and-minutes" },
          { id: "1.3", title: "Write clear procedures with AI", goal: "Write a standard operating procedure that a new colleague can follow.", seconds: 92, file: "1-3-write-clear-procedures-with-ai" },
          { id: "1.4", title: "Check facts, dates and responsibilities", goal: "Find the errors in an AI draft before anyone acts on it.", seconds: 92, file: "1-4-check-facts-dates-and-responsibilities" },
        ],
      },
      {
        title: "Use it to improve work",
        lessons: [
          { id: "2.1", title: "Find delays and bottlenecks", goal: "Use simple process data to find the slowest stage, and investigate its cause.", seconds: 99, file: "2-1-find-delays-and-bottlenecks" },
          { id: "2.2", title: "Plan projects, risks and dependencies", goal: "Build a simple project plan with tasks, dependencies and prepared responses to risk.", seconds: 96, file: "2-2-plan-projects-risks-and-dependencies" },
          { id: "2.3", title: "Supplier emails, comparisons and follow-ups", goal: "Write clear supplier emails, compare quotations fairly, and follow up on time.", seconds: 104, file: "2-3-supplier-emails-comparisons-and-follow-ups" },
          { id: "2.4", title: "Measure and improve", goal: "Measure whether AI saves time without reducing quality, and follow a weekly routine.", seconds: 100, file: "2-4-measure-and-improve" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-small-business",
    title: "AI for Small Business",
    area: "AI at work",
    summary: "Use AI for listings, customer messages, marketing, invoices and a weekly routine.",
    level: "beginner",
    interests: ["ai", "marketing", "sales"],
    skills: ["Small Business Management", "Entrepreneurship"],
    status: "live",
    modules: [
      {
        title: "Win and serve customers",
        lessons: [
          { id: "1.1", title: "Where AI can save you time", goal: "Choose the first task in your business where AI can save time safely.", seconds: 89, file: "1-1-where-ai-can-save-you-time" },
          { id: "1.2", title: "Write product listings", goal: "Turn a short fact sheet into a clear and accurate product listing.", seconds: 93, file: "1-2-write-product-listings" },
          { id: "1.3", title: "Answer customer messages faster", goal: "Build a set of approved replies, and use AI to adapt them safely.", seconds: 97, file: "1-3-answer-customer-messages-faster" },
          { id: "1.4", title: "Plan a month of marketing", goal: "Create a one-month marketing plan that you have time to complete.", seconds: 84, file: "1-4-plan-a-month-of-marketing" },
        ],
      },
      {
        title: "Run the business",
        lessons: [
          { id: "2.1", title: "Quotes, invoices and reminders", goal: "Prepare clear quotes and invoices, and write polite payment reminders.", seconds: 97, file: "2-1-quotes-invoices-and-reminders" },
          { id: "2.2", title: "Understand your sales figures", goal: "Read a simple sales table, calculate profit, and ask AI useful questions.", seconds: 103, file: "2-2-understand-your-sales-figures" },
          { id: "2.3", title: "Stay safe and honest", goal: "Protect private data, recognise common scams, and avoid false claims and reviews.", seconds: 109, file: "2-3-stay-safe-and-honest" },
          { id: "2.4", title: "A simple weekly routine", goal: "Build a one-hour weekly routine with AI, and decide what to do next.", seconds: 90, file: "2-4-a-simple-weekly-routine" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-job-seekers",
    title: "AI for Job Seekers",
    area: "AI at work",
    summary: "Use AI honestly to read job posts, improve your resume, prepare for interviews and avoid scams.",
    level: "beginner",
    interests: ["ai"],
    skills: ["Resume Writing", "Interview Skills", "Job Search"],
    status: "live",
    modules: [
      {
        title: "Apply well",
        lessons: [
          { id: "1.1", title: "Where AI helps in a job search", goal: "Choose the job-search tasks that suit AI, and keep the ones that need you.", seconds: 89, file: "1-1-where-ai-helps-in-a-job-search" },
          { id: "1.2", title: "Read a job description properly", goal: "Identify what a job requires, and compare it honestly with your experience.", seconds: 91, file: "1-2-read-a-job-description-properly" },
          { id: "1.3", title: "Improve your resume truthfully", goal: "Use AI to make a resume clearer and more relevant without changing the facts.", seconds: 93, file: "1-3-improve-your-resume-truthfully" },
          { id: "1.4", title: "Write a short, specific cover letter", goal: "Write a cover letter or message that connects your real experience to one job.", seconds: 94, file: "1-4-write-a-short-specific-cover-letter" },
        ],
      },
      {
        title: "Interview and stay safe",
        lessons: [
          { id: "2.1", title: "Research a company before the interview", goal: "Prepare a one-page company summary, and write useful questions to ask.", seconds: 88, file: "2-1-research-a-company-before-the-interview" },
          { id: "2.2", title: "Practise your interview answers", goal: "Structure true answers in four parts, and use AI as a practice interviewer.", seconds: 95, file: "2-2-practise-your-interview-answers" },
          { id: "2.3", title: "Protect your data and spot fake offers", goal: "Limit the personal data you share, and check a job offer before you respond.", seconds: 105, file: "2-3-protect-your-data-and-spot-fake-offers" },
          { id: "2.4", title: "A weekly routine and salary preparation", goal: "Plan a manageable job-search week, and prepare for a salary discussion.", seconds: 105, file: "2-4-a-weekly-routine-and-salary-preparation" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-software-developers",
    title: "AI for Software Developers",
    area: "AI at work",
    summary: "Use AI coding tools with clear tasks, tests, careful review and safe team rules.",
    level: "intermediate",
    interests: ["development", "ai"],
    skills: ["AI-Assisted Development", "AI Coding Tools", "Code Review"],
    status: "live",
    modules: [
      {
        title: "Work with AI",
        lessons: [
          { id: "1.1", title: "What AI coding tools do well and badly", goal: "Decide which coding tasks to give to an AI tool, and which to keep under close control.", seconds: 94, file: "1-1-what-ai-coding-tools-do-well-and-badly" },
          { id: "1.2", title: "Write a clear coding task", goal: "Give an AI tool the context, constraints and acceptance criteria for a coding task.", seconds: 98, file: "1-2-write-a-clear-coding-task" },
          { id: "1.3", title: "Understand unfamiliar code with AI", goal: "Use an AI tool to explore code that you don't know, and verify each explanation.", seconds: 99, file: "1-3-understand-unfamiliar-code-with-ai" },
          { id: "1.4", title: "Write tests first", goal: "Write tests before the AI writes code, and use them to check the result.", seconds: 101, file: "1-4-write-tests-first" },
        ],
      },
      {
        title: "Review and control",
        lessons: [
          { id: "2.1", title: "Debug with evidence", goal: "Find the cause of a bug with an AI tool, using evidence instead of guesses.", seconds: 96, file: "2-1-debug-with-evidence" },
          { id: "2.2", title: "Review AI-written code", goal: "Review AI-written code for correctness, security, licences and invented packages.", seconds: 107, file: "2-2-review-ai-written-code" },
          { id: "2.3", title: "Work with coding agents", goal: "Supervise a coding agent with small tasks, version control and limited permissions.", seconds: 102, file: "2-3-work-with-coding-agents" },
          { id: "2.4", title: "Team rules, secrets and results", goal: "Agree team rules for AI coding tools, protect secrets, and measure whether the tools help.", seconds: 102, file: "2-4-team-rules-secrets-and-results" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-teachers",
    title: "AI for Teachers",
    area: "AI at work",
    summary: "Plan lessons, explain ideas at each level, write quizzes and give feedback, with clear rules for students.",
    level: "beginner",
    interests: ["ai"],
    skills: ["Teaching", "Lesson Planning", "Education Technology"],
    status: "live",
    modules: [
      {
        title: "Prepare lessons",
        lessons: [
          { id: "1.1", title: "Where AI helps a teacher", goal: "Decide which teaching tasks suit AI, and which decisions must stay with you.", seconds: 100, file: "1-1-where-ai-helps-a-teacher" },
          { id: "1.2", title: "Plan a lesson with AI", goal: "Produce a lesson plan with a clear objective, realistic timings and the right level.", seconds: 104, file: "1-2-plan-a-lesson-with-ai" },
          { id: "1.3", title: "Explain one idea at three levels", goal: "Create explanations and examples that suit students at different levels.", seconds: 104, file: "1-3-explain-one-idea-at-three-levels" },
          { id: "1.4", title: "Check AI materials before class", goal: "Check the facts, the answers and the suitability of any AI material before students see it.", seconds: 102, file: "1-4-check-ai-materials-before-class" },
        ],
      },
      {
        title: "Assess and guide",
        lessons: [
          { id: "2.1", title: "Write quizzes and marking criteria", goal: "Create questions that test your objective, and criteria that make marking consistent.", seconds: 98, file: "2-1-write-quizzes-and-marking-criteria" },
          { id: "2.2", title: "Give useful feedback faster", goal: "Turn your own notes into clear feedback, and keep every mark as your decision.", seconds: 99, file: "2-2-give-useful-feedback-faster" },
          { id: "2.3", title: "Students and AI: rules and honest work", goal: "Set clear rules for students, and respond fairly when you have a concern.", seconds: 101, file: "2-3-students-and-ai-rules-and-honest-work" },
          { id: "2.4", title: "Protect students' data and build a routine", goal: "Keep students' information private, and use AI safely in a simple weekly routine.", seconds: 104, file: "2-4-protect-students-data-and-build-a-routine" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-project-managers",
    title: "AI for Project Managers",
    area: "AI at work",
    summary: "Use AI for scope, estimates, risks, reports and change requests, with your judgement in charge.",
    level: "intermediate",
    interests: ["operations", "ai"],
    skills: ["Project Management", "Risk Management", "Project Planning"],
    status: "live",
    modules: [
      {
        title: "Plan the project",
        lessons: [
          { id: "1.1", title: "Which project tasks suit AI", goal: "Sort your project work into tasks that AI can draft, tasks it can support, and decisions you keep.", seconds: 105, file: "1-1-which-project-tasks-suit-ai" },
          { id: "1.2", title: "From a goal to a work breakdown", goal: "Turn a goal into a scope, a list of deliverables and a work breakdown structure.", seconds: 100, file: "1-2-from-a-goal-to-a-work-breakdown" },
          { id: "1.3", title: "Estimate with ranges and past data", goal: "Produce an estimate with a range, based on what similar work really took.", seconds: 105, file: "1-3-estimate-with-ranges-and-past-data" },
          { id: "1.4", title: "Requirements and acceptance criteria", goal: "Write requirements that can be tested, and agree in advance what \"finished\" means.", seconds: 99, file: "1-4-requirements-and-acceptance-criteria" },
        ],
      },
      {
        title: "Run the project",
        lessons: [
          { id: "2.1", title: "A risk register that is used", goal: "Score risks, choose a response, and keep the register part of your weekly work.", seconds: 105, file: "2-1-a-risk-register-that-is-used" },
          { id: "2.2", title: "Status reports for different readers", goal: "Produce honest status reports for a sponsor, a team and a customer from one set of facts.", seconds: 104, file: "2-2-status-reports-for-different-readers" },
          { id: "2.3", title: "Manage change requests", goal: "Calculate how a change affects time and cost, and get a recorded decision.", seconds: 109, file: "2-3-manage-change-requests" },
          { id: "2.4", title: "Lessons, confidentiality and routine", goal: "Turn experience into changes, protect project information, and follow a weekly routine.", seconds: 110, file: "2-4-lessons-confidentiality-and-routine" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-leaders",
    title: "AI for Leaders",
    area: "AI at work",
    summary: "Choose where to invest in AI, judge cost and return, run a pilot and lead people through change.",
    level: "beginner",
    interests: ["ai", "operations"],
    skills: ["AI Strategy", "Digital Transformation", "AI Leadership"],
    status: "live",
    modules: [
      {
        title: "Decide where to invest",
        lessons: [
          { id: "1.1", title: "What AI can and can't do for a business", goal: "Identify the kinds of work that suit AI, and explain its main limits to your team.", seconds: 102, file: "1-1-what-ai-can-and-cant-do-for-a-business" },
          { id: "1.2", title: "Choose where to invest", goal: "Compare AI ideas by value, feasibility and risk, and select a short list.", seconds: 100, file: "1-2-choose-where-to-invest" },
          { id: "1.3", title: "Build, buy or configure", goal: "Choose between a ready-made product, a configured platform and your own system.", seconds: 100, file: "1-3-build-buy-or-configure" },
          { id: "1.4", title: "The real cost and return of an AI project", goal: "Calculate the full cost, the realistic benefit and the payback period of a project.", seconds: 106, file: "1-4-the-real-cost-and-return-of-an-ai-project" },
        ],
      },
      {
        title: "Lead the change",
        lessons: [
          { id: "2.1", title: "Run a pilot with a clear stop rule", goal: "Design a small pilot, and agree before it begins when you'll continue, change or stop.", seconds: 104, file: "2-1-run-a-pilot-with-a-clear-stop-rule" },
          { id: "2.2", title: "Lead people through the change honestly", goal: "Tell staff what will change, admit what you don't know, and support them.", seconds: 96, file: "2-2-lead-people-through-the-change-honestly" },
          { id: "2.3", title: "Risk questions every leader should ask", goal: "Ask six clear risk questions about an AI project, and recognise a weak answer.", seconds: 102, file: "2-3-risk-questions-every-leader-should-ask" },
          { id: "2.4", title: "A 12-month AI plan on one page", goal: "Write a one-page plan with goals, projects, owners, money and decision dates.", seconds: 101, file: "2-4-a-12-month-ai-plan-on-one-page" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-content-creators",
    title: "AI for Content Creators",
    area: "AI at work",
    summary: "Use AI for topics, scripts, editing and planning, with honest hooks, rights and labels.",
    level: "beginner",
    interests: ["ai", "marketing"],
    skills: ["Content Creation", "Script Writing", "Video Editing"],
    status: "live",
    modules: [
      {
        title: "Plan and write",
        lessons: [
          { id: "1.1", title: "Where AI helps a creator", goal: "Decide which creative tasks AI can support, and which must stay yours.", seconds: 96, file: "1-1-where-ai-helps-a-creator" },
          { id: "1.2", title: "Find topics your audience wants", goal: "Collect real audience questions, and choose topics with evidence instead of guesses.", seconds: 102, file: "1-2-find-topics-your-audience-wants" },
          { id: "1.3", title: "Write honest scripts and hooks", goal: "Write a script from your own notes, with an opening that the content delivers.", seconds: 94, file: "1-3-write-honest-scripts-and-hooks" },
          { id: "1.4", title: "Titles and thumbnails that match", goal: "Write a title, description and thumbnail that describe the content accurately.", seconds: 96, file: "1-4-titles-and-thumbnails-that-match" },
        ],
      },
      {
        title: "Produce and grow",
        lessons: [
          { id: "2.1", title: "Edit faster, and check the result", goal: "Use AI for captions, cuts and translations, and find the errors it leaves.", seconds: 104, file: "2-1-edit-faster-and-check-the-result" },
          { id: "2.2", title: "Images, voices and music", goal: "Check rights, obtain consent and label AI content before you publish.", seconds: 106, file: "2-2-images-voices-and-music" },
          { id: "2.3", title: "Many formats and a calendar", goal: "Turn one long piece into complete short ones, and plan a calendar you can keep.", seconds: 99, file: "2-3-many-formats-and-a-calendar" },
          { id: "2.4", title: "Measure, reply and earn honestly", goal: "Read your results, respond to viewers and disclose paid work clearly.", seconds: 96, file: "2-4-measure-reply-and-earn-honestly" },
        ],
      },
    ],
  },
  {
    slug: "ai-for-legal-and-compliance-teams",
    title: "AI for Legal and Compliance Teams",
    area: "AI at work",
    summary: "Use AI for contracts, clauses and policies, and check every source it gives.",
    level: "beginner",
    interests: ["ai", "privacy"],
    skills: ["Legal Tech", "Contract Review", "Compliance"],
    status: "live",
    modules: [
      {
        title: "Read and check",
        lessons: [
          { id: "1.1", title: "Which legal and compliance tasks suit AI", goal: "Decide which legal and compliance tasks suit AI, and which must stay with a person.", seconds: 89, file: "1-1-which-legal-and-compliance-tasks-suit-ai" },
          { id: "1.2", title: "Summarise a contract and check it", goal: "Produce a contract summary with clause numbers, and check it against the text.", seconds: 91, file: "1-2-summarise-a-contract-and-check-it" },
          { id: "1.3", title: "Compare clauses with a standard position", goal: "Use a table of standard positions to compare clauses and find what needs a decision.", seconds: 93, file: "1-3-compare-clauses-with-a-standard-position" },
          { id: "1.4", title: "Invented cases: verify every source", goal: "Verify that a cited source exists, supports the point and is still current.", seconds: 104, file: "1-4-invented-cases-verify-every-source" },
        ],
      },
      {
        title: "Work safely",
        lessons: [
          { id: "2.1", title: "Confidentiality, privilege and approved tools", goal: "Decide what may go into an AI tool, and protect confidential and privileged information.", seconds: 102, file: "2-1-confidentiality-privilege-and-approved-tools" },
          { id: "2.2", title: "Policy questions and plain-language drafts", goal: "Answer policy questions from the current text, and simplify wording without changing its meaning.", seconds: 105, file: "2-2-policy-questions-and-plain-language-drafts" },
          { id: "2.3", title: "Monitor rule changes and complaints", goal: "Use AI to sort rule changes and complaints, while people check, prioritise and act.", seconds: 109, file: "2-3-monitor-rule-changes-and-complaints" },
          { id: "2.4", title: "Measure quality and set team rules", goal: "Measure errors and total time, and write short rules that your team can follow.", seconds: 100, file: "2-4-measure-quality-and-set-team-rules" },
        ],
      },
    ],
  },
  {
    slug: "generative-ai-basics",
    title: "Generative AI Basics",
    area: "AI at work",
    summary: "Understand how AI writes, draws and speaks, why it makes mistakes, and how to choose the right kind of model.",
    level: "beginner",
    interests: ["ai"],
    skills: ["Generative AI", "Large Language Models", "LLM", "GenAI", "Artificial Intelligence", "AI Literacy"],
    status: "live",
    modules: [
      {
        title: "How it works",
        lessons: [
          { id: "1.1", title: "What generative AI is", goal: "Explain what generative AI is, and tell it apart from search and from fixed rules.", seconds: 104, file: "1-1-what-generative-ai-is" },
          { id: "1.2", title: "How a language model writes", goal: "Explain tokens, probabilities and temperature, and why the same question gets different answers.", seconds: 102, file: "1-2-how-a-language-model-writes" },
          { id: "1.3", title: "How a model is made", goal: "Describe the main stages of training, and explain what a knowledge cut-off means.", seconds: 106, file: "1-3-how-a-model-is-made" },
          { id: "1.4", title: "Context: what the model can see", goal: "List what a model can use in a conversation, and recognise when something has fallen out.", seconds: 101, file: "1-4-context-what-the-model-can-see" },
        ],
      },
      {
        title: "Use it with judgement",
        lessons: [
          { id: "2.1", title: "Why it states false things", goal: "Recognise when a false answer is likely, and check an answer against its source.", seconds: 108, file: "2-1-why-it-states-false-things" },
          { id: "2.2", title: "Images, sound and video", goal: "Explain in plain words how AI makes media, and use it with consent and clear labels.", seconds: 109, file: "2-2-images-sound-and-video" },
          { id: "2.3", title: "Choose the right kind of model", goal: "Match the kind of model to a task, and compare quality, cost and speed.", seconds: 105, file: "2-3-choose-the-right-kind-of-model" },
          { id: "2.4", title: "From chat to assistants, RAG and agents", goal: "Compare four ways to use a model, and choose what to learn next.", seconds: 106, file: "2-4-from-chat-to-assistants-rag-and-agents" },
        ],
      },
    ],
  },
  {
    slug: "building-ai-apps-with-python",
    title: "Building AI Apps with Python",
    area: "AI at work",
    summary: "Call a language model from your own code: structured answers, streaming, failures, function calls and a support assistant.",
    level: "intermediate",
    interests: ["ai", "development"],
    skills: ["LLM", "Large Language Models", "AI Engineering", "LLM Applications", "Generative AI", "API Integration"],
    status: "live",
    modules: [
      {
        title: "Call a model well",
        lessons: [
          { id: "1.1", title: "Your first call to a model", goal: "Send a message to a language model from Python, and read the text in the reply.", seconds: 99, file: "1-1-your-first-call-to-a-model" },
          { id: "1.2", title: "Messages, roles and conversation", goal: "Use the three roles, send the history with each call, and trim it when it grows.", seconds: 105, file: "1-2-messages-roles-and-conversation" },
          { id: "1.3", title: "Tokens, cost and settings", goal: "Read the token usage, work out the cost of a call, and choose the length and temperature.", seconds: 117, file: "1-3-tokens-cost-and-settings" },
          { id: "1.4", title: "Get structured data back", goal: "Ask for JSON that follows a schema, check it in Python, and handle a reply that fails.", seconds: 107, file: "1-4-get-structured-data-back" },
        ],
      },
      {
        title: "Build something reliable",
        lessons: [
          { id: "2.1", title: "Stream answers and handle failures", goal: "Show an answer while it's written, and retry only the errors that can recover.", seconds: 118, file: "2-1-stream-answers-and-handle-failures" },
          { id: "2.2", title: "Let the model call your functions", goal: "Describe a function to the model, check its request, run it, and send the result back.", seconds: 112, file: "2-2-let-the-model-call-your-functions" },
          { id: "2.3", title: "Keep prompts and data apart", goal: "Store prompts in versioned files, mark customer text as data, and check the output.", seconds: 111, file: "2-3-keep-prompts-and-data-apart" },
          { id: "2.4", title: "Put it together: a support reply assistant", goal: "Combine the parts into an assistant that drafts replies for a person to approve.", seconds: 106, file: "2-4-put-it-together-a-support-reply-assistant" },
        ],
      },
    ],
  },
  {
    slug: "rag-for-your-own-documents",
    title: "RAG for Your Own Documents",
    area: "AI at work",
    summary: "Build search over your own documents and have a model answer from them, with sources, tests and access checks.",
    level: "intermediate",
    interests: ["ai", "development", "data"],
    skills: ["RAG", "Retrieval-Augmented Generation", "Vector Databases", "Embeddings", "Semantic Search", "LLM", "AI Engineering"],
    status: "live",
    modules: [
      {
        title: "Find the right passage",
        lessons: [
          { id: "1.1", title: "Why a model needs your documents", goal: "Decide when to give a model your documents, and name the five steps of RAG.", seconds: 104, file: "1-1-why-a-model-needs-your-documents" },
          { id: "1.2", title: "Prepare and split documents", goal: "Clean your documents, and split them into passages that make sense alone.", seconds: 107, file: "1-2-prepare-and-split-documents" },
          { id: "1.3", title: "Embeddings and similarity", goal: "Turn text into vectors, measure similarity, and recognise where it fails.", seconds: 111, file: "1-3-embeddings-and-similarity" },
          { id: "1.4", title: "Build a small search index", goal: "Build a search index with NumPy, keep it current, and know when to replace it.", seconds: 110, file: "1-4-build-a-small-search-index" },
        ],
      },
      {
        title: "Answer and improve",
        lessons: [
          { id: "2.1", title: "Answer only from the passages", goal: "Make a model answer from numbered sources, and check its citations in code.", seconds: 104, file: "2-1-answer-only-from-the-passages" },
          { id: "2.2", title: "Keyword plus meaning", goal: "Combine keyword and meaning search, and know when to add reranking.", seconds: 107, file: "2-2-keyword-plus-meaning" },
          { id: "2.3", title: "Measure retrieval and answers", goal: "Score the search and the answers separately, and find which step failed.", seconds: 105, file: "2-3-measure-retrieval-and-answers" },
          { id: "2.4", title: "Keep it right in real use", goal: "Protect permissions, keep documents fresh, control cost, and recognise when to use SQL.", seconds: 104, file: "2-4-keep-it-right-in-real-use" },
        ],
      },
    ],
  },
  {
    slug: "ai-agents-with-python",
    title: "AI Agents with Python",
    area: "AI at work",
    summary: "Build an agent that uses tools: the loop, memory, the Model Context Protocol, approvals, patterns and tests.",
    level: "intermediate",
    interests: ["ai", "development"],
    skills: ["AI Agents", "Agentic AI", "Model Context Protocol", "MCP", "LLM", "AI Engineering"],
    status: "live",
    modules: [
      {
        title: "Build the loop",
        lessons: [
          { id: "1.1", title: "What an agent is in code", goal: "Tell a workflow from an agent in code, and decide which one a task needs.", seconds: 100, file: "1-1-what-an-agent-is-in-code" },
          { id: "1.2", title: "Give it tools", goal: "Write a small, clear tool that a model can choose and your code can check.", seconds: 114, file: "1-2-give-it-tools" },
          { id: "1.3", title: "Write the agent loop", goal: "Write a loop that asks the model, runs its tools and stops safely.", seconds: 111, file: "1-3-write-the-agent-loop" },
          { id: "1.4", title: "State and memory", goal: "Decide what an agent keeps during a task, between tasks, and not at all.", seconds: 122, file: "1-4-state-and-memory" },
        ],
      },
      {
        title: "Make it dependable",
        lessons: [
          { id: "2.1", title: "Connect tools with MCP", goal: "Build a small MCP server, call its tool from a client, and connect it safely.", seconds: 116, file: "2-1-connect-tools-with-mcp" },
          { id: "2.2", title: "Limits and approval", goal: "Control what an agent may do, with checks and approval in your own code.", seconds: 120, file: "2-2-limits-and-approval" },
          { id: "2.3", title: "Patterns: plan, route, split and check", goal: "Choose a pattern for a larger task, and work out what it costs.", seconds: 116, file: "2-3-patterns-plan-route-split-and-check" },
          { id: "2.4", title: "Test and trace an agent", goal: "Record every step, test the answer and the path, and measure the success rate.", seconds: 116, file: "2-4-test-and-trace-an-agent" },
        ],
      },
    ],
  },
  {
    slug: "testing-and-running-ai-apps",
    title: "Testing and Running AI Apps",
    area: "AI at work",
    summary: "Measure an AI app before and after launch: test sets, scoring, release checks, monitoring, cost and incidents.",
    level: "advanced",
    interests: ["ai", "development"],
    skills: ["LLM Evaluation", "LLMOps", "AI Engineering", "AI Testing", "Observability", "Model Evaluation", "LLM"],
    status: "live",
    modules: [
      {
        title: "Measure quality",
        lessons: [
          { id: "1.1", title: "Why AI apps need evaluation", goal: "Explain why an AI app needs repeated measurement, and choose what to measure.", seconds: 100, file: "1-1-why-ai-apps-need-evaluation" },
          { id: "1.2", title: "Build a test set", goal: "Collect and label useful cases, and state what a small set can't show.", seconds: 103, file: "1-2-build-a-test-set" },
          { id: "1.3", title: "Score results with code", goal: "Write exact checks for AI output, and calculate precision and recall.", seconds: 102, file: "1-3-score-results-with-code" },
          { id: "1.4", title: "Score with a model as judge", goal: "Use a model to score meaning, and check its agreement with people.", seconds: 105, file: "1-4-score-with-a-model-as-judge" },
        ],
      },
      {
        title: "Run it well",
        lessons: [
          { id: "2.1", title: "Compare and release changes", goal: "Test a prompt or model change, find regressions, and release it in stages.", seconds: 100, file: "2-1-compare-and-release-changes" },
          { id: "2.2", title: "Watch an app in production", goal: "Record useful traces, notice change early, and protect personal data in logs.", seconds: 105, file: "2-2-watch-an-app-in-production" },
          { id: "2.3", title: "Control cost and speed", goal: "Calculate the cost of a task, reduce it, and measure speed with percentiles.", seconds: 107, file: "2-3-control-cost-and-speed" },
          { id: "2.4", title: "Handle incidents and keep improving", goal: "Contain a failure, prepare for a retired model, and turn each failure into a test.", seconds: 100, file: "2-4-handle-incidents-and-keep-improving" },
        ],
      },
    ],
  },
  {
    slug: "open-models-and-fine-tuning",
    title: "Open Models and Fine-Tuning",
    area: "AI at work",
    summary: "Run an open model yourself, serve it to others, and train it on your own examples with LoRA.",
    level: "advanced",
    interests: ["ai", "development"],
    skills: ["Fine-Tuning", "LoRA", "Open Source AI", "LLM", "Transformers", "Hugging Face", "PyTorch", "AI Engineering"],
    status: "live",
    modules: [
      {
        title: "Run an open model",
        lessons: [
          { id: "1.1", title: "Open models and when to use one", goal: "Decide whether an open model suits a task, and check its licence before you use it.", seconds: 112, file: "1-1-open-models-and-when-to-use-one" },
          { id: "1.2", title: "Memory and quantisation", goal: "Work out how much memory a model needs, and what you lose when you make it smaller.", seconds: 113, file: "1-2-memory-and-quantisation" },
          { id: "1.3", title: "Run a model with Transformers", goal: "Load an open model in Python, format a chat correctly, and generate an answer.", seconds: 114, file: "1-3-run-a-model-with-transformers" },
          { id: "1.4", title: "Serve a model to others", goal: "Put a model behind a chat API, plan for many users, and work out when it pays.", seconds: 120, file: "1-4-serve-a-model-to-others" },
        ],
      },
      {
        title: "Train it on your examples",
        lessons: [
          { id: "2.1", title: "Prompt, RAG or fine-tune?", goal: "Choose between a better prompt, retrieval and fine-tuning, and try the cheaper way first.", seconds: 113, file: "2-1-prompt-rag-or-fine-tune" },
          { id: "2.2", title: "Prepare training examples", goal: "Turn real requests into clean, permitted examples, and split them without leakage.", seconds: 114, file: "2-2-prepare-training-examples" },
          { id: "2.3", title: "Train with LoRA", goal: "Train a small adapter on your examples, and stop before the model learns them by heart.", seconds: 123, file: "2-3-train-with-lora" },
          { id: "2.4", title: "Evaluate, merge and release", goal: "Compare the tuned model with the base, then release it so that you can undo it.", seconds: 116, file: "2-4-evaluate-merge-and-release" },
        ],
      },
    ],
  },
  {
    slug: "ai-app-security",
    title: "AI App Security",
    area: "Security",
    summary: "Protect applications built on AI: prompt injection, private data and testing.",
    level: "intermediate",
    interests: ["cybersecurity", "ai", "development"],
    skills: ["AI Security", "LLM Security", "Prompt Injection"],
    status: "live",
    modules: [
      {
        title: "How it goes wrong",
        lessons: [
          { id: "1.1", title: "How an AI app works", goal: "Name the parts of an AI app, and the risk that each part creates.", seconds: 95, file: "1-1-how-an-ai-app-works" },
          { id: "1.2", title: "Prompt injection", goal: "Explain direct and indirect prompt injection, and plan for both.", seconds: 110, file: "1-2-prompt-injection" },
          { id: "1.3", title: "Keep private data private", goal: "Stop an AI app from revealing data that the user should not see.", seconds: 90, file: "1-3-keep-private-data-private" },
          { id: "1.4", title: "Check what comes out", goal: "Treat model output as untrusted, and handle wrong answers safely.", seconds: 88, file: "1-4-check-what-comes-out" },
        ],
      },
      {
        title: "Build and run it safely",
        lessons: [
          { id: "2.1", title: "Parts you didn't build", goal: "Check the models, data and add-ons that come from external sources.", seconds: 86, file: "2-1-parts-you-didnt-build" },
          { id: "2.2", title: "Limit what it can do", goal: "Reduce an AI app's tools, permissions and spending to what it needs.", seconds: 87, file: "2-2-limit-what-it-can-do" },
          { id: "2.3", title: "Test it like an attacker", goal: "Plan tests that find unsafe answers before release.", seconds: 89, file: "2-3-test-it-like-an-attacker" },
          { id: "2.4", title: "Run it safely", goal: "Monitor an AI app after launch, respond to problems, and guide staff.", seconds: 86, file: "2-4-run-it-safely" },
        ],
      },
    ],
  },
  {
    slug: "ai-app-security-season-2",
    title: "AI App Security Season 2",
    area: "Security",
    summary: "Secure retrieval, tools, agents, keys and releases in applications built on AI.",
    level: "intermediate",
    interests: ["cybersecurity", "ai", "development"],
    skills: ["RAG Security", "AI Agent Security", "Threat Modeling"],
    status: "live",
    modules: [
      {
        title: "Design it safely",
        lessons: [
          { id: "1.1", title: "Threat-model an AI application", goal: "Map an AI application, find where trust changes, and choose controls for the main threats.", seconds: 99, file: "1-1-threat-model-an-ai-application" },
          { id: "1.2", title: "Secure retrieval", goal: "Apply permissions, document checks and vector store controls to a retrieval system.", seconds: 110, file: "1-2-secure-retrieval" },
          { id: "1.3", title: "Secure tool calls", goal: "Design tools that check every request, and enforce permissions outside the model.", seconds: 104, file: "1-3-secure-tool-calls" },
          { id: "1.4", title: "Secure agents and tool servers", goal: "Limit what an agent can combine, and approve the tool servers that it connects to.", seconds: 109, file: "1-4-secure-agents-and-tool-servers" },
        ],
      },
      {
        title: "Run it safely",
        lessons: [
          { id: "2.1", title: "Guardrails and their limits", goal: "Place input and output controls, measure them, and know what they can't do.", seconds: 109, file: "2-1-guardrails-and-their-limits" },
          { id: "2.2", title: "Protect keys, access and budget", goal: "Keep model keys secure, control who can use the model, and limit cost abuse.", seconds: 102, file: "2-2-protect-keys-access-and-budget" },
          { id: "2.3", title: "Detect and investigate incidents", goal: "Record the right evidence, detect misuse, and investigate an AI incident in order.", seconds: 112, file: "2-3-detect-and-investigate-incidents" },
          { id: "2.4", title: "Build a secure release process", goal: "Version, test, approve and release AI features so that every change can be reversed.", seconds: 113, file: "2-4-build-a-secure-release-process" },
        ],
      },
    ],
  },
  {
    slug: "ai-app-security-season-3",
    title: "AI App Security Season 3",
    area: "Security",
    summary: "Test, assure and govern AI security, and lead the response to an incident.",
    level: "advanced",
    interests: ["cybersecurity", "ai", "privacy"],
    skills: ["AI Red Teaming", "AI Risk Management", "NIST AI RMF", "ISO 42001"],
    status: "live",
    modules: [
      {
        title: "Test and assure",
        lessons: [
          { id: "1.1", title: "Plan an authorised red-team exercise", goal: "Write the scope, permission and rules for an AI red-team exercise.", seconds: 100, file: "1-1-plan-an-authorised-red-team-exercise" },
          { id: "1.2", title: "Build and score an adversarial test set", goal: "Build a repeatable set of misuse tests, and report the results by risk.", seconds: 105, file: "1-2-build-and-score-an-adversarial-test-set" },
          { id: "1.3", title: "Assure the model and data supply chain", goal: "Collect evidence for every model and dataset, and control how it reaches production.", seconds: 105, file: "1-3-assure-the-model-and-data-supply-chain" },
          { id: "1.4", title: "Privacy: memory, retention and deletion", goal: "Find where an AI system keeps personal data, and make deletion work.", seconds: 104, file: "1-4-privacy-memory-retention-and-deletion" },
        ],
      },
      {
        title: "Lead",
        lessons: [
          { id: "2.1", title: "Assess an AI supplier", goal: "Ask the right questions, check the evidence, and plan how to leave.", seconds: 101, file: "2-1-assess-an-ai-supplier" },
          { id: "2.2", title: "Use four public frameworks", goal: "Choose between NIST, ISO, OWASP and MITRE ATLAS for each task.", seconds: 117, file: "2-2-use-four-public-frameworks" },
          { id: "2.3", title: "Respond to a serious AI incident", goal: "Lead the first day of an AI incident, from the first report to recovery.", seconds: 110, file: "2-3-respond-to-a-serious-ai-incident" },
          { id: "2.4", title: "Lead an AI security programme", goal: "Set priorities, assign owners, and report progress to senior management.", seconds: 103, file: "2-4-lead-an-ai-security-programme" },
        ],
      },
    ],
  },
  {
    slug: "cloud-security-foundations",
    title: "Cloud Security Foundations",
    area: "Security",
    summary: "Secure cloud accounts, settings, data and logs.",
    level: "beginner",
    interests: ["cloud", "cybersecurity"],
    skills: ["Cloud Security", "AWS Security", "Azure Security"],
    status: "live",
    modules: [
      {
        title: "Protect the account",
        lessons: [
          { id: "1.1", title: "Who protects what", goal: "Divide security duties between the cloud provider and the customer.", seconds: 95, file: "1-1-who-protects-what" },
          { id: "1.2", title: "Identity is the front door", goal: "Protect cloud accounts, roles and access keys.", seconds: 92, file: "1-2-identity-is-the-front-door" },
          { id: "1.3", title: "Settings that leak", goal: "Find and prevent common configuration errors.", seconds: 88, file: "1-3-settings-that-leak" },
          { id: "1.4", title: "Protect the data", goal: "Classify, encrypt, share and back up cloud data.", seconds: 86, file: "1-4-protect-the-data" },
        ],
      },
      {
        title: "Limit and respond",
        lessons: [
          { id: "2.1", title: "Keep a problem small", goal: "Separate systems so that one incident cannot spread.", seconds: 89, file: "2-1-keep-a-problem-small" },
          { id: "2.2", title: "See what's happening", goal: "Turn on the right logs, and respond to the signals that matter.", seconds: 81, file: "2-2-see-whats-happening" },
          { id: "2.3", title: "Build it safely", goal: "Protect machines, containers and the delivery pipeline.", seconds: 86, file: "2-3-build-it-safely" },
          { id: "2.4", title: "When something goes wrong", goal: "Take the first steps in a cloud incident in the right order.", seconds: 84, file: "2-4-when-something-goes-wrong" },
        ],
      },
    ],
  },
  {
    slug: "cloud-security-season-2",
    title: "Cloud Security Season 2",
    area: "Security",
    summary: "Accounts at scale, roles, networks, containers, code checks, keys and detection.",
    level: "intermediate",
    interests: ["cloud", "cybersecurity"],
    skills: ["Kubernetes Security", "Infrastructure as Code Security", "Cloud Security Posture Management"],
    status: "live",
    modules: [
      {
        title: "Design it",
        lessons: [
          { id: "1.1", title: "Accounts and guardrails", goal: "Organise many cloud accounts into groups, and apply guardrails to each group.", seconds: 100, file: "1-1-accounts-and-guardrails" },
          { id: "1.2", title: "Roles and trust policies", goal: "Control who can use a role, what it allows, and how long the access lasts.", seconds: 104, file: "1-2-roles-and-trust-policies" },
          { id: "1.3", title: "Design a cloud network", goal: "Place systems in the correct subnet, and control traffic in both directions.", seconds: 105, file: "1-3-design-a-cloud-network" },
          { id: "1.4", title: "Container and Kubernetes security", goal: "Explain the main parts of Kubernetes, and secure the most important settings.", seconds: 112, file: "1-4-container-and-kubernetes-security" },
        ],
      },
      {
        title: "Operate it",
        lessons: [
          { id: "2.1", title: "Check infrastructure as code", goal: "Find unsafe settings in code before they reach a live account.", seconds: 104, file: "2-1-check-infrastructure-as-code" },
          { id: "2.2", title: "Manage encryption keys", goal: "Choose who owns each key, plan its rotation, and separate key duties.", seconds: 110, file: "2-2-manage-encryption-keys" },
          { id: "2.3", title: "Detect threats in cloud logs", goal: "Connect events into a pattern, write a detection, and respond safely.", seconds: 105, file: "2-3-detect-threats-in-cloud-logs" },
          { id: "2.4", title: "Prioritise and measure", goal: "Decide which findings to fix first, and report progress with useful measures.", seconds: 106, file: "2-4-prioritise-and-measure" },
        ],
      },
    ],
  },
  {
    slug: "cloud-security-season-3",
    title: "Cloud Security Season 3",
    area: "Security",
    summary: "One baseline for every account, workload identity, data perimeters, recovery and leadership.",
    level: "advanced",
    interests: ["cloud", "cybersecurity"],
    skills: ["Cloud Security Architecture", "Workload Identity Federation", "Cloud Incident Response"],
    status: "live",
    modules: [
      {
        title: "Design at scale",
        lessons: [
          { id: "1.1", title: "One baseline for every account", goal: "Build a landing zone that gives every new account the same security baseline.", seconds: 106, file: "1-1-one-baseline-for-every-account" },
          { id: "1.2", title: "Workload identity across clouds", goal: "Connect programs in different clouds and pipelines without storing a key.", seconds: 102, file: "1-2-workload-identity-across-clouds" },
          { id: "1.3", title: "Build a data perimeter", goal: "Limit which identities, resources and networks can be involved when data moves.", seconds: 109, file: "1-3-build-a-data-perimeter" },
          { id: "1.4", title: "Serverless and managed services", goal: "Find and reduce the risks that remain when the provider runs the servers.", seconds: 107, file: "1-4-serverless-and-managed-services" },
        ],
      },
      {
        title: "Respond and lead",
        lessons: [
          { id: "2.1", title: "Secure the delivery chain", goal: "Prove that the image in live use is the one that your pipeline built.", seconds: 108, file: "2-1-secure-the-delivery-chain" },
          { id: "2.2", title: "Evidence and containment", goal: "Contain a cloud incident without losing the evidence that explains it.", seconds: 108, file: "2-2-evidence-and-containment" },
          { id: "2.3", title: "Backups and recovery tests", goal: "Isolate backups from an attacker, and prove that you can recover in time.", seconds: 110, file: "2-3-backups-and-recovery-tests" },
          { id: "2.4", title: "Lead a cloud security programme", goal: "Set the priorities, assign the owners, and prove that the controls work.", seconds: 106, file: "2-4-lead-a-cloud-security-programme" },
        ],
      },
    ],
  },
  {
    slug: "security-operations-basics",
    title: "Security Operations Basics",
    area: "Security",
    summary: "Read logs, handle alerts, investigate and contain an attack.",
    level: "beginner",
    interests: ["cybersecurity"],
    skills: ["SOC", "Security Operations", "Incident Response", "SIEM", "Security Monitoring"],
    status: "live",
    modules: [
      {
        title: "Watch and investigate",
        lessons: [
          { id: "1.1", title: "What a security team watches for", goal: "Explain what a SOC does, and how an event becomes an incident.", seconds: 94, file: "1-1-what-a-security-team-watches-for" },
          { id: "1.2", title: "Reading logs", goal: "Read a log entry, and use normal behaviour to identify unusual activity.", seconds: 89, file: "1-2-reading-logs" },
          { id: "1.3", title: "Handling an alert", goal: "Triage an alert, and decide whether to close it or escalate it.", seconds: 83, file: "1-3-handling-an-alert" },
          { id: "1.4", title: "Investigating a suspicious email", goal: "Analyse a phishing report, and find everyone affected.", seconds: 86, file: "1-4-investigating-a-suspicious-email" },
        ],
      },
      {
        title: "Respond and improve",
        lessons: [
          { id: "2.1", title: "Following an attacker", goal: "Build a timeline, and predict the attacker's next step.", seconds: 87, file: "2-1-following-an-attacker" },
          { id: "2.2", title: "Contain and recover", goal: "Limit the damage, remove the attacker, and restore systems safely.", seconds: 89, file: "2-2-contain-and-recover" },
          { id: "2.3", title: "Write it down", goal: "Write clear notes, hand over a case, and learn from it.", seconds: 80, file: "2-3-write-it-down" },
          { id: "2.4", title: "Fewer, better alerts", goal: "Improve detection rules, and use AI assistance with care.", seconds: 101, file: "2-4-fewer-better-alerts" },
        ],
      },
    ],
  },
  {
    slug: "security-operations-season-2",
    title: "Security Operations Season 2",
    area: "Security",
    summary: "Write detections, hunt for threats, investigate accounts and computers, and handle ransomware.",
    level: "intermediate",
    interests: ["cybersecurity"],
    skills: ["Threat Hunting", "Detection Engineering", "Threat Intelligence"],
    status: "live",
    modules: [
      {
        title: "Detect and investigate",
        lessons: [
          { id: "1.1", title: "Write a detection rule and tune it", goal: "Write a rule from a behaviour, test it on past data, and reduce false alarms.", seconds: 95, file: "1-1-write-a-detection-rule-and-tune-it" },
          { id: "1.2", title: "Threat hunting with a hypothesis", goal: "Turn an idea about an attacker into a search that you can check.", seconds: 106, file: "1-2-threat-hunting-with-a-hypothesis" },
          { id: "1.3", title: "Investigate a stolen account", goal: "Find out how an account was taken, what was done, and when it's safe again.", seconds: 101, file: "1-3-investigate-a-stolen-account" },
          { id: "1.4", title: "Investigate a suspicious process", goal: "Decide whether a program on a computer is harmless, unknown or dangerous.", seconds: 105, file: "1-4-investigate-a-suspicious-process" },
        ],
      },
      {
        title: "Respond at scale",
        lessons: [
          { id: "2.1", title: "Ransomware: early signs and response", goal: "Recognise the signs before encryption, and organise the first hour.", seconds: 117, file: "2-1-ransomware-early-signs-and-response" },
          { id: "2.2", title: "Threat intelligence that helps", goal: "Evaluate reports about attackers, and turn them into searches and rules.", seconds: 107, file: "2-2-threat-intelligence-that-helps" },
          { id: "2.3", title: "Playbooks and safe automation", goal: "Write a clear playbook, and automate only the steps that are safe.", seconds: 105, file: "2-3-playbooks-and-safe-automation" },
          { id: "2.4", title: "Exercises, metrics and a growing team", goal: "Practise your response, measure it fairly, and plan the team's growth.", seconds: 111, file: "2-4-exercises-metrics-and-a-growing-team" },
        ],
      },
    ],
  },
  {
    slug: "security-operations-season-3",
    title: "Security Operations Season 3",
    area: "Security",
    summary: "Detection as code, coverage, log design, purple teams, AI in the SOC and leading major incidents.",
    level: "advanced",
    interests: ["cybersecurity"],
    skills: ["Detection as Code", "Purple Teaming", "SOC Management"],
    status: "live",
    modules: [
      {
        title: "Engineer detection",
        lessons: [
          { id: "1.1", title: "Detection as code", goal: "Keep detection rules in files with versions, tests and review, so that every change is controlled.", seconds: 107, file: "1-1-detection-as-code" },
          { id: "1.2", title: "Map coverage and find the gaps", goal: "Compare your detections with the techniques that matter, and choose which gap to close first.", seconds: 110, file: "1-2-map-coverage-and-find-the-gaps" },
          { id: "1.3", title: "Baselines and unusual behaviour", goal: "Calculate a simple baseline, set a limit, and judge what an unusual value means.", seconds: 116, file: "1-3-baselines-and-unusual-behaviour" },
          { id: "1.4", title: "Design your log architecture", goal: "Decide which logs to collect, where to store them, how long to keep them, and what it costs.", seconds: 120, file: "1-4-design-your-log-architecture" },
        ],
      },
      {
        title: "Lead the SOC",
        lessons: [
          { id: "2.1", title: "Run a purple team exercise", goal: "Plan an authorised, harmless exercise in which testers and defenders improve detection together.", seconds: 116, file: "2-1-run-a-purple-team-exercise" },
          { id: "2.2", title: "Use AI in a SOC with checks", goal: "Choose suitable tasks for AI, measure its errors, and keep people responsible.", seconds: 118, file: "2-2-use-ai-in-a-soc-with-checks" },
          { id: "2.3", title: "Lead a major incident", goal: "Assign roles, record decisions and give useful updates during a serious incident.", seconds: 115, file: "2-3-lead-a-major-incident" },
          { id: "2.4", title: "Run and staff a SOC", goal: "Match people to the work, protect the team's health, plan a budget and report to management.", seconds: 114, file: "2-4-run-and-staff-a-soc" },
        ],
      },
    ],
  },
  {
    slug: "dpdp-for-it-teams",
    title: "DPDP for IT Teams",
    area: "Security",
    summary: "What India’s data protection act asks of IT teams, and how to prepare.",
    level: "beginner",
    interests: ["privacy", "cybersecurity"],
    skills: ["DPDP", "DPDP Act", "Data Privacy", "Data Protection"],
    status: "live",
    modules: [
      {
        title: "What the act asks",
        lessons: [
          { id: "1.1", title: "What the DPDP Act covers", goal: "Identify the roles in the Act, and the dates that matter.", seconds: 97, file: "1-1-what-the-dpdp-act-covers" },
          { id: "1.2", title: "Notice and consent", goal: "Request consent in a way that is clear and easy to withdraw.", seconds: 88, file: "1-2-notice-and-consent" },
          { id: "1.3", title: "Find it and reduce it", goal: "Map personal data, limit it, and delete it on time.", seconds: 81, file: "1-3-find-it-and-reduce-it" },
          { id: "1.4", title: "People's rights", goal: "Handle requests to see, correct and erase data, and protect children's data.", seconds: 89, file: "1-4-peoples-rights" },
        ],
      },
      {
        title: "Prepare your systems",
        lessons: [
          { id: "2.1", title: "Reasonable security", goal: "Apply the security duties in the rules to everyday IT work.", seconds: 91, file: "2-1-reasonable-security" },
          { id: "2.2", title: "When data leaks", goal: "Notify the right people about a breach, in the right order.", seconds: 82, file: "2-2-when-data-leaks" },
          { id: "2.3", title: "Suppliers and transfers", goal: "Control personal data that other companies handle for you.", seconds: 87, file: "2-3-suppliers-and-transfers" },
          { id: "2.4", title: "Getting ready", goal: "Build a short, realistic plan before May 2027.", seconds: 81, file: "2-4-getting-ready" },
        ],
      },
    ],
  },
  {
    slug: "dpdp-for-it-teams-season-2",
    title: "DPDP for IT Teams Season 2",
    area: "Security",
    summary: "Consent records, automatic deletion, rights requests, processors, breach practice and a 90-day plan.",
    level: "intermediate",
    interests: ["privacy", "cybersecurity"],
    skills: ["Consent Management", "Data Retention", "Privacy Operations"],
    status: "live",
    modules: [
      {
        title: "Build it into systems",
        lessons: [
          { id: "1.1", title: "Build a consent record", goal: "Design a consent record and a withdrawal flow that your systems can follow.", seconds: 100, file: "1-1-build-a-consent-record" },
          { id: "1.2", title: "Retention and automatic deletion", goal: "Write a retention schedule, and turn it into a deletion job that you can prove.", seconds: 110, file: "1-2-retention-and-automatic-deletion" },
          { id: "1.3", title: "Handle a rights request", goal: "Take one request from arrival to closure, and record each decision.", seconds: 110, file: "1-3-handle-a-rights-request" },
          { id: "1.4", title: "Children's data in practice", goal: "Design a sign-up that obtains verifiable consent from a parent.", seconds: 105, file: "1-4-childrens-data-in-practice" },
        ],
      },
      {
        title: "Prove and practise",
        lessons: [
          { id: "2.1", title: "Significant data fiduciaries", goal: "Explain the extra duties of a significant data fiduciary, and prepare for them.", seconds: 118, file: "2-1-significant-data-fiduciaries" },
          { id: "2.2", title: "Processor contracts and evidence", goal: "Turn contract duties into measurable terms, and collect proof that they are met.", seconds: 107, file: "2-2-processor-contracts-and-evidence" },
          { id: "2.3", title: "Run a breach exercise", goal: "Lead a breach exercise hour by hour, and record what must improve.", seconds: 110, file: "2-3-run-a-breach-exercise" },
          { id: "2.4", title: "A 90-day plan to May 2027", goal: "Plan the final 90 days before most company duties begin on 13 May 2027.", seconds: 110, file: "2-4-a-90-day-plan-to-may-2027" },
        ],
      },
    ],
  },
  {
    slug: "application-security-basics",
    title: "Application Security Basics",
    area: "Security",
    summary: "Build, test and release software that is harder to attack.",
    level: "intermediate",
    interests: ["development", "cybersecurity"],
    skills: ["Application Security", "AppSec", "OWASP", "OWASP Top 10", "Secure Coding", "DevSecOps"],
    status: "live",
    modules: [
      {
        title: "Common weaknesses",
        lessons: [
          { id: "1.1", title: "Think before you build", goal: "Find security problems in a design, before any code exists.", seconds: 87, file: "1-1-think-before-you-build" },
          { id: "1.2", title: "Broken access control", goal: "Check on the server that each user may see or do what they request.", seconds: 90, file: "1-2-broken-access-control" },
          { id: "1.3", title: "Injection", goal: "Prevent user input from being run as a command.", seconds: 94, file: "1-3-injection" },
          { id: "1.4", title: "Sign-in, sessions and secrets", goal: "Protect logins, sessions and the keys your app uses.", seconds: 92, file: "1-4-sign-in-sessions-and-secrets" },
        ],
      },
      {
        title: "Build it in",
        lessons: [
          { id: "2.1", title: "Code you didn't write", goal: "Choose, track and update the packages your app depends on.", seconds: 87, file: "2-1-code-you-didnt-write" },
          { id: "2.2", title: "Safe APIs", goal: "Protect the interfaces that applications use to communicate.", seconds: 90, file: "2-2-safe-apis" },
          { id: "2.3", title: "Security in the pipeline", goal: "Add quick, useful checks to the way code is delivered.", seconds: 84, file: "2-3-security-in-the-pipeline" },
          { id: "2.4", title: "Fail safely and fix fast", goal: "Handle errors, record what matters, and respond to reports.", seconds: 87, file: "2-4-fail-safely-and-fix-fast" },
        ],
      },
    ],
  },
  {
    slug: "application-security-season-2",
    title: "Application Security Season 2",
    area: "Security",
    summary: "Security requirements, safe requests and uploads, cryptography choices, code review and fixes.",
    level: "advanced",
    interests: ["development", "cybersecurity"],
    skills: ["Secure Code Review", "Vulnerability Management", "Threat Modeling"],
    status: "live",
    modules: [
      {
        title: "Build it safely",
        lessons: [
          { id: "1.1", title: "Security requirements that can be tested", goal: "Write security requirements and acceptance criteria that a team can build and test.", seconds: 101, file: "1-1-security-requirements-that-can-be-tested" },
          { id: "1.2", title: "Safe outbound requests", goal: "Prevent users from choosing where your server sends its requests.", seconds: 105, file: "1-2-safe-outbound-requests" },
          { id: "1.3", title: "Safe file uploads", goal: "Accept, store and return users' files without putting the application at risk.", seconds: 103, file: "1-3-safe-file-uploads" },
          { id: "1.4", title: "Cookies and browser protections", goal: "Prevent cross-site request forgery, and set cookies and headers correctly.", seconds: 104, file: "1-4-cookies-and-browser-protections" },
        ],
      },
      {
        title: "Find and fix",
        lessons: [
          { id: "2.1", title: "Cryptography choices for developers", goal: "Choose the right cryptographic method, and manage keys correctly.", seconds: 111, file: "2-1-cryptography-choices-for-developers" },
          { id: "2.2", title: "Business logic and race conditions", goal: "Protect business rules when users act out of order or at the same time.", seconds: 102, file: "2-2-business-logic-and-race-conditions" },
          { id: "2.3", title: "A method for secure code review", goal: "Review a code change in a fixed order, and report findings clearly.", seconds: 103, file: "2-3-a-method-for-secure-code-review" },
          { id: "2.4", title: "Run a vulnerability programme", goal: "Triage reports, set fix times, manage exceptions and disclose responsibly.", seconds: 106, file: "2-4-run-a-vulnerability-programme" },
        ],
      },
    ],
  },
  {
    slug: "application-security-season-3",
    title: "Application Security Season 3",
    area: "Security",
    summary: "Architecture, service access, tenant isolation, signed builds, fuzzing and leading a programme.",
    level: "advanced",
    interests: ["development", "cybersecurity"],
    skills: ["Security Architecture", "Software Supply Chain Security", "Fuzz Testing"],
    status: "live",
    modules: [
      {
        title: "Secure the architecture",
        lessons: [
          { id: "1.1", title: "Threat model a whole architecture", goal: "Map a system of many services, trace attack paths across it, and choose the most useful controls.", seconds: 112, file: "1-1-threat-model-a-whole-architecture" },
          { id: "1.2", title: "Service-to-service access", goal: "Confirm which service is calling, and decide what that service may do.", seconds: 117, file: "1-2-service-to-service-access" },
          { id: "1.3", title: "Multi-tenant isolation", goal: "Keep each customer's data separate in every part of a shared application.", seconds: 125, file: "1-3-multi-tenant-isolation" },
          { id: "1.4", title: "Webhooks, queues and events", goal: "Verify events from outside, and process queued messages safely.", seconds: 120, file: "1-4-webhooks-queues-and-events" },
        ],
      },
      {
        title: "Test and lead",
        lessons: [
          { id: "2.1", title: "Provenance and signed builds", goal: "Prove where a release came from, and refuse anything that can't be verified.", seconds: 117, file: "2-1-provenance-and-signed-builds" },
          { id: "2.2", title: "Fuzzing and property-based tests", goal: "Use generated input to find failures that hand-written examples miss.", seconds: 118, file: "2-2-fuzzing-and-property-based-tests" },
          { id: "2.3", title: "Champions and training", goal: "Build a network of security champions, and train people for the work they do.", seconds: 113, file: "2-3-champions-and-training" },
          { id: "2.4", title: "Lead an AppSec programme", goal: "Assess a programme, set priorities, and report progress to senior managers.", seconds: 116, file: "2-4-lead-an-appsec-programme" },
        ],
      },
    ],
  },
  {
    slug: "ai-safety-for-every-employee",
    title: "AI Safety for Every Employee",
    area: "Security",
    summary: "Use AI tools safely, and recognise AI-written phishing, cloned voices and payment fraud.",
    level: "beginner",
    interests: ["cybersecurity", "ai"],
    skills: ["Security Awareness", "Phishing Awareness", "Cybersecurity Awareness"],
    status: "live",
    modules: [
      {
        title: "Recognise the risk",
        lessons: [
          { id: "1.1", title: "How AI changes everyday security", goal: "Explain how AI affects security at work, and use one simple habit to stay safe.", seconds: 90, file: "1-1-how-ai-changes-everyday-security" },
          { id: "1.2", title: "What you may put into an AI tool", goal: "Decide what information is safe to enter into an AI tool, and remove what is not.", seconds: 93, file: "1-2-what-you-may-put-into-an-ai-tool" },
          { id: "1.3", title: "Recognise AI-written phishing", goal: "Identify a phishing message by its request, even when the writing is perfect.", seconds: 92, file: "1-3-recognise-ai-written-phishing" },
          { id: "1.4", title: "Recognise cloned voices and fake video", goal: "Respond safely to a call or video that may not be genuine.", seconds: 86, file: "1-4-recognise-cloned-voices-and-fake-video" },
        ],
      },
      {
        title: "Work safely",
        lessons: [
          { id: "2.1", title: "Verify payment and account changes", goal: "Check a payment or account-change request before any money or access moves.", seconds: 92, file: "2-1-verify-payment-and-account-changes" },
          { id: "2.2", title: "Check AI answers before you use them", goal: "Find errors in an AI answer, and decide how much checking it needs.", seconds: 93, file: "2-2-check-ai-answers-before-you-use-them" },
          { id: "2.3", title: "Add-ons, meeting assistants and other tools", goal: "Recognise the risks of unapproved AI tools, and request a safe alternative.", seconds: 93, file: "2-3-add-ons-meeting-assistants-and-other-tools" },
          { id: "2.4", title: "Report quickly: the first ten minutes", goal: "Take the right steps in the first ten minutes after a mistake or an attack.", seconds: 99, file: "2-4-report-quickly-the-first-ten-minutes" },
        ],
      },
    ],
  },
  {
    slug: "network-security-basics",
    title: "Network Security Basics",
    area: "Security",
    summary: "How networks work, and how to protect them: firewalls, segments, VPN, Wi-Fi and monitoring.",
    level: "beginner",
    interests: ["cybersecurity", "cloud"],
    skills: ["Network Security", "Firewalls", "VPN", "DNS", "TCP/IP"],
    status: "live",
    modules: [
      {
        title: "Understand the network",
        lessons: [
          { id: "1.1", title: "How a network works", goal: "Explain what addresses, ports and protocols do, and list what is open on your network.", seconds: 110, file: "1-1-how-a-network-works" },
          { id: "1.2", title: "DNS, HTTPS and certificates", goal: "Describe what happens when you open a website, and respond correctly to a certificate warning.", seconds: 111, file: "1-2-dns-https-and-certificates" },
          { id: "1.3", title: "Firewalls and rules", goal: "Read a firewall rule table, and write rules that allow only what is needed.", seconds: 108, file: "1-3-firewalls-and-rules" },
          { id: "1.4", title: "Divide a network into segments", goal: "Plan separate segments, and decide which traffic may pass between them.", seconds: 109, file: "1-4-divide-a-network-into-segments" },
        ],
      },
      {
        title: "Protect and monitor",
        lessons: [
          { id: "2.1", title: "VPN and zero-trust access", goal: "Compare a VPN with zero-trust access, and choose secure settings for remote staff.", seconds: 115, file: "2-1-vpn-and-zero-trust-access" },
          { id: "2.2", title: "Secure Wi-Fi at home and at work", goal: "Set up a home router safely, and choose suitable Wi-Fi for staff and guests.", seconds: 110, file: "2-2-secure-wi-fi-at-home-and-at-work" },
          { id: "2.3", title: "Common attacks and defences", goal: "Recognise scanning, interception and denial of service, and prepare a defence for each.", seconds: 120, file: "2-3-common-attacks-and-defences" },
          { id: "2.4", title: "Monitor a network and respond", goal: "Collect the right logs, identify unusual traffic, and respond in the correct order.", seconds: 107, file: "2-4-monitor-a-network-and-respond" },
        ],
      },
    ],
  },
  {
    slug: "risk-and-iso-27001-basics",
    title: "Risk and ISO 27001 Basics",
    area: "Security",
    summary: "Find, score and treat risks, and understand what ISO 27001 asks a company to do.",
    level: "beginner",
    interests: ["privacy", "cybersecurity"],
    skills: ["ISO 27001", "GRC", "Risk Management", "Risk Assessment", "Information Security Management"],
    status: "live",
    modules: [
      {
        title: "Manage risk",
        lessons: [
          { id: "1.1", title: "Governance, risk and compliance", goal: "Explain what governance, risk and compliance each do, and how they work together.", seconds: 104, file: "1-1-governance-risk-and-compliance" },
          { id: "1.2", title: "Find and score a risk", goal: "Write a clear risk statement, and calculate its score from likelihood and impact.", seconds: 101, file: "1-2-find-and-score-a-risk" },
          { id: "1.3", title: "Treat a risk", goal: "Choose between reducing, transferring, avoiding and accepting a risk.", seconds: 96, file: "1-3-treat-a-risk" },
          { id: "1.4", title: "What ISO 27001 asks for", goal: "Describe the main requirements of the 2022 edition, and what certification means.", seconds: 121, file: "1-4-what-iso-27001-asks-for" },
        ],
      },
      {
        title: "Prepare for ISO 27001",
        lessons: [
          { id: "2.1", title: "Scope and Statement of Applicability", goal: "Define what your system covers, and explain which controls you selected.", seconds: 107, file: "2-1-scope-and-statement-of-applicability" },
          { id: "2.2", title: "Policies people follow", goal: "Write a short policy that people can understand, follow and check.", seconds: 98, file: "2-2-policies-people-follow" },
          { id: "2.3", title: "Evidence and audits", goal: "Collect dated evidence, test a sample, and prepare calmly for an audit.", seconds: 105, file: "2-3-evidence-and-audits" },
          { id: "2.4", title: "Suppliers and improvement", goal: "Check suppliers according to risk, and correct the cause of each problem.", seconds: 111, file: "2-4-suppliers-and-improvement" },
        ],
      },
    ],
  },
  {
    slug: "sql-for-data-analysis-season-1",
    title: "SQL for Data Analysis Season 1",
    area: "Data",
    summary: "Read and summarise data with SQL, from your first query to a business answer.",
    level: "beginner",
    interests: ["data"],
    skills: ["SQL", "MySQL", "PostgreSQL", "Data Analysis"],
    status: "live",
    modules: [
      {
        title: "Read data",
        lessons: [
          { id: "1.1", title: "Databases and tables", goal: "Explain what a database and a table are, and read the columns and rows of a table.", seconds: 99, file: "1-1-databases-and-tables" },
          { id: "1.2", title: "Select columns with SELECT and FROM", goal: "Write a query that returns the columns you need from a table.", seconds: 98, file: "1-2-select-columns-with-select-and-from" },
          { id: "1.3", title: "Filter rows with WHERE", goal: "Return only the rows that meet a condition on text, numbers or dates.", seconds: 100, file: "1-3-filter-rows-with-where" },
          { id: "1.4", title: "Sort and limit results", goal: "Put results in a useful order, and return only the first few rows.", seconds: 101, file: "1-4-sort-and-limit-results" },
        ],
      },
      {
        title: "Summarise data",
        lessons: [
          { id: "2.1", title: "Combine conditions, patterns and missing values", goal: "Filter with several conditions, search for part of a text, and find missing values.", seconds: 98, file: "2-1-combine-conditions-patterns-and-missing-values" },
          { id: "2.2", title: "Count, sum and average", goal: "Calculate counts, totals and averages, and explain how missing values affect them.", seconds: 102, file: "2-2-count-sum-and-average" },
          { id: "2.3", title: "Group results with GROUP BY and HAVING", goal: "Calculate a total for each group, and keep only the groups that meet a condition.", seconds: 102, file: "2-3-group-results-with-group-by-and-having" },
          { id: "2.4", title: "Answer a business question from start to finish", goal: "Turn a business question into a query, check the result, and report it clearly.", seconds: 103, file: "2-4-answer-a-business-question-from-start-to-finish" },
        ],
      },
    ],
  },
  {
    slug: "sql-for-data-analysis-season-2",
    title: "SQL for Data Analysis Season 2",
    area: "Data",
    summary: "Combine tables, work with dates, rank rows and check data quality.",
    level: "intermediate",
    interests: ["data"],
    skills: ["SQL Joins", "Window Functions", "Data Quality"],
    status: "live",
    modules: [
      {
        title: "Combine tables",
        lessons: [
          { id: "1.1", title: "Keys and relationships", goal: "Identify the keys in a set of tables, and explain how the tables are related.", seconds: 105, file: "1-1-keys-and-relationships" },
          { id: "1.2", title: "Join two tables with INNER JOIN", goal: "Combine related tables with INNER JOIN, and summarise the result.", seconds: 96, file: "1-2-join-two-tables-with-inner-join" },
          { id: "1.3", title: "Keep unmatched rows with LEFT JOIN", goal: "Use LEFT JOIN to keep unmatched rows, and avoid counting values twice.", seconds: 102, file: "1-3-keep-unmatched-rows-with-left-join" },
          { id: "1.4", title: "Create categories with CASE", goal: "Use CASE to put rows into clear categories, and count each category.", seconds: 98, file: "1-4-create-categories-with-case" },
        ],
      },
      {
        title: "Analyse and check",
        lessons: [
          { id: "2.1", title: "Use subqueries and WITH", goal: "Divide a complex question into steps, using a subquery or a WITH clause.", seconds: 96, file: "2-1-use-subqueries-and-with" },
          { id: "2.2", title: "Work with dates and periods", goal: "Filter a period correctly, total each month, and compare months fairly.", seconds: 98, file: "2-2-work-with-dates-and-periods" },
          { id: "2.3", title: "Rank rows and calculate running totals", goal: "Use window functions to rank rows, build running totals, and find the top row per group.", seconds: 101, file: "2-3-rank-rows-and-calculate-running-totals" },
          { id: "2.4", title: "Check data quality and present a result", goal: "Test data for common errors, correct them openly, and present a result that others can trust.", seconds: 105, file: "2-4-check-data-quality-and-present-a-result" },
        ],
      },
    ],
  },
  {
    slug: "sql-for-data-analysis-season-3",
    title: "SQL for Data Analysis Season 3",
    area: "Data",
    summary: "Compare rows, build cohorts and funnels, reuse queries and make them faster.",
    level: "advanced",
    interests: ["data"],
    skills: ["Advanced SQL", "Query Optimization", "Cohort Analysis"],
    status: "live",
    modules: [
      {
        title: "Answer harder questions",
        lessons: [
          { id: "1.1", title: "Compare each row with the previous one", goal: "Use LAG and LEAD to compare a row with the one before it or after it.", seconds: 106, file: "1-1-compare-each-row-with-the-previous-one" },
          { id: "1.2", title: "Cohorts and repeat customers", goal: "Calculate a repeat rate, and follow groups of customers by the month they first bought.", seconds: 105, file: "1-2-cohorts-and-repeat-customers" },
          { id: "1.3", title: "Funnels and conversion", goal: "Count the people at each step of a process, and find where most of them stop.", seconds: 99, file: "1-3-funnels-and-conversion" },
          { id: "1.4", title: "Pivot rows into columns with CASE", goal: "Turn a long result into a compact grid, and check that no value is lost.", seconds: 100, file: "1-4-pivot-rows-into-columns-with-case" },
        ],
      },
      {
        title: "Work like an analyst",
        lessons: [
          { id: "2.1", title: "Combine results: UNION, INTERSECT, EXCEPT", goal: "Combine two result sets, find what they share, and find what is missing from one of them.", seconds: 107, file: "2-1-combine-results-union-intersect-except" },
          { id: "2.2", title: "Views and reusable queries", goal: "Save a query as a view, and write queries that are easy to run again.", seconds: 98, file: "2-2-views-and-reusable-queries" },
          { id: "2.3", title: "Why a query is slow: indexes and plans", goal: "Read a simple query plan, and explain when an index helps.", seconds: 101, file: "2-3-why-a-query-is-slow-indexes-and-plans" },
          { id: "2.4", title: "A full analysis project: question to report", goal: "Take a business question through definitions, queries and checks to a short report.", seconds: 106, file: "2-4-a-full-analysis-project-question-to-report" },
        ],
      },
    ],
  },
  {
    slug: "python-for-data-analysis-season-1",
    title: "Python for Data Analysis Season 1",
    area: "Data",
    summary: "Learn Python from zero, then load, filter and summarise a table with pandas.",
    level: "beginner",
    interests: ["data", "development"],
    skills: ["Python", "Pandas", "Data Analysis with Python"],
    status: "live",
    modules: [
      {
        title: "Python basics",
        lessons: [
          { id: "1.1", title: "What Python is, and your first lines", goal: "Explain what Python is used for, and run your first lines of code.", seconds: 101, file: "1-1-what-python-is-and-your-first-lines" },
          { id: "1.2", title: "Variables, numbers and text", goal: "Store values in variables, and work correctly with numbers and text.", seconds: 100, file: "1-2-variables-numbers-and-text" },
          { id: "1.3", title: "Lists and loops", goal: "Store several values in a list, and repeat an action for each one.", seconds: 97, file: "1-3-lists-and-loops" },
          { id: "1.4", title: "Conditions and functions", goal: "Make a decision with if and else, and write a function that you can use again.", seconds: 95, file: "1-4-conditions-and-functions" },
        ],
      },
      {
        title: "Analyse a table",
        lessons: [
          { id: "2.1", title: "Load a table with pandas", goal: "Load a CSV file into Python, and check its size, its columns and its missing values.", seconds: 98, file: "2-1-load-a-table-with-pandas" },
          { id: "2.2", title: "Select, filter and sort", goal: "Choose the columns and rows that you need, and put them in a useful order.", seconds: 103, file: "2-2-select-filter-and-sort" },
          { id: "2.3", title: "Group and summarise", goal: "Calculate totals and averages, and compare the results for each group.", seconds: 102, file: "2-3-group-and-summarise" },
          { id: "2.4", title: "From file to answer: a complete analysis", goal: "Answer a business question with Python, check the result, and report it clearly.", seconds: 105, file: "2-4-from-file-to-answer-a-complete-analysis" },
        ],
      },
    ],
  },
  {
    slug: "python-for-data-analysis-season-2",
    title: "Python for Data Analysis Season 2",
    area: "Data",
    summary: "Clean and join tables, reshape data, draw charts and automate a monthly report.",
    level: "intermediate",
    interests: ["data", "development"],
    skills: ["Data Cleaning", "Data Automation", "Matplotlib"],
    status: "live",
    modules: [
      {
        title: "Prepare the data",
        lessons: [
          { id: "1.1", title: "Clean text, numbers and dates", goal: "Convert untidy text into consistent names, real numbers and real dates.", seconds: 96, file: "1-1-clean-text-numbers-and-dates" },
          { id: "1.2", title: "Handle missing values and duplicates", goal: "Count missing values and repeated rows, and decide what to do with each one.", seconds: 101, file: "1-2-handle-missing-values-and-duplicates" },
          { id: "1.3", title: "Join two tables with merge", goal: "Add columns from a second table, and check that no row is lost or repeated.", seconds: 105, file: "1-3-join-two-tables-with-merge" },
          { id: "1.4", title: "Reshape a table: pivot and melt", goal: "Turn a long table into a grid, and turn a grid back into a long table.", seconds: 103, file: "1-4-reshape-a-table-pivot-and-melt" },
        ],
      },
      {
        title: "Analyse and automate",
        lessons: [
          { id: "2.1", title: "Work with dates and monthly totals", goal: "Take the month from a date, calculate monthly totals, and find periods with no orders.", seconds: 104, file: "2-1-work-with-dates-and-monthly-totals" },
          { id: "2.2", title: "Draw a clear chart", goal: "Draw, label and save a bar chart with Python, and describe the result accurately.", seconds: 107, file: "2-2-draw-a-clear-chart" },
          { id: "2.3", title: "Write reusable functions and check them", goal: "Put a repeated step in a function, and test it with assert.", seconds: 99, file: "2-3-write-reusable-functions-and-check-them" },
          { id: "2.4", title: "Automate a monthly report", goal: "Combine loading, checks and totals in one script that you can run every month.", seconds: 97, file: "2-4-automate-a-monthly-report" },
        ],
      },
    ],
  },
  {
    slug: "data-storytelling",
    title: "Data Storytelling",
    area: "Data",
    summary: "Find the message in figures, choose the right chart and present it to decision-makers.",
    level: "beginner",
    interests: ["data", "operations"],
    skills: ["Data Storytelling", "Data Visualization", "Business Reporting", "Presentation Skills"],
    status: "live",
    modules: [
      {
        title: "Find and show the message",
        lessons: [
          { id: "1.1", title: "Begin with the question", goal: "Define the question, the audience and the decision before you open the data.", seconds: 90, file: "1-1-begin-with-the-question" },
          { id: "1.2", title: "Find the message in the figures", goal: "Compare figures, identify what matters, and write it as one clear sentence.", seconds: 96, file: "1-2-find-the-message-in-the-figures" },
          { id: "1.3", title: "Choose the right chart", goal: "Match the chart to the comparison that the audience needs to see.", seconds: 99, file: "1-3-choose-the-right-chart" },
          { id: "1.4", title: "Make a chart clear", goal: "Improve a chart with a message title, a useful order, limited colour and direct labels.", seconds: 95, file: "1-4-make-a-chart-clear" },
        ],
      },
      {
        title: "Present it honestly",
        lessons: [
          { id: "2.1", title: "Compare fairly", goal: "Use percentages, averages and base sizes correctly when you compare figures.", seconds: 102, file: "2-1-compare-fairly" },
          { id: "2.2", title: "Avoid misleading charts", goal: "Recognise problems with axes, selected data and cause, and correct them.", seconds: 102, file: "2-2-avoid-misleading-charts" },
          { id: "2.3", title: "Structure a short presentation", goal: "Organise a presentation as finding, evidence and action.", seconds: 95, file: "2-3-structure-a-short-presentation" },
          { id: "2.4", title: "Present to decision-makers", goal: "Present figures clearly, answer questions honestly, and agree the next step.", seconds: 94, file: "2-4-present-to-decision-makers" },
        ],
      },
    ],
  },
  {
    slug: "statistics-for-work",
    title: "Statistics for Work",
    area: "Data",
    summary: "Averages, spread, samples, uncertainty, A/B tests and simple forecasts, in plain words.",
    level: "beginner",
    interests: ["data"],
    skills: ["Statistics", "A/B Testing", "Forecasting"],
    status: "live",
    modules: [
      {
        title: "Describe data",
        lessons: [
          { id: "1.1", title: "Average and median", goal: "Choose the mean or the median, and explain when each one misleads.", seconds: 100, file: "1-1-average-and-median" },
          { id: "1.2", title: "Spread: range and standard deviation", goal: "Describe how much values vary, and explain why it matters.", seconds: 103, file: "1-2-spread-range-and-standard-deviation" },
          { id: "1.3", title: "Percentages, points and growth", goal: "Calculate percentage change, use percentage points, and combine growth correctly.", seconds: 102, file: "1-3-percentages-points-and-growth" },
          { id: "1.4", title: "Samples: who was asked, and how many", goal: "Judge whether a sample represents the whole group, and whether it's large enough.", seconds: 101, file: "1-4-samples-who-was-asked-and-how-many" },
        ],
      },
      {
        title: "Draw conclusions",
        lessons: [
          { id: "2.1", title: "Margin of error", goal: "Read a margin of error, estimate one, and describe a result honestly.", seconds: 102, file: "2-1-margin-of-error" },
          { id: "2.2", title: "Correlation is not cause", goal: "Find other explanations for a relationship before you claim a cause.", seconds: 100, file: "2-2-correlation-is-not-cause" },
          { id: "2.3", title: "A/B tests: fair comparison and chance", goal: "Plan a fair A/B test, and decide whether chance could explain the result.", seconds: 98, file: "2-3-a-b-tests-fair-comparison-and-chance" },
          { id: "2.4", title: "Forecast simply, and state the uncertainty", goal: "Make a simple forecast, measure past errors, and give a range.", seconds: 102, file: "2-4-forecast-simply-and-state-the-uncertainty" },
        ],
      },
    ],
  },
  {
    slug: "dashboards-and-kpis",
    title: "Dashboards and KPIs",
    area: "Data",
    summary: "Choose the right measures, define them exactly and build a dashboard that people use.",
    level: "intermediate",
    interests: ["data", "operations"],
    skills: ["Dashboards", "KPI Reporting", "Business Intelligence"],
    status: "live",
    modules: [
      {
        title: "Choose the measures",
        lessons: [
          { id: "1.1", title: "One reader, one decision", goal: "Decide who a dashboard is for, which decision it supports, and whether you need one.", seconds: 91, file: "1-1-one-reader-one-decision" },
          { id: "1.2", title: "Choose your KPIs", goal: "Connect each key measure to a goal and a target, and keep the list short.", seconds: 100, file: "1-2-choose-your-kpis" },
          { id: "1.3", title: "Define each measure exactly", goal: "Write a definition with a formula, a source and an owner, so that everyone gets the same number.", seconds: 101, file: "1-3-define-each-measure-exactly" },
          { id: "1.4", title: "Leading and lagging measures", goal: "Combine early signals with final results, and reduce the side effects of targets.", seconds: 105, file: "1-4-leading-and-lagging-measures" },
        ],
      },
      {
        title: "Build the dashboard",
        lessons: [
          { id: "2.1", title: "Design the layout", goal: "Arrange a page so that the reader sees the most important information first.", seconds: 101, file: "2-1-design-the-layout" },
          { id: "2.2", title: "Prepare the data", goal: "Organise data into facts and dimensions, so that every chart uses the same figures.", seconds: 107, file: "2-2-prepare-the-data" },
          { id: "2.3", title: "Filters, comparisons and alerts", goal: "Let readers explore safely, compare equal periods, and send alerts that lead to action.", seconds: 99, file: "2-3-filters-comparisons-and-alerts" },
          { id: "2.4", title: "Launch, review and retire", goal: "Check a dashboard before launch, review it regularly, and remove it when it isn't needed.", seconds: 102, file: "2-4-launch-review-and-retire" },
        ],
      },
    ],
  },
  {
    slug: "machine-learning-basics",
    title: "Machine Learning Basics",
    area: "Data",
    summary: "What machine learning is, how it’s trained and measured, and how to use it responsibly.",
    level: "beginner",
    interests: ["data", "ai"],
    skills: ["Machine Learning", "Predictive Modeling", "Model Evaluation"],
    status: "live",
    modules: [
      {
        title: "Learn from data",
        lessons: [
          { id: "1.1", title: "What machine learning is, and when rules are better", goal: "Explain what machine learning is, and decide when a simple rule is the better choice.", seconds: 96, file: "1-1-what-machine-learning-is-and-when-rules-are-better" },
          { id: "1.2", title: "Data: examples, features and labels", goal: "Read a training table, identify its features and label, and find common data problems.", seconds: 98, file: "1-2-data-examples-features-and-labels" },
          { id: "1.3", title: "Train, validate and test", goal: "Divide examples into three sets, and explain why each set has a separate purpose.", seconds: 97, file: "1-3-train-validate-and-test" },
          { id: "1.4", title: "Predict a number with a line", goal: "Use a simple line to predict a number, and calculate the average size of its errors.", seconds: 100, file: "1-4-predict-a-number-with-a-line" },
        ],
      },
      {
        title: "Judge and use a model",
        lessons: [
          { id: "2.1", title: "Predict a category with a decision tree", goal: "Follow a decision tree, and explain how it chooses its questions from examples.", seconds: 99, file: "2-1-predict-a-category-with-a-decision-tree" },
          { id: "2.2", title: "Accuracy, precision and recall", goal: "Calculate accuracy, precision and recall, and choose the measure that suits the decision.", seconds: 102, file: "2-2-accuracy-precision-and-recall" },
          { id: "2.3", title: "Overfitting, leakage and biased data", goal: "Identify three reasons why a model looks better than it is, and correct them.", seconds: 105, file: "2-3-overfitting-leakage-and-biased-data" },
          { id: "2.4", title: "From model to use", goal: "Introduce a model safely, monitor and retrain it, and keep people responsible for decisions.", seconds: 103, file: "2-4-from-model-to-use" },
        ],
      },
    ],
  },
  {
    slug: "data-engineering-basics",
    title: "Data Engineering Basics",
    area: "Data",
    summary: "Move, transform, test and schedule data so that reports can be trusted.",
    level: "intermediate",
    interests: ["data", "development"],
    skills: ["Data Engineering", "ETL", "Data Warehousing", "Data Pipelines", "Data Modeling"],
    status: "live",
    modules: [
      {
        title: "Move and transform",
        lessons: [
          { id: "1.1", title: "What a data engineer does", goal: "Describe the path from a source system to a report, and explain who is responsible for each part.", seconds: 104, file: "1-1-what-a-data-engineer-does" },
          { id: "1.2", title: "Databases, warehouses and lakes", goal: "Compare three places to store data, and choose a suitable one for a task.", seconds: 109, file: "1-2-databases-warehouses-and-lakes" },
          { id: "1.3", title: "Extract and load data safely", goal: "Choose between a full and an incremental load, and make a load safe to run again.", seconds: 108, file: "1-3-extract-and-load-data-safely" },
          { id: "1.4", title: "Transform data in layers with SQL", goal: "Organise SQL transformations into raw, clean and report layers.", seconds: 106, file: "1-4-transform-data-in-layers-with-sql" },
        ],
      },
      {
        title: "Test and run",
        lessons: [
          { id: "2.1", title: "Model facts and dimensions", goal: "Choose the detail of a fact table, and keep the history of a dimension.", seconds: 109, file: "2-1-model-facts-and-dimensions" },
          { id: "2.2", title: "Test data quality automatically", goal: "Write data tests as queries, and decide what happens when a test fails.", seconds: 103, file: "2-2-test-data-quality-automatically" },
          { id: "2.3", title: "Schedule, monitor and recover", goal: "Run a pipeline on a schedule, notice problems early, and recover without errors.", seconds: 108, file: "2-3-schedule-monitor-and-recover" },
          { id: "2.4", title: "Privacy, cost and ownership", goal: "Protect personal data, control costs, and agree who is responsible for each dataset.", seconds: 105, file: "2-4-privacy-cost-and-ownership" },
        ],
      },
    ],
  },
  {
    slug: "power-bi-basics",
    title: "Power BI Basics",
    area: "Data",
    summary: "Clean data with Power Query, build a star schema, write DAX measures, then design, share and protect a report.",
    level: "beginner",
    interests: ["data", "operations"],
    skills: ["Power BI", "Microsoft Power BI", "DAX", "Power Query", "Data Modeling", "Data Visualization", "Business Intelligence", "Star Schema", "Dashboards"],
    status: "live",
    modules: [
      {
        title: "Prepare and model data",
        lessons: [
          { id: "1.1", title: "What Power BI does", goal: "Explain the parts of Power BI, the order of work, and when a spreadsheet is enough.", seconds: 106, file: "1-1-what-power-bi-does" },
          { id: "1.2", title: "Get and clean data with Power Query", goal: "Clean a table with recorded steps that run again at every refresh.", seconds: 117, file: "1-2-get-and-clean-data-with-power-query" },
          { id: "1.3", title: "Build a star schema", goal: "Organise tables into facts and dimensions, and connect them with one-to-many relationships.", seconds: 118, file: "1-3-build-a-star-schema" },
          { id: "1.4", title: "Add a date table", goal: "Build a complete date table, mark it, and sort months in calendar order.", seconds: 99, file: "1-4-add-a-date-table" },
        ],
      },
      {
        title: "Measure and share",
        lessons: [
          { id: "2.1", title: "Write measures with DAX", goal: "Write explicit measures for totals, counts and averages, and know when to use a calculated column.", seconds: 108, file: "2-1-write-measures-with-dax" },
          { id: "2.2", title: "Filter context and CALCULATE", goal: "Explain why a measure changes from cell to cell, and change its filters on purpose.", seconds: 123, file: "2-2-filter-context-and-calculate" },
          { id: "2.3", title: "Build a clear report page", goal: "Choose suitable visuals, write titles that state the message, and make the page fast and accessible.", seconds: 110, file: "2-3-build-a-clear-report-page" },
          { id: "2.4", title: "Publish, refresh and protect", goal: "Publish a report, keep it up to date, and control who can see which rows.", seconds: 116, file: "2-4-publish-refresh-and-protect" },
        ],
      },
    ],
  },
  {
    slug: "statistics-for-data-science",
    title: "Statistics for Data Science",
    area: "Data",
    summary: "Distributions, confidence intervals, hypothesis tests, A/B tests and regression, with Python code you can run.",
    level: "intermediate",
    interests: ["data"],
    skills: ["Statistics", "Statistical Analysis", "Hypothesis Testing", "A/B Testing", "Regression Analysis", "Probability", "SciPy", "Data Science", "Statistical Modeling"],
    status: "live",
    modules: [
      {
        title: "Describe uncertainty",
        lessons: [
          { id: "1.1", title: "Explore the shape of your data", goal: "Describe the centre, spread, skew and outliers of a column before you test anything.", seconds: 108, file: "1-1-explore-the-shape-of-your-data" },
          { id: "1.2", title: "Probability and distributions", goal: "Match a business question to the binomial, Poisson or normal distribution, and calculate a probability.", seconds: 114, file: "1-2-probability-and-distributions" },
          { id: "1.3", title: "Sampling and the central limit theorem", goal: "Explain how sample means vary, calculate a standard error, and recognise bias that size can't fix.", seconds: 109, file: "1-3-sampling-and-the-central-limit-theorem" },
          { id: "1.4", title: "Confidence intervals", goal: "Calculate an interval for a mean, a proportion and a median, and explain it correctly.", seconds: 102, file: "1-4-confidence-intervals" },
        ],
      },
      {
        title: "Test and model",
        lessons: [
          { id: "2.1", title: "Hypothesis tests", goal: "Run a t-test in Python, state its p-value correctly, and explain the two kinds of error.", seconds: 106, file: "2-1-hypothesis-tests" },
          { id: "2.2", title: "A/B tests in practice", goal: "Plan the size of an A/B test in Python, and report its result without common mistakes.", seconds: 108, file: "2-2-a-b-tests-in-practice" },
          { id: "2.3", title: "Linear regression", goal: "Fit a linear regression, read its coefficients and intervals, and check whether the model is suitable.", seconds: 120, file: "2-3-linear-regression" },
          { id: "2.4", title: "Logistic regression and choosing a method", goal: "Model a yes or no outcome with odds and probabilities, choose a suitable method, and report it honestly.", seconds: 101, file: "2-4-logistic-regression-and-choosing-a-method" },
        ],
      },
    ],
  },
  {
    slug: "machine-learning-with-python",
    title: "Machine Learning with Python",
    area: "Data",
    summary: "Train, compare, tune and explain models with scikit-learn, from a first baseline to a saved pipeline.",
    level: "intermediate",
    interests: ["data", "ai"],
    skills: ["Machine Learning", "scikit-learn", "Python", "Predictive Modeling", "Feature Engineering", "Model Evaluation", "Random Forest", "Clustering", "Data Science"],
    status: "live",
    modules: [
      {
        title: "Build a sound model",
        lessons: [
          { id: "1.1", title: "Your first model with scikit-learn", goal: "Train a model on known answers, test it on new rows, and compare it with a simple baseline.", seconds: 100, file: "1-1-your-first-model-with-scikit-learn" },
          { id: "1.2", title: "Prepare features with a pipeline", goal: "Fill gaps, scale numbers and encode text in one pipeline that learns only from training rows.", seconds: 100, file: "1-2-prepare-features-with-a-pipeline" },
          { id: "1.3", title: "Compare models with cross-validation", goal: "Use cross-validation to compare two models, and decide whether a difference is worth acting on.", seconds: 97, file: "1-3-compare-models-with-cross-validation" },
          { id: "1.4", title: "Measure a classifier", goal: "Read a confusion matrix, precision, recall and curves, and choose a threshold by cost.", seconds: 99, file: "1-4-measure-a-classifier" },
        ],
      },
      {
        title: "Improve and explain it",
        lessons: [
          { id: "2.1", title: "Trees, forests and gradient boosting", goal: "Explain how three tree-based models work, train gradient boosting, and decide when each one suits.", seconds: 102, file: "2-1-trees-forests-and-gradient-boosting" },
          { id: "2.2", title: "Tune without fooling yourself", goal: "Search for good settings, recognise a score that is too good, and use the test set once.", seconds: 101, file: "2-2-tune-without-fooling-yourself" },
          { id: "2.3", title: "Imbalanced data and explanations", goal: "Measure a model for rare cases, find which inputs it uses, and check its errors by group.", seconds: 106, file: "2-3-imbalanced-data-and-explanations" },
          { id: "2.4", title: "Group customers, then hand over a model", goal: "Find customer groups with k-means, save a model safely, and document it for the next person.", seconds: 102, file: "2-4-group-customers-then-hand-over-a-model" },
        ],
      },
    ],
  },
  {
    slug: "deep-learning-basics",
    title: "Deep Learning Basics",
    area: "Data",
    summary: "Build and train neural networks in PyTorch: the training loop, overfitting, images, and reusing trained networks.",
    level: "intermediate",
    interests: ["data", "ai"],
    skills: ["Deep Learning", "Neural Networks", "PyTorch", "Computer Vision", "Convolutional Neural Networks", "Machine Learning", "Artificial Intelligence", "Data Science"],
    status: "live",
    modules: [
      {
        title: "How a network learns",
        lessons: [
          { id: "1.1", title: "From a line to a neural network", goal: "Explain how neurons form a network, and decide when a simpler model is the better choice.", seconds: 106, file: "1-1-from-a-line-to-a-neural-network" },
          { id: "1.2", title: "Tensors and your first network in PyTorch", goal: "Put data in a tensor, check its shape and type, and pass it through a small network.", seconds: 101, file: "1-2-tensors-and-your-first-network-in-pytorch" },
          { id: "1.3", title: "How training works", goal: "Explain loss, gradient and learning rate, and calculate one training step by hand.", seconds: 103, file: "1-3-how-training-works" },
          { id: "1.4", title: "The training loop", goal: "Write a complete training loop, evaluate the model correctly, and read a loss curve.", seconds: 104, file: "1-4-the-training-loop" },
        ],
      },
      {
        title: "Images, sequences and real projects",
        lessons: [
          { id: "2.1", title: "Prevent overfitting", goal: "Recognise overfitting in a validation curve, and choose a suitable way to reduce it.", seconds: 108, file: "2-1-prevent-overfitting" },
          { id: "2.2", title: "Images with convolutional networks", goal: "Explain filters and pooling, and read the code of a small image network.", seconds: 103, file: "2-2-images-with-convolutional-networks" },
          { id: "2.3", title: "Reuse a trained network", goal: "Adapt a pretrained network to a new task, and check its licence and its limits.", seconds: 104, file: "2-3-reuse-a-trained-network" },
          { id: "2.4", title: "Run a deep learning project", goal: "Plan a project, find training faults in order, and save a model that others can use.", seconds: 109, file: "2-4-run-a-deep-learning-project" },
        ],
      },
    ],
  },
  {
    slug: "big-data-with-apache-spark",
    title: "Big Data with Apache Spark",
    area: "Data",
    summary: "Work with large tables in PySpark: DataFrames, joins, shuffles, partitions, streaming and a reliable daily job.",
    level: "intermediate",
    interests: ["data", "development"],
    skills: ["Apache Spark", "PySpark", "Spark", "Big Data", "Spark SQL", "Structured Streaming", "Data Engineering", "Data Pipelines", "ETL", "Parquet"],
    status: "live",
    modules: [
      {
        title: "Work with DataFrames",
        lessons: [
          { id: "1.1", title: "When data outgrows one machine", goal: "Decide whether you need Spark, and explain how a driver, executors and partitions share the work.", seconds: 93, file: "1-1-when-data-outgrows-one-machine" },
          { id: "1.2", title: "Read, select and filter data", goal: "Read a file with an explicit schema, choose rows and columns, and store the data as Parquet.", seconds: 104, file: "1-2-read-select-and-filter-data" },
          { id: "1.3", title: "Lazy evaluation and the plan", goal: "Tell transformations from actions, and read the main steps of a query plan.", seconds: 100, file: "1-3-lazy-evaluation-and-the-plan" },
          { id: "1.4", title: "Group, join and use SQL", goal: "Calculate totals, add columns from another table, and rank rows in PySpark or SQL.", seconds: 105, file: "1-4-group-join-and-use-sql" },
        ],
      },
      {
        title: "Make it fast and reliable",
        lessons: [
          { id: "2.1", title: "Shuffles, skew and joins", goal: "Find the expensive steps in a job, use a broadcast join, and recognise a skewed key.", seconds: 111, file: "2-1-shuffles-skew-and-joins" },
          { id: "2.2", title: "Partitions, files and caching", goal: "Store data in useful folders, avoid small files, and cache only what you reuse.", seconds: 111, file: "2-2-partitions-files-and-caching" },
          { id: "2.3", title: "Streams with Structured Streaming", goal: "Process new files as they arrive, handle late events, and restart without losing your place.", seconds: 103, file: "2-3-streams-with-structured-streaming" },
          { id: "2.4", title: "A reliable daily job", goal: "Build a daily job that can run twice, checks its data, and has a test and a log.", seconds: 99, file: "2-4-a-reliable-daily-job" },
        ],
      },
    ],
  },
  {
    slug: "mlops-basics",
    title: "MLOps Basics",
    area: "Data",
    summary: "Take a model from notebook to daily use: repeatable training, tracking, release checks, monitoring and retraining.",
    level: "advanced",
    interests: ["data", "ai", "development"],
    skills: ["MLOps", "MLflow", "Model Deployment", "Model Monitoring", "Machine Learning Engineering", "Machine Learning", "Model Governance", "CI/CD"],
    status: "live",
    modules: [
      {
        title: "From notebook to release",
        lessons: [
          { id: "1.1", title: "Why models fail after the notebook", goal: "Explain what happens to a model after training, and choose the MLOps practices that a small team needs.", seconds: 100, file: "1-1-why-models-fail-after-the-notebook" },
          { id: "1.2", title: "Make training repeatable", goal: "Turn a notebook into a script that gives the same model from the same inputs.", seconds: 102, file: "1-2-make-training-repeatable" },
          { id: "1.3", title: "Track experiments and register models", goal: "Record each training run with MLflow, and use a registry to control which model is in use.", seconds: 100, file: "1-3-track-experiments-and-register-models" },
          { id: "1.4", title: "Test data and models before release", goal: "Build a release gate that checks the data, the scores, each customer group and the model's behaviour.", seconds: 106, file: "1-4-test-data-and-models-before-release" },
        ],
      },
      {
        title: "Run and watch a model",
        lessons: [
          { id: "2.1", title: "Serve predictions", goal: "Choose batch or real-time predictions, check every input, and avoid training-serving skew.", seconds: 104, file: "2-1-serve-predictions" },
          { id: "2.2", title: "Release safely", goal: "Release a model in stages, compare it with the current one, and return to the old version quickly.", seconds: 104, file: "2-2-release-safely" },
          { id: "2.3", title: "Monitor data and performance", goal: "Monitor the service, the inputs and the results, and calculate drift with the population stability index.", seconds: 111, file: "2-3-monitor-data-and-performance" },
          { id: "2.4", title: "Retrain, govern and retire", goal: "Decide when to retrain, keep an audit record, check fairness and privacy, and retire a model properly.", seconds: 102, file: "2-4-retrain-govern-and-retire" },
        ],
      },
    ],
  },
  {
    slug: "spreadsheet-skills",
    title: "Spreadsheet Skills",
    area: "Data",
    summary: "Clean data, write reliable formulas, use pivot tables and build a monthly report.",
    level: "beginner",
    interests: ["data", "finance", "operations"],
    skills: ["Excel", "Microsoft Excel", "Google Sheets", "Spreadsheets", "Pivot Tables"],
    status: "live",
    modules: [
      {
        title: "Data and formulas",
        lessons: [
          { id: "1.1", title: "Organise data as a proper table", goal: "Arrange data in rows and columns so that formulas and pivot tables work correctly.", seconds: 98, file: "1-1-organise-data-as-a-proper-table" },
          { id: "1.2", title: "Clean the data", goal: "Find and correct extra spaces, numbers stored as text, unclear dates and duplicates.", seconds: 104, file: "1-2-clean-the-data" },
          { id: "1.3", title: "Formulas and references", goal: "Write formulas that remain correct when you copy them to other cells.", seconds: 103, file: "1-3-formulas-and-references" },
          { id: "1.4", title: "Conditional totals", goal: "Add, count and average only the records that meet your conditions.", seconds: 104, file: "1-4-conditional-totals" },
        ],
      },
      {
        title: "Analyse and report",
        lessons: [
          { id: "2.1", title: "Look up values in another table", goal: "Find a matching value with XLOOKUP or VLOOKUP, and handle values that are missing.", seconds: 99, file: "2-1-look-up-values-in-another-table" },
          { id: "2.2", title: "Summarise with a pivot table", goal: "Build a pivot table that groups, totals and compares your data without formulas.", seconds: 101, file: "2-2-summarise-with-a-pivot-table" },
          { id: "2.3", title: "IF logic and error checks", goal: "Use IF to label results, and find errors before a reader does.", seconds: 99, file: "2-3-if-logic-and-error-checks" },
          { id: "2.4", title: "Build a reliable monthly report", goal: "Create a report that updates when you change one date, and check it before you share it.", seconds: 95, file: "2-4-build-a-reliable-monthly-report" },
        ],
      },
    ],
  },
  {
    slug: "spreadsheet-skills-season-2",
    title: "Spreadsheet Skills Season 2",
    area: "Data",
    summary: "Dynamic lists, two-way lookups, what-if tables, budgets, protection and interactive summaries.",
    level: "intermediate",
    interests: ["data", "finance", "operations"],
    skills: ["Advanced Excel", "Financial Modeling", "Power Query"],
    status: "live",
    modules: [
      {
        title: "Stronger formulas",
        lessons: [
          { id: "1.1", title: "Build dynamic lists", goal: "Use FILTER, SORT and UNIQUE to create lists that update when the data changes.", seconds: 121, file: "1-1-build-dynamic-lists" },
          { id: "1.2", title: "Look up with two conditions", goal: "Find the correct value when one column isn't enough to identify it.", seconds: 108, file: "1-2-look-up-with-two-conditions" },
          { id: "1.3", title: "Dates, working days and ageing", goal: "Calculate deadlines and working days, and group unpaid invoices by age.", seconds: 114, file: "1-3-dates-working-days-and-ageing" },
          { id: "1.4", title: "Combine files with a repeatable import", goal: "Import, clean and combine several files in steps that you can run again.", seconds: 113, file: "1-4-combine-files-with-a-repeatable-import" },
        ],
      },
      {
        title: "Models and reports",
        lessons: [
          { id: "2.1", title: "Scenarios and what-if tables", goal: "Compare possible results by changing the inputs, without rewriting any formulas.", seconds: 116, file: "2-1-scenarios-and-what-if-tables" },
          { id: "2.2", title: "Compare a budget with actual results", goal: "Build a model that calculates variances correctly and shows which ones need an explanation.", seconds: 125, file: "2-2-compare-a-budget-with-actual-results" },
          { id: "2.3", title: "Protect, document and audit a workbook", goal: "Prevent accidental changes, explain how a workbook works, and find hidden errors.", seconds: 111, file: "2-3-protect-document-and-audit-a-workbook" },
          { id: "2.4", title: "Build an interactive summary", goal: "Create a summary that readers control with drop-down lists, and test that it's correct.", seconds: 117, file: "2-4-build-an-interactive-summary" },
        ],
      },
    ],
  },
  {
    slug: "linux-command-line-basics",
    title: "Linux Command Line Basics",
    area: "Cloud and DevOps",
    summary: "Work in a terminal: files, text, permissions, services, remote servers and a first shell script.",
    level: "beginner",
    interests: ["cloud", "development"],
    skills: ["Linux", "Bash", "Shell Scripting", "Command Line", "Unix", "SSH"],
    status: "live",
    modules: [
      {
        title: "Find your way",
        lessons: [
          { id: "1.1", title: "What the command line is for", goal: "Explain what a shell is, read the prompt, and run a command with options and arguments.", seconds: 98, file: "1-1-what-the-command-line-is-for" },
          { id: "1.2", title: "Files and folders", goal: "Move around the file system, and create, copy, move and delete files safely.", seconds: 104, file: "1-2-files-and-folders" },
          { id: "1.3", title: "Read, search and filter text", goal: "Read a log file, find the lines you need, and join commands with pipes.", seconds: 103, file: "1-3-read-search-and-filter-text" },
          { id: "1.4", title: "Permissions and ownership", goal: "Read a file's permissions, change them, and explain why you shouldn't work as root.", seconds: 103, file: "1-4-permissions-and-ownership" },
        ],
      },
      {
        title: "Run a server",
        lessons: [
          { id: "2.1", title: "Processes and services", goal: "List and stop processes, and check a service's status and logs.", seconds: 106, file: "2-1-processes-and-services" },
          { id: "2.2", title: "Install software with a package manager", goal: "Install, update and remove software from trusted repositories.", seconds: 108, file: "2-2-install-software-with-a-package-manager" },
          { id: "2.3", title: "Connect securely to a remote server", goal: "Connect to a server with SSH and a key pair, and copy files to it.", seconds: 103, file: "2-3-connect-securely-to-a-remote-server" },
          { id: "2.4", title: "Write a small shell script", goal: "Write a script with a variable, a condition and a loop, check its exit code, and schedule it.", seconds: 97, file: "2-4-write-a-small-shell-script" },
        ],
      },
    ],
  },
  {
    slug: "git-and-version-control",
    title: "Git and Version Control",
    area: "Cloud and DevOps",
    summary: "Commit, branch, merge, resolve conflicts, review pull requests and undo mistakes safely.",
    level: "beginner",
    interests: ["development", "cloud"],
    skills: ["Git", "Version Control", "GitHub", "GitLab", "Code Review", "Pull Requests"],
    status: "live",
    modules: [
      {
        title: "Your own repository",
        lessons: [
          { id: "1.1", title: "What version control solves", goal: "Explain what version control records, and use the terms working copy, repository and commit.", seconds: 102, file: "1-1-what-version-control-solves" },
          { id: "1.2", title: "Make your first commits", goal: "Create a repository, commit changes with clear messages, and keep unwanted files out.", seconds: 101, file: "1-2-make-your-first-commits" },
          { id: "1.3", title: "Branch and merge", goal: "Create a branch, switch between branches, and merge your work into main.", seconds: 97, file: "1-3-branch-and-merge" },
          { id: "1.4", title: "Resolve a merge conflict", goal: "Explain why a conflict happens, read the conflict markers, and finish the merge.", seconds: 104, file: "1-4-resolve-a-merge-conflict" },
        ],
      },
      {
        title: "Work with a team",
        lessons: [
          { id: "2.1", title: "Work with a remote repository", goal: "Clone a repository, and share commits with fetch, pull and push.", seconds: 107, file: "2-1-work-with-a-remote-repository" },
          { id: "2.2", title: "Pull requests and code review", goal: "Propose a change with a pull request, and write review comments that help.", seconds: 103, file: "2-2-pull-requests-and-code-review" },
          { id: "2.3", title: "Undo mistakes safely", goal: "Choose the right command to undo a change, without damaging shared history.", seconds: 104, file: "2-3-undo-mistakes-safely" },
          { id: "2.4", title: "A team workflow", goal: "Use short-lived branches, tags and a protected main branch, and write a simple team agreement.", seconds: 103, file: "2-4-a-team-workflow" },
        ],
      },
    ],
  },
  {
    slug: "cloud-fundamentals",
    title: "Cloud Fundamentals",
    area: "Cloud and DevOps",
    summary: "What the cloud is: compute, storage, networks, availability, scaling and cost, without vendor jargon.",
    level: "beginner",
    interests: ["cloud"],
    skills: ["Cloud Computing", "AWS", "Microsoft Azure", "Google Cloud Platform", "Cloud Infrastructure", "Cloud Architecture"],
    status: "live",
    modules: [
      {
        title: "What you rent",
        lessons: [
          { id: "1.1", title: "What the cloud is and how you pay", goal: "Explain what cloud computing is, how it is charged, and the main service and deployment models.", seconds: 108, file: "1-1-what-the-cloud-is-and-how-you-pay" },
          { id: "1.2", title: "Compute: virtual machines, containers and functions", goal: "Describe virtual machines, containers and functions, and choose between them.", seconds: 103, file: "1-2-compute-virtual-machines-containers-and-functions" },
          { id: "1.3", title: "Storage and databases", goal: "Choose the right kind of storage and database for each kind of data.", seconds: 116, file: "1-3-storage-and-databases" },
          { id: "1.4", title: "Networks in the cloud", goal: "Describe the network parts that carry a customer's request to your application.", seconds: 113, file: "1-4-networks-in-the-cloud" },
        ],
      },
      {
        title: "Run it well",
        lessons: [
          { id: "2.1", title: "Regions, zones and availability", goal: "Use zones, replicas and backups to keep a service available, and state recovery targets in plain words.", seconds: 105, file: "2-1-regions-zones-and-availability" },
          { id: "2.2", title: "Scale up and down automatically", goal: "Explain vertical and horizontal scaling, read an autoscaling rule, and say why stateless design matters.", seconds: 113, file: "2-2-scale-up-and-down-automatically" },
          { id: "2.3", title: "Estimate and control cost", goal: "Estimate a monthly cloud bill, and control it with budgets, alerts and good habits.", seconds: 116, file: "2-3-estimate-and-control-cost" },
          { id: "2.4", title: "Plan a small deployment", goal: "Plan a simple, available and affordable cloud deployment for a small application.", seconds: 97, file: "2-4-plan-a-small-deployment" },
        ],
      },
    ],
  },
  {
    slug: "containers-and-kubernetes-basics",
    title: "Containers and Kubernetes Basics",
    area: "Cloud and DevOps",
    summary: "Build images, run containers, then deploy, roll out and troubleshoot on Kubernetes.",
    level: "intermediate",
    interests: ["cloud", "development"],
    skills: ["Docker", "Kubernetes", "Containers", "Containerization", "Microservices"],
    status: "live",
    modules: [
      {
        title: "Containers",
        lessons: [
          { id: "1.1", title: "What a container is", goal: "Explain what a container is, and how it differs from an image and from a virtual machine.", seconds: 100, file: "1-1-what-a-container-is" },
          { id: "1.2", title: "Build an image", goal: "Write a short Dockerfile, build an image from it, and keep the image small.", seconds: 101, file: "1-2-build-an-image" },
          { id: "1.3", title: "Run and connect containers", goal: "Run a container, reach it through a port, read its logs, and connect two containers.", seconds: 100, file: "1-3-run-and-connect-containers" },
          { id: "1.4", title: "Keep data and configuration outside", goal: "Store data in volumes, pass configuration at run time, and keep secrets out of images.", seconds: 104, file: "1-4-keep-data-and-configuration-outside" },
        ],
      },
      {
        title: "Kubernetes",
        lessons: [
          { id: "2.1", title: "Why you need an orchestrator", goal: "Explain what Kubernetes adds to containers, and name the parts of a cluster.", seconds: 108, file: "2-1-why-you-need-an-orchestrator" },
          { id: "2.2", title: "Pods, deployments and services", goal: "Write a minimal deployment and a service, and explain how labels connect them.", seconds: 107, file: "2-2-pods-deployments-and-services" },
          { id: "2.3", title: "Roll out and roll back", goal: "Release a new version without downtime, add health probes, and return to the previous version.", seconds: 108, file: "2-3-roll-out-and-roll-back" },
          { id: "2.4", title: "Keep a cluster tidy and healthy", goal: "Organise a cluster with namespaces and limits, and find out why a pod fails.", seconds: 108, file: "2-4-keep-a-cluster-tidy-and-healthy" },
        ],
      },
    ],
  },
  {
    slug: "build-and-release-pipelines",
    title: "Build and Release Pipelines",
    area: "Cloud and DevOps",
    summary: "CI/CD from commit to production: automated tests, artefacts, environments, release strategies and delivery metrics.",
    level: "intermediate",
    interests: ["cloud", "development"],
    skills: ["CI/CD", "Continuous Integration", "Continuous Delivery", "DevOps", "Jenkins", "GitHub Actions", "Release Management"],
    status: "live",
    modules: [
      {
        title: "Build and test",
        lessons: [
          { id: "1.1", title: "What a pipeline does", goal: "Describe how a pipeline takes a change from commit to production, and name its parts.", seconds: 107, file: "1-1-what-a-pipeline-does" },
          { id: "1.2", title: "Build and test on every change", goal: "Set up a build and test stage that gives fast feedback and stops a bad change.", seconds: 100, file: "1-2-build-and-test-on-every-change" },
          { id: "1.3", title: "Package and store artefacts", goal: "Build an artefact once, give it a version, and promote the same artefact from a registry.", seconds: 107, file: "1-3-package-and-store-artefacts" },
          { id: "1.4", title: "Environments, configuration and secrets", goal: "Run one artefact in every environment by keeping configuration and secrets outside it.", seconds: 110, file: "1-4-environments-configuration-and-secrets" },
        ],
      },
      {
        title: "Release",
        lessons: [
          { id: "2.1", title: "Deploy with confidence", goal: "Automate a deployment with approvals, smoke tests and safe database changes.", seconds: 108, file: "2-1-deploy-with-confidence" },
          { id: "2.2", title: "Release strategies", goal: "Choose between rolling, blue-green, canary and feature-flag releases, and plan the rollback.", seconds: 104, file: "2-2-release-strategies" },
          { id: "2.3", title: "Keep the pipeline fast and reliable", goal: "Speed up a pipeline with caching and parallel jobs, deal with flaky tests, and keep main green.", seconds: 99, file: "2-3-keep-the-pipeline-fast-and-reliable" },
          { id: "2.4", title: "Measure delivery", goal: "Collect the five DORA software delivery metrics, and decide what to improve first.", seconds: 109, file: "2-4-measure-delivery" },
        ],
      },
    ],
  },
  {
    slug: "infrastructure-as-code",
    title: "Infrastructure as Code",
    area: "Cloud and DevOps",
    summary: "Describe infrastructure in files: plan and apply, state, modules, environments, reviews and drift.",
    level: "intermediate",
    interests: ["cloud", "development"],
    skills: ["Infrastructure as Code", "Terraform", "OpenTofu", "IaC", "Cloud Automation", "DevOps"],
    status: "live",
    modules: [
      {
        title: "Describe and apply",
        lessons: [
          { id: "1.1", title: "Why define infrastructure in code", goal: "Explain why teams describe infrastructure in files, and what \"declarative\" means.", seconds: 104, file: "1-1-why-define-infrastructure-in-code" },
          { id: "1.2", title: "Resources, variables and outputs", goal: "Write a small configuration with two linked resources, an input variable and an output.", seconds: 102, file: "1-2-resources-variables-and-outputs" },
          { id: "1.3", title: "Plan, then apply", goal: "Follow the write, init, plan, apply workflow, and read a plan before you approve it.", seconds: 111, file: "1-3-plan-then-apply" },
          { id: "1.4", title: "State and where to keep it", goal: "Explain what state is, and keep it in shared, locked storage.", seconds: 105, file: "1-4-state-and-where-to-keep-it" },
        ],
      },
      {
        title: "Work as a team",
        lessons: [
          { id: "2.1", title: "Reusable modules", goal: "Call a module with inputs and a pinned version, and decide when a module is worth writing.", seconds: 101, file: "2-1-reusable-modules" },
          { id: "2.2", title: "Several environments from one code base", goal: "Build dev, staging and production from the same files, with a variable file and a separate state for each.", seconds: 103, file: "2-2-several-environments-from-one-code-base" },
          { id: "2.3", title: "Review and test changes", goal: "Review a plan in a pull request, and add format, validation and policy checks to the pipeline.", seconds: 104, file: "2-3-review-and-test-changes" },
          { id: "2.4", title: "Detect and fix drift", goal: "Find differences between the code and the real infrastructure, and bring them back into line.", seconds: 104, file: "2-4-detect-and-fix-drift" },
        ],
      },
    ],
  },
  {
    slug: "site-reliability-and-monitoring",
    title: "Site Reliability and Monitoring",
    area: "Cloud and DevOps",
    summary: "Set reliability targets, measure them, alert well, handle incidents and reduce toil.",
    level: "advanced",
    interests: ["cloud", "operations"],
    skills: ["Site Reliability Engineering", "SRE", "Monitoring", "Observability", "Incident Management", "SLO"],
    status: "live",
    modules: [
      {
        title: "Define and measure",
        lessons: [
          { id: "1.1", title: "Reliability as a target", goal: "Explain why 100 per cent is the wrong goal, and convert an availability target into minutes of downtime.", seconds: 109, file: "1-1-reliability-as-a-target" },
          { id: "1.2", title: "Indicators, objectives and error budgets", goal: "Define an SLI and an SLO for a service, and calculate its error budget.", seconds: 116, file: "1-2-indicators-objectives-and-error-budgets" },
          { id: "1.3", title: "Metrics, logs and traces", goal: "Choose the right signal for a question, and read the four golden signals of a service.", seconds: 114, file: "1-3-metrics-logs-and-traces" },
          { id: "1.4", title: "Alerts worth waking someone for", goal: "Design alerts on user symptoms and budget burn rate, each with a runbook.", seconds: 98, file: "1-4-alerts-worth-waking-someone-for" },
        ],
      },
      {
        title: "Respond and improve",
        lessons: [
          { id: "2.1", title: "On call and incident response", goal: "Run an on-call rota, grade an incident by severity, and mitigate before you investigate.", seconds: 99, file: "2-1-on-call-and-incident-response" },
          { id: "2.2", title: "Reviews without blame", goal: "Run a post-incident review that produces a timeline, contributing causes and owned actions.", seconds: 98, file: "2-2-reviews-without-blame" },
          { id: "2.3", title: "Capacity and load testing", goal: "Forecast peak demand, find a service's limit with a load test, and plan headroom.", seconds: 102, file: "2-3-capacity-and-load-testing" },
          { id: "2.4", title: "Reduce toil and release safely", goal: "Measure toil, decide what to automate, and use the error budget to set the pace of releases.", seconds: 104, file: "2-4-reduce-toil-and-release-safely" },
        ],
      },
    ],
  },
  {
    slug: "platform-engineering",
    title: "Platform Engineering",
    area: "Cloud and DevOps",
    summary: "Golden paths, self-service, a developer portal, and running the platform as a product.",
    level: "advanced",
    interests: ["cloud", "development"],
    skills: ["Platform Engineering", "Internal Developer Platform", "DevOps", "Developer Experience", "Cloud Infrastructure"],
    status: "live",
    modules: [
      {
        title: "What a platform is",
        lessons: [
          { id: "1.1", title: "What a platform team does", goal: "Explain what a platform team does, and how it differs from an operations team and from DevOps.", seconds: 115, file: "1-1-what-a-platform-team-does" },
          { id: "1.2", title: "Golden paths", goal: "Design a supported default route that takes a new service to production, and keep it optional.", seconds: 117, file: "1-2-golden-paths" },
          { id: "1.3", title: "Self-service with guardrails", goal: "Design self-service requests that include policy and limits, so that no ticket is needed.", seconds: 117, file: "1-3-self-service-with-guardrails" },
          { id: "1.4", title: "The developer portal and service catalogue", goal: "Describe what a portal and a catalogue contain, and use scorecards to improve service health.", seconds: 105, file: "1-4-the-developer-portal-and-service-catalogue" },
        ],
      },
      {
        title: "Run it as a product",
        lessons: [
          { id: "2.1", title: "Treat the platform as a product", goal: "Run a platform for its users, with research, a roadmap and voluntary adoption.", seconds: 117, file: "2-1-treat-the-platform-as-a-product" },
          { id: "2.2", title: "Choose what to build first", goal: "Select the smallest useful platform, and decide whether to buy, adopt or build each part.", seconds: 116, file: "2-2-choose-what-to-build-first" },
          { id: "2.3", title: "Measure developer experience", goal: "Choose a small set of measures for a platform, and avoid measuring individuals.", seconds: 115, file: "2-3-measure-developer-experience" },
          { id: "2.4", title: "Start a platform in ninety days", goal: "Plan the first ninety days of a platform in four stages, and avoid the common mistakes.", seconds: 110, file: "2-4-start-a-platform-in-ninety-days" },
        ],
      },
    ],
  },
  {
    slug: "aws-basics",
    title: "AWS Basics",
    area: "Cloud and DevOps",
    summary: "Run a small application on Amazon Web Services: access, servers, files, networks, databases, functions and cost.",
    level: "beginner",
    interests: ["cloud"],
    skills: ["AWS", "Amazon Web Services", "Amazon Web Services (AWS)", "Amazon EC2", "Amazon S3", "AWS Lambda", "AWS IAM", "Cloud Computing", "Cloud Infrastructure"],
    status: "live",
    modules: [
      {
        title: "Find your way around",
        lessons: [
          { id: "1.1", title: "Accounts, Regions and the console", goal: "Explain what AWS is, how accounts, Regions and Availability Zones fit together, and the three ways to work with it.", seconds: 117, file: "1-1-accounts-regions-and-the-console" },
          { id: "1.2", title: "Safe access with IAM", goal: "Protect the root user, choose the right identity for people and programs, and read a policy line by line.", seconds: 120, file: "1-2-safe-access-with-iam" },
          { id: "1.3", title: "Servers with EC2", goal: "Describe the parts of an EC2 instance, start one safely, connect without open SSH, and choose between stop and terminate.", seconds: 113, file: "1-3-servers-with-ec2" },
          { id: "1.4", title: "Files with S3", goal: "Store files in S3, keep them private, protect them with versions, and move old ones to a cheaper storage class.", seconds: 114, file: "1-4-files-with-s3" },
        ],
      },
      {
        title: "Run an application",
        lessons: [
          { id: "2.1", title: "A network with VPC", goal: "Design a small VPC with public and private subnets, and control its traffic with route tables and security groups.", seconds: 115, file: "2-1-a-network-with-vpc" },
          { id: "2.2", title: "Databases: RDS and DynamoDB", goal: "Choose between RDS and DynamoDB, plan for failure and mistakes, and design a simple key.", seconds: 121, file: "2-2-databases-rds-and-dynamodb" },
          { id: "2.3", title: "Lambda, API Gateway and events", goal: "Explain how a Lambda function starts, what it may do, and when to use something else.", seconds: 115, file: "2-3-lambda-api-gateway-and-events" },
          { id: "2.4", title: "Watch, control cost and put it together", goal: "Monitor an application, control its cost, and explain a complete AWS design.", seconds: 118, file: "2-4-watch-control-cost-and-put-it-together" },
        ],
      },
    ],
  },
  {
    slug: "microsoft-azure-basics",
    title: "Microsoft Azure Basics",
    area: "Cloud and DevOps",
    summary: "Run a small application on Microsoft Azure: subscriptions, access, web apps, storage, networks, databases and cost.",
    level: "beginner",
    interests: ["cloud"],
    skills: ["Microsoft Azure", "Azure", "Microsoft Entra ID", "Azure App Service", "Azure Functions", "Azure SQL", "Cloud Computing", "Cloud Infrastructure"],
    status: "live",
    modules: [
      {
        title: "Find your way around",
        lessons: [
          { id: "1.1", title: "Tenants, subscriptions and resource groups", goal: "Describe how Azure is organised, and create a resource group in a suitable region.", seconds: 115, file: "1-1-tenants-subscriptions-and-resource-groups" },
          { id: "1.2", title: "Safe access with Entra ID and roles", goal: "Give a person, a group or a program only the access that it needs.", seconds: 118, file: "1-2-safe-access-with-entra-id-and-roles" },
          { id: "1.3", title: "Virtual machines and App Service", goal: "Choose between a virtual machine and App Service, and release a new version through a slot.", seconds: 109, file: "1-3-virtual-machines-and-app-service" },
          { id: "1.4", title: "Storage accounts", goal: "Choose a storage service, an access tier and a redundancy option, and keep the files private.", seconds: 128, file: "1-4-storage-accounts" },
        ],
      },
      {
        title: "Run an application",
        lessons: [
          { id: "2.1", title: "Virtual networks", goal: "Plan a network with subnets and rules, and choose a load balancing service.", seconds: 124, file: "2-1-virtual-networks" },
          { id: "2.2", title: "Azure SQL and Cosmos DB", goal: "Choose a database for each kind of data, restore one, and pick a good partition key.", seconds: 128, file: "2-2-azure-sql-and-cosmos-db" },
          { id: "2.3", title: "Functions and containers", goal: "Choose between Azure Functions, Container Apps and Kubernetes, and set sensible scaling limits.", seconds: 115, file: "2-3-functions-and-containers" },
          { id: "2.4", title: "Monitor, govern and put it together", goal: "Watch an application, control its cost and rules, and describe it in code.", seconds: 131, file: "2-4-monitor-govern-and-put-it-together" },
        ],
      },
    ],
  },
  {
    slug: "google-cloud-basics",
    title: "Google Cloud Basics",
    area: "Cloud and DevOps",
    summary: "Run a small application on Google Cloud: projects, access, servers, storage, networks, BigQuery, Cloud Run and cost.",
    level: "beginner",
    interests: ["cloud"],
    skills: ["Google Cloud Platform", "Google Cloud", "GCP", "BigQuery", "Cloud Run", "Compute Engine", "Cloud Computing", "Cloud Infrastructure"],
    status: "live",
    modules: [
      {
        title: "Find your way around",
        lessons: [
          { id: "1.1", title: "Projects, folders and regions", goal: "Explain how Google Cloud is organised, choose a region, and set up the command line.", seconds: 114, file: "1-1-projects-folders-and-regions" },
          { id: "1.2", title: "Safe access with IAM", goal: "Give people and programs only the access they need, without using keys.", seconds: 115, file: "1-2-safe-access-with-iam" },
          { id: "1.3", title: "Virtual machines with Compute Engine", goal: "Choose and create a virtual machine, connect to it safely, and run several as a group.", seconds: 115, file: "1-3-virtual-machines-with-compute-engine" },
          { id: "1.4", title: "Files with Cloud Storage", goal: "Create a private bucket, choose its location and storage class, and move old files automatically.", seconds: 114, file: "1-4-files-with-cloud-storage" },
        ],
      },
      {
        title: "Run an application",
        lessons: [
          { id: "2.1", title: "A network with VPC", goal: "Plan a network with subnets and firewall rules, and control traffic in and out.", seconds: 114, file: "2-1-a-network-with-vpc" },
          { id: "2.2", title: "Databases and BigQuery", goal: "Choose between Cloud SQL, Firestore and BigQuery, and keep the data that a query scans small.", seconds: 113, file: "2-2-databases-and-bigquery" },
          { id: "2.3", title: "Cloud Run and events", goal: "Deploy a container to a web address, control how it scales, and connect services with events.", seconds: 116, file: "2-3-cloud-run-and-events" },
          { id: "2.4", title: "Monitor, control cost and put it together", goal: "Watch the shop, get an early warning about cost, and explain the whole design.", seconds: 110, file: "2-4-monitor-control-cost-and-put-it-together" },
        ],
      },
    ],
  },
  {
    slug: "kubernetes-in-practice",
    title: "Kubernetes in Practice",
    area: "Cloud and DevOps",
    summary: "Go beyond the basics: configuration, traffic, storage, scaling, access, Helm, GitOps and step-by-step troubleshooting.",
    level: "advanced",
    interests: ["cloud", "development"],
    skills: ["Kubernetes", "Helm", "GitOps", "Kubernetes Administration", "Container Orchestration", "Gateway API", "DevOps", "Microservices"],
    status: "live",
    modules: [
      {
        title: "Run real workloads",
        lessons: [
          { id: "1.1", title: "Configuration and secrets", goal: "Pass settings and secrets to a workload in the right way, and make a change take effect.", seconds: 104, file: "1-1-configuration-and-secrets" },
          { id: "1.2", title: "Bring traffic in", goal: "Route web traffic from outside the cluster to the right service, with TLS.", seconds: 109, file: "1-2-bring-traffic-in" },
          { id: "1.3", title: "Storage and stateful workloads", goal: "Request storage that outlives a pod, and decide when a workload needs a StatefulSet.", seconds: 105, file: "1-3-storage-and-stateful-workloads" },
          { id: "1.4", title: "Jobs, CronJobs and DaemonSets", goal: "Run a task once, on a schedule, or on every node.", seconds: 110, file: "1-4-jobs-cronjobs-and-daemonsets" },
        ],
      },
      {
        title: "Operate the cluster",
        lessons: [
          { id: "2.1", title: "Scale and schedule", goal: "Scale a deployment automatically, and keep it available when nodes go away.", seconds: 109, file: "2-1-scale-and-schedule" },
          { id: "2.2", title: "Access and safe pods", goal: "Give each workload the least access it needs, and restrict what its pods can do.", seconds: 111, file: "2-2-access-and-safe-pods" },
          { id: "2.3", title: "Package and release with Helm and GitOps", goal: "Release one package to several environments, return to an earlier version, and let Git control the cluster.", seconds: 109, file: "2-3-package-and-release-with-helm-and-gitops" },
          { id: "2.4", title: "Troubleshoot step by step", goal: "Find the cause of a failing workload in a fixed order, and upgrade a cluster safely.", seconds: 110, file: "2-4-troubleshoot-step-by-step" },
        ],
      },
    ],
  },
  {
    slug: "server-automation-with-ansible",
    title: "Server Automation with Ansible",
    area: "Cloud and DevOps",
    summary: "Set up and update many servers the same way: inventory, playbooks, templates, roles, secrets, tests and rolling updates.",
    level: "intermediate",
    interests: ["cloud", "development"],
    skills: ["Ansible", "Configuration Management", "IT Automation", "Automation", "YAML", "Linux Administration", "DevOps"],
    status: "live",
    modules: [
      {
        title: "First playbooks",
        lessons: [
          { id: "1.1", title: "What configuration management does", goal: "Explain drift, desired state and idempotence, and describe how Ansible reaches a server.", seconds: 115, file: "1-1-what-configuration-management-does" },
          { id: "1.2", title: "Inventory and first commands", goal: "Write an inventory with groups, test the connection, and run a command on several servers.", seconds: 108, file: "1-2-inventory-and-first-commands" },
          { id: "1.3", title: "Write a playbook", goal: "Write a playbook that installs and configures a web server, and read the result of two runs.", seconds: 105, file: "1-3-write-a-playbook" },
          { id: "1.4", title: "Variables, facts and templates", goal: "Keep values in group variables, use facts about each server, and generate a settings file from a template.", seconds: 106, file: "1-4-variables-facts-and-templates" },
        ],
      },
      {
        title: "Automation a team can trust",
        lessons: [
          { id: "2.1", title: "Handlers, conditions and loops", goal: "Restart a service only when needed, repeat or skip tasks, and decide what counts as a change or a failure.", seconds: 110, file: "2-1-handlers-conditions-and-loops" },
          { id: "2.2", title: "Roles and collections", goal: "Organise tasks into a reusable role, set safe defaults, and install collections at pinned versions.", seconds: 107, file: "2-2-roles-and-collections" },
          { id: "2.3", title: "Secrets and safe runs", goal: "Encrypt secrets with Ansible Vault, keep them out of the output, and preview and limit a change.", seconds: 108, file: "2-3-secrets-and-safe-runs" },
          { id: "2.4", title: "Test, review and schedule", goal: "Check playbooks automatically, release one server at a time, and run a regular check for drift.", seconds: 112, file: "2-4-test-review-and-schedule" },
        ],
      },
    ],
  },
  {
    slug: "observability-in-practice",
    title: "Observability in Practice",
    area: "Cloud and DevOps",
    summary: "Collect metrics, logs and traces with open-source tools, query them, build useful dashboards and send alerts that matter.",
    level: "intermediate",
    interests: ["cloud", "development"],
    skills: ["Observability", "Prometheus", "PromQL", "Grafana", "OpenTelemetry", "Monitoring", "Distributed Tracing", "Site Reliability Engineering"],
    status: "live",
    modules: [
      {
        title: "Collect and query",
        lessons: [
          { id: "1.1", title: "How a metrics system works", goal: "Explain how an application's numbers reach a metrics system, and check that every target is being read.", seconds: 109, file: "1-1-how-a-metrics-system-works" },
          { id: "1.2", title: "Metric types and good names", goal: "Choose a counter, gauge or histogram, name it well, and keep the number of time series under control.", seconds: 104, file: "1-2-metric-types-and-good-names" },
          { id: "1.3", title: "Query with PromQL", goal: "Select time series, turn a counter into a rate, and calculate an error ratio for each route.", seconds: 104, file: "1-3-query-with-promql" },
          { id: "1.4", title: "Latency and percentiles", goal: "Calculate a percentile from a histogram, know its limits, and store a slow query as a recording rule.", seconds: 109, file: "1-4-latency-and-percentiles" },
        ],
      },
      {
        title: "See, alert and trace",
        lessons: [
          { id: "2.1", title: "Dashboards people use", goal: "Design a dashboard that answers one question, reuse it with variables, and keep it in version control.", seconds: 103, file: "2-1-dashboards-people-use" },
          { id: "2.2", title: "Alert rules and routing", goal: "Write an alert rule, send each alert to the right people, and prevent repeated or unnecessary messages.", seconds: 111, file: "2-2-alert-rules-and-routing" },
          { id: "2.3", title: "Structured logs", goal: "Write logs that a machine can search, follow one request through them, and control what they contain and cost.", seconds: 114, file: "2-3-structured-logs" },
          { id: "2.4", title: "Trace a request with OpenTelemetry", goal: "Create spans, pass the context between services, choose a sampling policy, and join traces with metrics and logs.", seconds: 116, file: "2-4-trace-a-request-with-opentelemetry" },
        ],
      },
    ],
  },
  {
    slug: "project-management-basics",
    title: "Project Management Basics",
    area: "Management",
    summary: "Plan, schedule, track and close a project: scope, estimates, risks, status reports and change.",
    level: "beginner",
    interests: ["management", "operations"],
    skills: ["Project Management", "Project Planning", "Project Coordination", "Scheduling", "PMP"],
    status: "live",
    modules: [
      {
        title: "Plan the work",
        lessons: [
          { id: "1.1", title: "What a project is", goal: "Tell a project from routine work, and explain the life cycle, the project manager's job and the three limits.", seconds: 108, file: "1-1-what-a-project-is" },
          { id: "1.2", title: "Goals and scope", goal: "Write a one-page project brief with measurable goals, a clear scope and a named approver.", seconds: 108, file: "1-2-goals-and-scope" },
          { id: "1.3", title: "Break the work down and estimate", goal: "Break a project into tasks, estimate them with ranges, and give every task one owner.", seconds: 105, file: "1-3-break-the-work-down-and-estimate" },
          { id: "1.4", title: "Schedule and dependencies", goal: "Put tasks in order, find the critical path of a small project, and set milestones.", seconds: 104, file: "1-4-schedule-and-dependencies" },
        ],
      },
      {
        title: "Deliver the work",
        lessons: [
          { id: "2.1", title: "Risks and issues", goal: "Tell a risk from an issue, keep a simple risk list with owners, and run an issue log.", seconds: 102, file: "2-1-risks-and-issues" },
          { id: "2.2", title: "Track and report progress", goal: "Compare planned and actual progress, and write an honest one-page status report.", seconds: 103, file: "2-2-track-and-report-progress" },
          { id: "2.3", title: "Manage change", goal: "Handle a change request, show its effect on time and cost, and get a decision from the right person.", seconds: 112, file: "2-3-manage-change" },
          { id: "2.4", title: "Close and learn", goal: "Hand over the result, get formal acceptance, run a lessons-learned review, and release the team.", seconds: 102, file: "2-4-close-and-learn" },
        ],
      },
    ],
  },
  {
    slug: "agile-and-scrum-basics",
    title: "Agile and Scrum Basics",
    area: "Management",
    summary: "How agile teams work: Scrum events, user stories, sprint planning, boards, reviews and Kanban.",
    level: "beginner",
    interests: ["management", "development"],
    skills: ["Agile", "Scrum", "Kanban", "Agile Methodologies", "Sprint Planning", "User Stories"],
    status: "live",
    modules: [
      {
        title: "The basics",
        lessons: [
          { id: "1.1", title: "Why agile", goal: "Explain how iterative work differs from plan-driven work, and judge whether agile fits a piece of work.", seconds: 102, file: "1-1-why-agile" },
          { id: "1.2", title: "Scrum roles and events", goal: "Name the three Scrum accountabilities and the events of a sprint, and say what each one is for.", seconds: 115, file: "1-2-scrum-roles-and-events" },
          { id: "1.3", title: "User stories and the backlog", goal: "Write a user story with acceptance criteria, split a large story, and order a backlog.", seconds: 112, file: "1-3-user-stories-and-the-backlog" },
          { id: "1.4", title: "Estimate and plan a sprint", goal: "Estimate stories by comparison, adjust for capacity, and build a small sprint plan with a goal.", seconds: 117, file: "1-4-estimate-and-plan-a-sprint" },
        ],
      },
      {
        title: "Work in sprints",
        lessons: [
          { id: "2.1", title: "Daily work and the board", goal: "Run a short daily meeting, read a task board, limit work in progress, and deal with blockers.", seconds: 107, file: "2-1-daily-work-and-the-board" },
          { id: "2.2", title: "Review and retrospective", goal: "Show working results, gather feedback, and agree one improvement at the end of each sprint.", seconds: 104, file: "2-2-review-and-retrospective" },
          { id: "2.3", title: "Kanban and flow", goal: "Decide when Kanban suits a team, set up columns with limits, and calculate cycle time.", seconds: 108, file: "2-3-kanban-and-flow" },
          { id: "2.4", title: "Common mistakes and a good start", goal: "Recognise three common agile mistakes, and plan a team's first month.", seconds: 102, file: "2-4-common-mistakes-and-a-good-start" },
        ],
      },
    ],
  },
  {
    slug: "first-time-manager",
    title: "First-Time Manager",
    area: "Management",
    summary: "Lead a team for the first time: goals, delegation, one-to-ones, feedback and performance.",
    level: "beginner",
    interests: ["management", "hr"],
    skills: ["People Management", "Team Leadership", "Leadership", "Coaching", "Performance Management", "Delegation"],
    status: "live",
    modules: [
      {
        title: "Lead the work",
        lessons: [
          { id: "1.1", title: "From doing to leading", goal: "Explain how your job changes when you become a manager, and plan your first thirty days.", seconds: 102, file: "1-1-from-doing-to-leading" },
          { id: "1.2", title: "Set clear goals", goal: "Write a goal as an outcome with a measure and a date, and agree priorities with your team.", seconds: 93, file: "1-2-set-clear-goals" },
          { id: "1.3", title: "Delegate well", goal: "Choose what to delegate, give a clear brief, and support the person without taking the work back.", seconds: 102, file: "1-3-delegate-well" },
          { id: "1.4", title: "One-to-one meetings", goal: "Run a regular one-to-one meeting with a simple agenda, good questions and reliable follow-up.", seconds: 98, file: "1-4-one-to-one-meetings" },
        ],
      },
      {
        title: "Grow the people",
        lessons: [
          { id: "2.1", title: "Give feedback", goal: "Give specific, timely feedback about behaviour and its effect, for both praise and correction.", seconds: 102, file: "2-1-give-feedback" },
          { id: "2.2", title: "Handle poor performance", goal: "Find the cause of poor performance, set a clear expectation, and follow a fair plan with records.", seconds: 102, file: "2-2-handle-poor-performance" },
          { id: "2.3", title: "Motivate and develop people", goal: "Find out what each person wants from work, offer stretch tasks, and hold a career conversation.", seconds: 98, file: "2-3-motivate-and-develop-people" },
          { id: "2.4", title: "Manage your time and your manager", goal: "Protect time for your team, refuse requests politely, and keep your own manager informed.", seconds: 98, file: "2-4-manage-your-time-and-your-manager" },
        ],
      },
    ],
  },
  {
    slug: "stakeholder-management",
    title: "Stakeholder Management",
    area: "Management",
    summary: "Map stakeholders, plan communication, negotiate scope, handle conflict and deliver bad news.",
    level: "intermediate",
    interests: ["management", "operations"],
    skills: ["Stakeholder Management", "Stakeholder Engagement", "Change Management", "Project Management", "Communication"],
    status: "live",
    modules: [
      {
        title: "Know your stakeholders",
        lessons: [
          { id: "1.1", title: "Map your stakeholders", goal: "List the people who are affected by your project or can affect it, and place each one on a power-interest grid.", seconds: 108, file: "1-1-map-your-stakeholders" },
          { id: "1.2", title: "Understand their interests", goal: "Find out what each stakeholder gains and loses, and tell a stated concern from the real one.", seconds: 102, file: "1-2-understand-their-interests" },
          { id: "1.3", title: "Plan your communication", goal: "Write a one-page communication plan that states who needs what, how often and in which form.", seconds: 99, file: "1-3-plan-your-communication" },
          { id: "1.4", title: "Run a steering meeting", goal: "Prepare a pre-read, get the decisions you need within the time, and record them.", seconds: 110, file: "1-4-run-a-steering-meeting" },
        ],
      },
      {
        title: "Keep their support",
        lessons: [
          { id: "2.1", title: "Say no and negotiate scope", goal: "Answer a request for extra work with options and their trade-offs, and let the right person decide.", seconds: 105, file: "2-1-say-no-and-negotiate-scope" },
          { id: "2.2", title: "Handle conflict between stakeholders", goal: "Find the goal that two stakeholders share, bring them together, and escalate fairly if they can't agree.", seconds: 108, file: "2-2-handle-conflict-between-stakeholders" },
          { id: "2.3", title: "Deliver bad news", goal: "Tell a sponsor about a problem early, with facts, options and a recommendation.", seconds: 99, file: "2-3-deliver-bad-news" },
          { id: "2.4", title: "Keep support through change", goal: "Explain why people resist a change, involve them early, show quick wins, and stay present after go-live.", seconds: 103, file: "2-4-keep-support-through-change" },
        ],
      },
    ],
  },
  {
    slug: "product-management-basics",
    title: "Product Management Basics",
    area: "Management",
    summary: "Understand users, define the problem, prioritise, write requirements, launch and measure.",
    level: "intermediate",
    interests: ["management", "development"],
    skills: ["Product Management", "Product Strategy", "Product Roadmap", "User Research", "Requirements Gathering"],
    status: "live",
    modules: [
      {
        title: "Find the right problem",
        lessons: [
          { id: "1.1", title: "What a product manager does", goal: "Explain the product manager's role, and describe your own work as an outcome.", seconds: 105, file: "1-1-what-a-product-manager-does" },
          { id: "1.2", title: "Understand your users", goal: "Plan user interviews, ask questions that don't lead, and turn your notes into findings.", seconds: 104, file: "1-2-understand-your-users" },
          { id: "1.3", title: "Define the problem", goal: "Write a problem statement with evidence and a success measure.", seconds: 100, file: "1-3-define-the-problem" },
          { id: "1.4", title: "Prioritise", goal: "Score ideas by value and effort, choose an order, and say no with reasons.", seconds: 101, file: "1-4-prioritise" },
        ],
      },
      {
        title: "Deliver and learn",
        lessons: [
          { id: "2.1", title: "Write clear requirements", goal: "Write a short product brief and a user story with acceptance criteria.", seconds: 99, file: "2-1-write-clear-requirements" },
          { id: "2.2", title: "Build a roadmap", goal: "Build a roadmap of outcomes by time horizon, and answer questions about dates honestly.", seconds: 104, file: "2-2-build-a-roadmap" },
          { id: "2.3", title: "Launch", goal: "Plan a launch with a checklist, a staged release and agreed stop rules.", seconds: 100, file: "2-3-launch" },
          { id: "2.4", title: "Measure and improve", goal: "Choose a small set of measures, read a simple experiment, and decide to keep, change or stop.", seconds: 116, file: "2-4-measure-and-improve" },
        ],
      },
    ],
  },
  {
    slug: "project-risk-and-budget",
    title: "Project Risk and Budget",
    area: "Management",
    summary: "Identify and score project risks, plan responses, estimate cost, track spend and recover a slipping project.",
    level: "intermediate",
    interests: ["management", "finance"],
    skills: ["Risk Management", "Project Budgeting", "Cost Control", "Earned Value Management", "Project Management"],
    status: "live",
    modules: [
      {
        title: "Risk",
        lessons: [
          { id: "1.1", title: "Identify risks", goal: "Find project risks from several sources, and write each one as a cause, an event and an effect.", seconds: 102, file: "1-1-identify-risks" },
          { id: "1.2", title: "Assess risks", goal: "Score each risk for probability and impact on an agreed scale, and decide which risks need action.", seconds: 98, file: "1-2-assess-risks" },
          { id: "1.3", title: "Plan responses", goal: "Choose to avoid, reduce, transfer or accept each risk, and give every response an owner and a trigger.", seconds: 100, file: "1-3-plan-responses" },
          { id: "1.4", title: "Keep a risk register", goal: "Keep a register with the right columns, review it on a rhythm, close risks, and turn a risk into an issue.", seconds: 91, file: "1-4-keep-a-risk-register" },
        ],
      },
      {
        title: "Budget",
        lessons: [
          { id: "2.1", title: "Estimate cost", goal: "Build a bottom-up cost estimate from labour, materials and services, and state it as a range.", seconds: 106, file: "2-1-estimate-cost" },
          { id: "2.2", title: "Baseline and contingency", goal: "Set a cost baseline, size the contingency from your risks, and agree who may spend it.", seconds: 110, file: "2-2-baseline-and-contingency" },
          { id: "2.3", title: "Track spend", goal: "Compare planned value, earned value and actual cost, and explain the cost variance and the schedule variance.", seconds: 108, file: "2-3-track-spend" },
          { id: "2.4", title: "Recover a slipping project", goal: "Find the cause of a slip, compare options on scope, time and cost, and report the recovery plan honestly.", seconds: 106, file: "2-4-recover-a-slipping-project" },
        ],
      },
    ],
  },
  {
    slug: "business-analysis-basics",
    title: "Business Analysis Basics",
    area: "Management",
    summary: "Map how work is done, find the real cause, write requirements that can be tested and make the business case.",
    level: "beginner",
    interests: ["management", "operations"],
    skills: ["Business Analysis", "Business Analyst", "Requirements Gathering", "Requirements Analysis", "Requirements Elicitation", "Process Mapping", "Business Process Mapping", "Business Case", "User Acceptance Testing", "UAT", "Gap Analysis"],
    status: "live",
    modules: [
      {
        title: "Understand the need",
        lessons: [
          { id: "1.1", title: "What a business analyst does", goal: "Explain need, solution and value, and tell the business analyst's role from the project and product manager's.", seconds: 108, file: "1-1-what-a-business-analyst-does" },
          { id: "1.2", title: "Map how the work is done today", goal: "Draw a simple process map with roles, steps and decisions, and find where time is lost.", seconds: 102, file: "1-2-map-how-the-work-is-done-today" },
          { id: "1.3", title: "Find the real cause", goal: "Measure the gap between today and the target, and use five whys and cause groups to find causes you can test.", seconds: 116, file: "1-3-find-the-real-cause" },
          { id: "1.4", title: "Elicit requirements", goal: "Choose between interviews, workshops, observation and documents, and turn notes into confirmed statements.", seconds: 117, file: "1-4-elicit-requirements" },
        ],
      },
      {
        title: "Define and deliver the change",
        lessons: [
          { id: "2.1", title: "Write requirements that can be tested", goal: "Write business, user, functional and quality requirements that a tester can pass or fail.", seconds: 119, file: "2-1-write-requirements-that-can-be-tested" },
          { id: "2.2", title: "Rules, data and use cases", goal: "Write a decision table, a small data dictionary, and a use case with its main and exception flows.", seconds: 123, file: "2-2-rules-data-and-use-cases" },
          { id: "2.3", title: "Make the business case", goal: "Compare options, including doing nothing, by cost, benefit and payback, and recommend one honestly.", seconds: 113, file: "2-3-make-the-business-case" },
          { id: "2.4", title: "Trace, test and check the value", goal: "Link each requirement to a need and a test, assess a change, and check the benefit after go-live.", seconds: 124, file: "2-4-trace-test-and-check-the-value" },
        ],
      },
    ],
  },
  {
    slug: "project-scheduling-and-control",
    title: "Project Scheduling and Control",
    area: "Management",
    summary: "Build a schedule people trust: link the work, find the critical path, balance people, forecast and recover time.",
    level: "intermediate",
    interests: ["management", "operations"],
    skills: ["Project Scheduling", "Project Planning", "Critical Path Method", "Resource Planning", "Project Controls", "Schedule Management", "Project Management", "Gantt Charts"],
    status: "live",
    modules: [
      {
        title: "Build the schedule",
        lessons: [
          { id: "1.1", title: "From work packages to activities", goal: "Turn work packages into a list of activities, each with one output and one owner, and choose milestones.", seconds: 108, file: "1-1-from-work-packages-to-activities" },
          { id: "1.2", title: "Link the activities", goal: "Choose the right dependency type, use lead and lag openly, and separate hard logic from soft logic.", seconds: 108, file: "1-2-link-the-activities" },
          { id: "1.3", title: "Estimate durations", goal: "Turn effort into duration, and use a three-point estimate for uncertain work.", seconds: 111, file: "1-3-estimate-durations" },
          { id: "1.4", title: "Critical path and float", goal: "Calculate early and late dates for a network, and use total float to see which activities set the finish date.", seconds: 118, file: "1-4-critical-path-and-float" },
        ],
      },
      {
        title: "Keep it on track",
        lessons: [
          { id: "2.1", title: "Balance people and dates", goal: "Find an overload, and choose between smoothing within float and levelling that moves the date.", seconds: 106, file: "2-1-balance-people-and-dates" },
          { id: "2.2", title: "Baseline and buffers", goal: "Set an approved schedule baseline, add a visible buffer, and agree who may use it.", seconds: 111, file: "2-2-baseline-and-buffers" },
          { id: "2.3", title: "Update and forecast", goal: "Update a schedule at a status date, forecast the finish, and show the trend and the buffer used.", seconds: 108, file: "2-3-update-and-forecast" },
          { id: "2.4", title: "Shorten the schedule", goal: "Compare crashing, fast-tracking and a smaller scope with figures, and recommend one.", seconds: 119, file: "2-4-shorten-the-schedule" },
        ],
      },
    ],
  },
  {
    slug: "program-and-portfolio-management",
    title: "Program and Portfolio Management",
    area: "Management",
    summary: "Run related projects as one program, choose the right work for the budget and set up a project office that helps.",
    level: "advanced",
    interests: ["management"],
    skills: ["Program Management", "Project Portfolio Management", "Portfolio Management", "PMO", "Project Governance", "Benefits Realization", "Resource Planning", "Project Management"],
    status: "live",
    modules: [
      {
        title: "Run a program",
        lessons: [
          { id: "1.1", title: "Project, program or portfolio", goal: "Tell a project, a program and a portfolio apart by what each one decides, and judge when a program is worth its cost.", seconds: 114, file: "1-1-project-program-or-portfolio" },
          { id: "1.2", title: "Start with the benefits", goal: "Draw a benefit map from outputs to benefits, and give each benefit a baseline, a target and an owner.", seconds: 114, file: "1-2-start-with-the-benefits" },
          { id: "1.3", title: "Plan across projects", goal: "Build a program roadmap in tranches, and manage the dependencies between projects before they cause delay.", seconds: 113, file: "1-3-plan-across-projects" },
          { id: "1.4", title: "Govern the program", goal: "Set up a program board with clear decision rights, gates, an escalation route and a one-page report.", seconds: 122, file: "1-4-govern-the-program" },
        ],
      },
      {
        title: "Manage the portfolio",
        lessons: [
          { id: "2.1", title: "Choose the right projects", goal: "Separate must-do work, score the other proposals, and select a set that fits the budget.", seconds: 120, file: "2-1-choose-the-right-projects" },
          { id: "2.2", title: "Balance capacity and demand", goal: "Compare the demand for shared specialists with their real capacity, and start projects in an order that people can deliver.", seconds: 122, file: "2-2-balance-capacity-and-demand" },
          { id: "2.3", title: "Review, stop and restart", goal: "Run a portfolio review, apply stop rules to what is still to come, and pause or restart work in a controlled way.", seconds: 117, file: "2-3-review-stop-and-restart" },
          { id: "2.4", title: "Set up a project office that helps", goal: "Choose the right type of project office, keep its standards light, and measure whether it's useful.", seconds: 119, file: "2-4-set-up-a-project-office-that-helps" },
        ],
      },
    ],
  },
  {
    slug: "product-owner-skills",
    title: "Product Owner Skills",
    area: "Management",
    summary: "Turn a product goal into a small, ordered backlog, work with the team each sprint and forecast a release honestly.",
    level: "intermediate",
    interests: ["management", "development"],
    skills: ["Product Owner", "Product Ownership", "Product Backlog Management", "Backlog Management", "Backlog Grooming", "Backlog Refinement", "User Stories", "User Story Mapping", "Release Planning", "Scrum", "Agile"],
    status: "live",
    modules: [
      {
        title: "Shape the backlog",
        lessons: [
          { id: "1.1", title: "What a product owner is accountable for", goal: "Explain what a product owner decides, what others decide, and why one person holds the job.", seconds: 106, file: "1-1-what-a-product-owner-is-accountable-for" },
          { id: "1.2", title: "From product goal to backlog", goal: "Write a product goal, link it to outcomes, and draw a story map with a first release.", seconds: 105, file: "1-2-from-product-goal-to-backlog" },
          { id: "1.3", title: "Slice work small", goal: "Split a large item into thin slices that each give a user something usable.", seconds: 112, file: "1-3-slice-work-small" },
          { id: "1.4", title: "Order the backlog", goal: "Order items by cost of delay and size, then adjust for risk, learning and dependencies.", seconds: 114, file: "1-4-order-the-backlog" },
        ],
      },
      {
        title: "Deliver value each sprint",
        lessons: [
          { id: "2.1", title: "Refine with the team", goal: "Get items ready for a sprint with short sessions and clear examples, without preparing too much.", seconds: 111, file: "2-1-refine-with-the-team" },
          { id: "2.2", title: "Work with the team in a sprint", goal: "Protect the sprint goal, answer questions fast, change scope openly, and make room for technical debt.", seconds: 108, file: "2-2-work-with-the-team-in-a-sprint" },
          { id: "2.3", title: "Forecast a release", goal: "Work out a date range from past sprints, and explain it honestly to stakeholders.", seconds: 116, file: "2-3-forecast-a-release" },
          { id: "2.4", title: "Reviews and feedback into the backlog", goal: "Run a review as a working session, sort feedback, remove old items and measure value.", seconds: 112, file: "2-4-reviews-and-feedback-into-the-backlog" },
        ],
      },
    ],
  },
  {
    slug: "product-strategy-and-discovery",
    title: "Product Strategy and Discovery",
    area: "Management",
    summary: "Choose the market, position and price the product, then test the riskiest idea before you build it.",
    level: "advanced",
    interests: ["management", "development"],
    skills: ["Product Strategy", "Product Discovery", "Product Positioning", "Market Sizing", "Pricing Strategy", "Unit Economics", "Product Management"],
    status: "live",
    modules: [
      {
        title: "Set the direction",
        lessons: [
          { id: "1.1", title: "Vision, strategy and roadmap", goal: "Explain how vision, strategy and roadmap connect, and tell a weak product strategy from a strong one.", seconds: 106, file: "1-1-vision-strategy-and-roadmap" },
          { id: "1.2", title: "Choose the market and customer", goal: "Compare customer segments, size a market from the bottom up, and say who you won't serve.", seconds: 107, file: "1-2-choose-the-market-and-customer" },
          { id: "1.3", title: "Position the product", goal: "Compare your product with the real alternatives, and write one positioning statement.", seconds: 103, file: "1-3-position-the-product" },
          { id: "1.4", title: "Pricing and unit economics", goal: "Compare three ways to set a price, and calculate contribution, cost to win a customer and payback.", seconds: 125, file: "1-4-pricing-and-unit-economics" },
        ],
      },
      {
        title: "Discover what to build",
        lessons: [
          { id: "2.1", title: "From outcome to opportunities", goal: "Build an opportunity tree from one outcome, and keep it current with weekly customer contact.", seconds: 108, file: "2-1-from-outcome-to-opportunities" },
          { id: "2.2", title: "Test the riskiest assumption", goal: "List the assumptions behind an idea, find the riskiest one, and choose the smallest test for it.", seconds: 111, file: "2-2-test-the-riskiest-assumption" },
          { id: "2.3", title: "Run small experiments", goal: "Run an interest page, a concierge test and a pilot, with a fair rule set in advance and honest limits.", seconds: 109, file: "2-3-run-small-experiments" },
          { id: "2.4", title: "Decide and tell the story", goal: "Decide to keep, change or stop, review the strategy, and present it to leaders on one page.", seconds: 114, file: "2-4-decide-and-tell-the-story" },
        ],
      },
    ],
  },
  {
    slug: "process-improvement-with-lean-six-sigma",
    title: "Process Improvement with Lean Six Sigma",
    area: "Management",
    summary: "Find waste and variation, prove the cause with data, fix the process and keep the gain.",
    level: "beginner",
    interests: ["operations", "management"],
    skills: ["Lean Six Sigma", "Six Sigma", "Lean", "Process Improvement", "Continuous Improvement", "DMAIC", "Root Cause Analysis", "Value Stream Mapping", "Statistical Process Control", "Kaizen"],
    status: "live",
    modules: [
      {
        title: "Define and measure",
        lessons: [
          { id: "1.1", title: "Lean, Six Sigma and DMAIC", goal: "Tell waste from variation, and decide when a problem needs the five DMAIC steps.", seconds: 107, file: "1-1-lean-six-sigma-and-dmaic" },
          { id: "1.2", title: "Define the problem", goal: "Write a one-page project charter, turn a customer need into a measurable requirement, and draw a SIPOC.", seconds: 113, file: "1-2-define-the-problem" },
          { id: "1.3", title: "See the waste", goal: "Name eight kinds of waste, and work out how much of a process's total time adds value.", seconds: 118, file: "1-3-see-the-waste" },
          { id: "1.4", title: "Measure the process", goal: "Define an error clearly, check that people count it the same way, and set a baseline.", seconds: 114, file: "1-4-measure-the-process" },
        ],
      },
      {
        title: "Improve and hold",
        lessons: [
          { id: "2.1", title: "Find the vital few causes", goal: "Use a Pareto chart to focus, list possible causes, and test them against data.", seconds: 117, file: "2-1-find-the-vital-few-causes" },
          { id: "2.2", title: "Read variation", goal: "Draw a run chart, work out p chart limits, and respond correctly to common and special causes.", seconds: 127, file: "2-2-read-variation" },
          { id: "2.3", title: "Improve and test", goal: "Choose a fix that prevents the error, and prove it with a small before-and-after pilot.", seconds: 120, file: "2-3-improve-and-test" },
          { id: "2.4", title: "Hold the gain", goal: "Write standard work and a control plan, hand over the process, and report the result in money.", seconds: 121, file: "2-4-hold-the-gain" },
        ],
      },
    ],
  },
  {
    slug: "business-writing",
    title: "Business Writing",
    area: "Communication",
    summary: "Clear emails, summaries and reports: plan, structure, persuade, edit and choose the right tone.",
    level: "beginner",
    interests: ["communication"],
    skills: ["Business Writing", "Written Communication", "Email Writing", "Report Writing", "Communication"],
    status: "live",
    modules: [
      {
        title: "Write clearly",
        lessons: [
          { id: "1.1", title: "Plan before you write", goal: "Answer four planning questions before you write any message at work.", seconds: 99, file: "1-1-plan-before-you-write" },
          { id: "1.2", title: "Clear sentences", goal: "Write short, active sentences in plain words, and remove words that add nothing.", seconds: 102, file: "1-2-clear-sentences" },
          { id: "1.3", title: "Emails that get answers", goal: "Write an email with a specific subject line, the request first, one topic and a clear deadline.", seconds: 98, file: "1-3-emails-that-get-answers" },
          { id: "1.4", title: "Structure a longer message", goal: "Organise a longer message with the main point first, clear headings, lists and short paragraphs.", seconds: 101, file: "1-4-structure-a-longer-message" },
        ],
      },
      {
        title: "Write for a result",
        lessons: [
          { id: "2.1", title: "Reports and summaries", goal: "Write a one-page summary with a situation, a finding and a recommendation, and give every number its context.", seconds: 107, file: "2-1-reports-and-summaries" },
          { id: "2.2", title: "Write to persuade", goal: "Write a request that starts from the reader's interest, gives evidence, answers the objection and ends with a clear ask.", seconds: 109, file: "2-2-write-to-persuade" },
          { id: "2.3", title: "Edit your own work", goal: "Check a message in three passes, for content, clarity and errors, before you send it.", seconds: 99, file: "2-3-edit-your-own-work" },
          { id: "2.4", title: "Tone and difficult messages", goal: "Write polite, direct messages when you refuse, apologise or reply to a message that annoyed you.", seconds: 108, file: "2-4-tone-and-difficult-messages" },
        ],
      },
    ],
  },
  {
    slug: "presentation-skills",
    title: "Presentation Skills",
    area: "Communication",
    summary: "Build a storyline, design helpful slides, deliver with confidence and handle questions.",
    level: "beginner",
    interests: ["communication"],
    skills: ["Presentation Skills", "Public Speaking", "Presentations", "Storytelling", "Communication"],
    status: "live",
    modules: [
      {
        title: "Prepare",
        lessons: [
          { id: "1.1", title: "Audience and purpose", goal: "Describe who will listen, and state the one thing they should do after your presentation.", seconds: 102, file: "1-1-audience-and-purpose" },
          { id: "1.2", title: "Build a storyline", goal: "Write a one-page outline with a situation, a problem, an answer and three main points.", seconds: 106, file: "1-2-build-a-storyline" },
          { id: "1.3", title: "Slides that help", goal: "Design slides with one idea, a headline that states the point, and few words.", seconds: 105, file: "1-3-slides-that-help" },
          { id: "1.4", title: "Open and close", goal: "Write a strong first minute and end with a clear request.", seconds: 105, file: "1-4-open-and-close" },
        ],
      },
      {
        title: "Deliver",
        lessons: [
          { id: "2.1", title: "Voice and body language", goal: "Use pace, pauses, volume, eye contact and position to support your message.", seconds: 106, file: "2-1-voice-and-body-language" },
          { id: "2.2", title: "Handle questions", goal: "Answer questions briefly and honestly, including questions you can't answer and hostile ones.", seconds: 109, file: "2-2-handle-questions" },
          { id: "2.3", title: "Present online", goal: "Set up your camera, sound and screen, keep attention, and prepare a backup plan.", seconds: 108, file: "2-3-present-online" },
          { id: "2.4", title: "Rehearse and manage nerves", goal: "Rehearse aloud with a timer, and use a simple routine to stay calm on the day.", seconds: 102, file: "2-4-rehearse-and-manage-nerves" },
        ],
      },
    ],
  },
  {
    slug: "interview-skills",
    title: "Interview Skills",
    area: "Communication",
    summary: "Prepare for interviews: your story, answers with examples, hard questions and the salary conversation.",
    level: "beginner",
    interests: ["communication"],
    skills: ["Interviewing", "Interview Preparation", "Job Search", "Career Development"],
    status: "live",
    modules: [
      {
        title: "Prepare",
        lessons: [
          { id: "1.1", title: "Research the role and the company", goal: "Read a job description closely, match your experience to it, and find out what you need to know about the employer.", seconds: 96, file: "1-1-research-the-role-and-the-company" },
          { id: "1.2", title: "Tell your story", goal: "Give a clear ninety-second answer to \"tell me about yourself\" that leads to the role.", seconds: 100, file: "1-2-tell-your-story" },
          { id: "1.3", title: "Answer with examples", goal: "Answer a \"tell me about a time\" question with the STAR method in two minutes.", seconds: 102, file: "1-3-answer-with-examples" },
          { id: "1.4", title: "Common questions, honest answers", goal: "Prepare honest answers about your strengths, a weakness, your reasons and a gap or change of field.", seconds: 96, file: "1-4-common-questions-honest-answers" },
        ],
      },
      {
        title: "In the room",
        lessons: [
          { id: "2.1", title: "Technical and case questions", goal: "Work through a technical or case question aloud, and respond well when you're stuck.", seconds: 99, file: "2-1-technical-and-case-questions" },
          { id: "2.2", title: "Your own questions", goal: "Ask questions that help you judge the job, and read the answers you receive.", seconds: 92, file: "2-2-your-own-questions" },
          { id: "2.3", title: "The salary conversation", goal: "Prepare a salary range, state it clearly at the right time, and compare the whole offer.", seconds: 100, file: "2-3-the-salary-conversation" },
          { id: "2.4", title: "After the interview", goal: "Send a thank-you note, follow up, respond to an offer or a rejection, and improve for next time.", seconds: 90, file: "2-4-after-the-interview" },
        ],
      },
    ],
  },
  {
    slug: "english-for-work",
    title: "English for Work",
    area: "Communication",
    summary: "Useful English for work: polite requests, calls, emails, numbers, grammar that matters and speaking up.",
    level: "beginner",
    interests: ["communication"],
    skills: ["Business English", "English", "Spoken English", "Communication"],
    status: "live",
    modules: [
      {
        title: "Everyday conversations",
        lessons: [
          { id: "1.1", title: "Introductions and small talk", goal: "Introduce yourself and your role, make small talk on safe topics, and end a conversation politely.", seconds: 97, file: "1-1-introductions-and-small-talk" },
          { id: "1.2", title: "Polite requests", goal: "Ask for what you need in a way that is polite, clear and complete.", seconds: 95, file: "1-2-polite-requests" },
          { id: "1.3", title: "Phone and video calls", goal: "Open a call, check understanding, ask someone to repeat, and close with next steps.", seconds: 84, file: "1-3-phone-and-video-calls" },
          { id: "1.4", title: "Explain a problem", goal: "Explain a problem in three parts: what happened, the effect, and what you need.", seconds: 95, file: "1-4-explain-a-problem" },
        ],
      },
      {
        title: "Accuracy and confidence",
        lessons: [
          { id: "2.1", title: "Common grammar mistakes", goal: "Avoid four grammar mistakes that can change your meaning at work.", seconds: 104, file: "2-1-common-grammar-mistakes" },
          { id: "2.2", title: "Words for emails", goal: "Open and close an email, and use plain phrases to attach, ask, remind and thank.", seconds: 92, file: "2-2-words-for-emails" },
          { id: "2.3", title: "Numbers, dates and data", goal: "Say large numbers, write amounts and dates that international readers cannot misread, and describe a rise or a fall.", seconds: 103, file: "2-3-numbers-dates-and-data" },
          { id: "2.4", title: "Speak up in meetings", goal: "Give an opinion, agree and disagree politely, interrupt, and ask for time to think.", seconds: 88, file: "2-4-speak-up-in-meetings" },
        ],
      },
    ],
  },
  {
    slug: "meetings-and-difficult-conversations",
    title: "Meetings and Difficult Conversations",
    area: "Communication",
    summary: "Run meetings that reach decisions, and prepare, hold and follow up difficult conversations.",
    level: "intermediate",
    interests: ["communication", "management"],
    skills: ["Meeting Facilitation", "Conflict Resolution", "Interpersonal Communication", "Active Listening", "Communication"],
    status: "live",
    modules: [
      {
        title: "Meetings that work",
        lessons: [
          { id: "1.1", title: "Decide whether to meet", goal: "Decide whether a meeting is needed, state its purpose, and invite only the people it needs.", seconds: 100, file: "1-1-decide-whether-to-meet" },
          { id: "1.2", title: "Write an agenda", goal: "Write an agenda that gives each item an outcome, an owner and a time, with a short pre-read.", seconds: 95, file: "1-2-write-an-agenda" },
          { id: "1.3", title: "Run the meeting", goal: "Open a meeting with its purpose, keep it to time, and balance who speaks.", seconds: 87, file: "1-3-run-the-meeting" },
          { id: "1.4", title: "Minutes and follow-up", goal: "Record decisions and actions, send them the same day, and follow up until the actions are done.", seconds: 99, file: "1-4-minutes-and-follow-up" },
        ],
      },
      {
        title: "Difficult conversations",
        lessons: [
          { id: "2.1", title: "Prepare a difficult conversation", goal: "Prepare the facts, your aim, the setting and your opening sentence before a hard conversation.", seconds: 99, file: "2-1-prepare-a-difficult-conversation" },
          { id: "2.2", title: "Listen well", goal: "Use open questions, pauses and reflection to understand the other person, and stay calm when emotions rise.", seconds: 96, file: "2-2-listen-well" },
          { id: "2.3", title: "Disagree with respect", goal: "State a disagreement about the problem, not the person, including to someone senior.", seconds: 99, file: "2-3-disagree-with-respect" },
          { id: "2.4", title: "Reach agreement and follow up", goal: "Agree options and a clear next step, confirm it in writing, and check in afterwards.", seconds: 94, file: "2-4-reach-agreement-and-follow-up" },
        ],
      },
    ],
  },
  {
    slug: "negotiation-basics",
    title: "Negotiation Basics",
    area: "Communication",
    summary: "Prepare, open, trade concessions, handle pressure and close a fair deal, in person or in writing.",
    level: "intermediate",
    interests: ["communication", "sales"],
    skills: ["Negotiation", "Contract Negotiation", "Vendor Management", "Persuasion", "Communication"],
    status: "live",
    modules: [
      {
        title: "Prepare and open",
        lessons: [
          { id: "1.1", title: "Interests and positions", goal: "Separate what each side says from what it needs, and find the interests you can trade.", seconds: 101, file: "1-1-interests-and-positions" },
          { id: "1.2", title: "Prepare", goal: "Set your goal and your walk-away point from your best alternative, and note what you know about the other side.", seconds: 103, file: "1-2-prepare" },
          { id: "1.3", title: "Open well", goal: "Decide who makes the first offer, anchor it with a reason, and word your opening clearly.", seconds: 94, file: "1-3-open-well" },
          { id: "1.4", title: "Trade concessions", goal: "Move in small steps, get something for everything you give, and trade what costs you little.", seconds: 98, file: "1-4-trade-concessions" },
        ],
      },
      {
        title: "Close well",
        lessons: [
          { id: "2.1", title: "Handle pressure", goal: "Respond calmly to deadlines, ultimatums and silence, and take a break when you need one.", seconds: 101, file: "2-1-handle-pressure" },
          { id: "2.2", title: "Negotiate in writing", goal: "Write exact terms, summarise every call, and keep a tone that helps the deal.", seconds: 100, file: "2-2-negotiate-in-writing" },
          { id: "2.3", title: "Salary and internal negotiations", goal: "Ask for a raise or for resources with evidence, and keep the working relationship strong.", seconds: 104, file: "2-3-salary-and-internal-negotiations" },
          { id: "2.4", title: "Close and record", goal: "Check that both sides understand the same deal, write it down, and keep it fair enough to last.", seconds: 102, file: "2-4-close-and-record" },
        ],
      },
    ],
  },
  {
    slug: "leadership-skills",
    title: "Leadership Skills",
    area: "Leadership",
    summary: "Lead yourself, then others: emotional intelligence, trust, influence, coaching and a team that speaks up.",
    level: "beginner",
    interests: ["management"],
    skills: ["Leadership", "Leadership Development", "Team Leadership", "Emotional Intelligence", "Coaching", "Influencing", "Interpersonal Skills"],
    status: "live",
    modules: [
      {
        title: "Lead yourself",
        lessons: [
          { id: "1.1", title: "What leaders do", goal: "Explain what leadership produces, tell it apart from management, and find which part is missing in a team.", seconds: 105, file: "1-1-what-leaders-do" },
          { id: "1.2", title: "Know yourself as a leader", goal: "Name your strengths and how they can be overused, ask for useful feedback on yourself, and act on it.", seconds: 95, file: "1-2-know-yourself-as-a-leader" },
          { id: "1.3", title: "Emotional intelligence at work", goal: "Notice and name an emotion under pressure, choose your response, and ask about other people's feelings with care.", seconds: 91, file: "1-3-emotional-intelligence-at-work" },
          { id: "1.4", title: "Adapt your style", goal: "Choose between directing, coaching, supporting and delegating by looking at the person's skill, their confidence and the risk.", seconds: 103, file: "1-4-adapt-your-style" },
        ],
      },
      {
        title: "Lead others",
        lessons: [
          { id: "2.1", title: "Build trust", goal: "Build trust through reliability, competence and openness, and repair it after a mistake.", seconds: 102, file: "2-1-build-trust" },
          { id: "2.2", title: "Influence without authority", goal: "Win support from people who don't report to you by using a shared goal, evidence and a small first step.", seconds: 99, file: "2-2-influence-without-authority" },
          { id: "2.3", title: "Coach with questions", goal: "Hold a short coaching conversation that moves from the goal to a next step the person chooses.", seconds: 96, file: "2-3-coach-with-questions" },
          { id: "2.4", title: "Make it safe to speak up", goal: "Invite bad news with specific questions, respond so that people speak up again, and treat mistakes fairly.", seconds: 98, file: "2-4-make-it-safe-to-speak-up" },
        ],
      },
    ],
  },
  {
    slug: "leading-managers",
    title: "Leading Managers",
    area: "Leadership",
    summary: "Lead through other managers: choose and develop them, design teams, hire at senior level, pay fairly and plan succession.",
    level: "advanced",
    interests: ["management", "hr"],
    skills: ["Senior Leadership", "People Management", "Leadership Development", "Organizational Design", "Talent Management", "Succession Planning", "Performance Management"],
    status: "live",
    modules: [
      {
        title: "Lead through others",
        lessons: [
          { id: "1.1", title: "From team lead to leader of managers", goal: "Explain what changes when you lead managers, and choose the work you will stop doing.", seconds: 105, file: "1-1-from-team-lead-to-leader-of-managers" },
          { id: "1.2", title: "Choose and prepare new managers", goal: "Choose new managers on evidence that they can lead, and prepare them for their first ninety days.", seconds: 97, file: "1-2-choose-and-prepare-new-managers" },
          { id: "1.3", title: "Hold managers to account", goal: "Review both the results and the way a manager leads, and hold useful skip-level conversations.", seconds: 102, file: "1-3-hold-managers-to-account" },
          { id: "1.4", title: "Design the team", goal: "Design roles, spans, layers and decision rights that fit the work.", seconds: 102, file: "1-4-design-the-team" },
        ],
      },
      {
        title: "Build the organisation",
        lessons: [
          { id: "2.1", title: "Hire well at senior level", goal: "Write a scorecard, run structured interviews, and use references to check your evidence.", seconds: 110, file: "2-1-hire-well-at-senior-level" },
          { id: "2.2", title: "Performance and pay decisions that are fair", goal: "Run a calibration meeting, and make pay decisions that you can explain.", seconds: 106, file: "2-2-performance-and-pay-decisions-that-are-fair" },
          { id: "2.3", title: "Succession and talent review", goal: "Identify critical roles, find and prepare successors, and speak honestly about their future.", seconds: 101, file: "2-3-succession-and-talent-review" },
          { id: "2.4", title: "Shape the culture", goal: "Shape a team's culture through what you reward, what you tolerate and what you repeat.", seconds: 107, file: "2-4-shape-the-culture" },
        ],
      },
    ],
  },
  {
    slug: "strategy-for-leaders",
    title: "Strategy for Leaders",
    area: "Leadership",
    summary: "Read your market, choose where to compete, and turn the strategy into goals, budgets and quarterly reviews.",
    level: "advanced",
    interests: ["management"],
    skills: ["Strategic Planning", "Business Strategy", "Strategic Thinking", "Strategy Execution", "OKRs", "Competitive Analysis", "Leadership"],
    status: "live",
    modules: [
      {
        title: "Choose",
        lessons: [
          { id: "1.1", title: "What a strategy is, and is not", goal: "Tell a strategy from a vision, a target or a plan, and name the challenge that yours must answer.", seconds: 99, file: "1-1-what-a-strategy-is-and-is-not" },
          { id: "1.2", title: "Read your market", goal: "Group customers by need, compare rivals and substitutes, and estimate the size of a market.", seconds: 101, file: "1-2-read-your-market" },
          { id: "1.3", title: "Find your advantage", goal: "Test what you do better than rivals, and check with unit numbers that it earns money.", seconds: 107, file: "1-3-find-your-advantage" },
          { id: "1.4", title: "Make the choice", goal: "Compare real options, test what must be true, and state what you will not do.", seconds: 106, file: "1-4-make-the-choice" },
        ],
      },
      {
        title: "Deliver",
        lessons: [
          { id: "2.1", title: "The one-page strategy", goal: "Write a strategy on one page that helps people to decide, and test whether they understand it.", seconds: 105, file: "2-1-the-one-page-strategy" },
          { id: "2.2", title: "From strategy to goals", goal: "Turn a strategy into objectives and key results, and check that the teams' goals add up.", seconds: 116, file: "2-2-from-strategy-to-goals" },
          { id: "2.3", title: "Move money and people to the priorities", goal: "Shift budget and key people to match the strategy, release money in stages, and explain a cut honestly.", seconds: 110, file: "2-3-move-money-and-people-to-the-priorities" },
          { id: "2.4", title: "Review and adjust", goal: "Run a quarterly strategy review, read leading and lagging measures, and decide when to continue, adjust or stop.", seconds: 105, file: "2-4-review-and-adjust" },
        ],
      },
    ],
  },
  {
    slug: "leading-change",
    title: "Leading Change",
    area: "Leadership",
    summary: "Make the case for a change, plan the first ninety days, work with resistance and make the new way last.",
    level: "intermediate",
    interests: ["management"],
    skills: ["Change Management", "Change Leadership", "Organizational Change", "Transformation", "Business Transformation", "Leadership"],
    status: "live",
    modules: [
      {
        title: "Prepare the change",
        lessons: [
          { id: "1.1", title: "Why change fails, and what you own", goal: "Name the common reasons why a change fails, and list the parts that a leader can't hand over.", seconds: 106, file: "1-1-why-change-fails-and-what-you-own" },
          { id: "1.2", title: "Make the case", goal: "Write a short case for change that says why, why now, and what happens if nothing changes.", seconds: 96, file: "1-2-make-the-case" },
          { id: "1.3", title: "Who is affected, and how", goal: "Build an impact map that shows what changes for each group, how much, and what support it needs.", seconds: 101, file: "1-3-who-is-affected-and-how" },
          { id: "1.4", title: "Build a coalition and plan ninety days", goal: "Choose a small group to lead the change with you, and write a ninety-day plan with clear decision points.", seconds: 101, file: "1-4-build-a-coalition-and-plan-ninety-days" },
        ],
      },
      {
        title: "Make it last",
        lessons: [
          { id: "2.1", title: "Tell people", goal: "Tell people what is known, what is not known, and when they will hear more.", seconds: 100, file: "2-1-tell-people" },
          { id: "2.2", title: "Work with resistance", goal: "Find the reason behind resistance, decide what to change in the plan, and hold the line fairly.", seconds: 100, file: "2-2-work-with-resistance" },
          { id: "2.3", title: "Lead through job losses with respect", goal: "Prepare a restructure properly, tell people directly and kindly, and support those who leave and those who stay.", seconds: 113, file: "2-3-lead-through-job-losses-with-respect" },
          { id: "2.4", title: "Make it stick", goal: "Turn a change into a habit with routines, a few measures, and a date when the old way ends.", seconds: 91, file: "2-4-make-it-stick" },
        ],
      },
    ],
  },
  {
    slug: "decision-making-for-leaders",
    title: "Decision Making for Leaders",
    area: "Leadership",
    summary: "Frame the problem, compare options with numbers, avoid thinking traps and decide well with a group.",
    level: "intermediate",
    interests: ["management"],
    skills: ["Decision Making", "Problem Solving", "Critical Thinking", "Risk Analysis", "Analytical Thinking", "Leadership"],
    status: "live",
    modules: [
      {
        title: "Frame and analyse",
        lessons: [
          { id: "1.1", title: "Which decisions deserve your time", goal: "Sort decisions by size and by how easily they can be reversed, and give each one the right amount of effort.", seconds: 100, file: "1-1-which-decisions-deserve-your-time" },
          { id: "1.2", title: "Frame the problem", goal: "Turn a request for a solution into a clear question, and check the cause with facts before you choose.", seconds: 98, file: "1-2-frame-the-problem" },
          { id: "1.3", title: "Compare options with a matrix", goal: "Screen options against your limits, score the rest with weighted criteria, and test how firm the result is.", seconds: 108, file: "1-3-compare-options-with-a-matrix" },
          { id: "1.4", title: "Decide under uncertainty", goal: "Use ranges, scenarios and expected value to choose, and check that you can afford the worst case.", seconds: 106, file: "1-4-decide-under-uncertainty" },
        ],
      },
      {
        title: "Decide with others",
        lessons: [
          { id: "2.1", title: "Common thinking traps", goal: "Recognise anchoring, confirmation bias and sunk cost, and use a practical counter for each one.", seconds: 101, file: "2-1-common-thinking-traps" },
          { id: "2.2", title: "Group decisions without groupthink", goal: "Collect independent views first, appoint a challenger, and run a pre-mortem before you commit.", seconds: 102, file: "2-2-group-decisions-without-groupthink" },
          { id: "2.3", title: "Who decides", goal: "Name the role of each person in a decision, and commit to the result after an honest disagreement.", seconds: 106, file: "2-3-who-decides" },
          { id: "2.4", title: "Record and learn from decisions", goal: "Keep a short decision log, review results against what you expected, and improve how you decide.", seconds: 102, file: "2-4-record-and-learn-from-decisions" },
        ],
      },
    ],
  },
  {
    slug: "executive-communication",
    title: "Executive Communication",
    area: "Leadership",
    summary: "Brief executives and boards, answer hard questions, lead town halls and communicate in a crisis.",
    level: "intermediate",
    interests: ["management", "communication"],
    skills: ["Executive Communication", "Board Presentations", "Executive Presence", "Crisis Communication", "Internal Communications", "Leadership", "Communication"],
    status: "live",
    modules: [
      {
        title: "Inform and persuade upwards",
        lessons: [
          { id: "1.1", title: "Think like an executive audience", goal: "Find the decision your senior audience must make, and open with your conclusion.", seconds: 104, file: "1-1-think-like-an-executive-audience" },
          { id: "1.2", title: "The one-page briefing paper", goal: "Write a one-page paper that lets senior people compare options and make a decision.", seconds: 107, file: "1-2-the-one-page-briefing-paper" },
          { id: "1.3", title: "Present to a board or leadership team", goal: "Use a short slot well, handle interruptions, and make each number mean something.", seconds: 100, file: "1-3-present-to-a-board-or-leadership-team" },
          { id: "1.4", title: "Answer hard questions", goal: "Respond honestly when you don't know, when the numbers are bad, and when a senior person disagrees.", seconds: 104, file: "1-4-answer-hard-questions" },
        ],
      },
      {
        title: "Speak for the organisation",
        lessons: [
          { id: "2.1", title: "Set a message people can repeat", goal: "Write one clear sentence for your organisation, support it, and check that people can repeat it.", seconds: 111, file: "2-1-set-a-message-people-can-repeat" },
          { id: "2.2", title: "Town halls and all-hands meetings", goal: "Plan a meeting for the whole organisation that gives meaning, takes real questions and leads to action.", seconds: 113, file: "2-2-town-halls-and-all-hands-meetings" },
          { id: "2.3", title: "Communicate in a crisis", goal: "Issue a first statement with facts, action, advice and the next update, through one spokesperson.", seconds: 112, file: "2-3-communicate-in-a-crisis" },
          { id: "2.4", title: "Presence in person and online", goal: "Use voice, pace, brevity and reliable facts so that people listen to you and trust what you say.", seconds: 106, file: "2-4-presence-in-person-and-online" },
        ],
      },
    ],
  },
  {
    slug: "sap-basics",
    title: "SAP Basics",
    area: "SAP",
    summary: "Understand what SAP S/4HANA does, how a company is set up in it, and how to find your way around as a new user.",
    level: "beginner",
    interests: ["sap", "operations"],
    skills: ["SAP", "SAP S/4HANA", "ERP", "SAP Fiori", "Master Data"],
    status: "live",
    modules: [
      {
        title: "How SAP works",
        lessons: [
          { id: "1.1", title: "What SAP is and why companies run on it", goal: "Explain what an ERP system is, name the main SAP products, and tell SAP S/4HANA from the older SAP ECC.", seconds: 131, file: "1-1-what-sap-is-and-why-companies-run-on-it" },
          { id: "1.2", title: "The main areas and how they connect", goal: "Name the main areas of SAP and follow one customer order through them to the accounts.", seconds: 122, file: "1-2-the-main-areas-and-how-they-connect" },
          { id: "1.3", title: "How a company is set up", goal: "Explain client, company code, plant, storage location, sales organisation and purchasing organisation, and find them on a document.", seconds: 119, file: "1-3-how-a-company-is-set-up" },
          { id: "1.4", title: "Master data and transaction data", goal: "Tell master data from transaction data, describe a material and a business partner, and read a document number.", seconds: 122, file: "1-4-master-data-and-transaction-data" },
        ],
      },
      {
        title: "Find your way around",
        lessons: [
          { id: "2.1", title: "Log on and move around", goal: "Log on, use the SAP Fiori launchpad, and start tasks in SAP GUI with transaction codes.", seconds: 115, file: "2-1-log-on-and-move-around" },
          { id: "2.2", title: "Find and display data", goal: "Use search help, selection screens and variants to find data, then sort, filter and export a list.", seconds: 103, file: "2-2-find-and-display-data" },
          { id: "2.3", title: "Create and trace a document", goal: "Create a document, act on messages and errors, and trace it with document flow and change history.", seconds: 111, file: "2-3-create-and-trace-a-document" },
          { id: "2.4", title: "Roles in an SAP team and how to keep learning", goal: "Describe the roles in an SAP team, choose a path, and practise safely with reliable sources.", seconds: 101, file: "2-4-roles-in-an-sap-team-and-how-to-keep-learning" },
        ],
      },
    ],
  },
  {
    slug: "sap-finance-basics",
    title: "SAP Finance Basics",
    area: "SAP",
    summary: "Follow money through SAP: the general ledger, vendor and customer accounts, assets, cost centres and the month-end close.",
    level: "beginner",
    interests: ["sap", "finance"],
    skills: ["SAP FI", "SAP CO", "General Ledger", "Accounts Payable", "Month-End Close"],
    status: "live",
    modules: [
      {
        title: "Financial accounting",
        lessons: [
          { id: "1.1", title: "Finance in SAP S/4HANA", goal: "Explain the company code, chart of accounts, fiscal year, posting periods and the Universal Journal.", seconds: 110, file: "1-1-finance-in-sap-s-4hana" },
          { id: "1.2", title: "The general ledger", goal: "Read and post a simple journal entry, and recognise common document types and posting keys.", seconds: 108, file: "1-2-the-general-ledger" },
          { id: "1.3", title: "Accounts payable", goal: "Record a vendor invoice, read its payment terms, and follow the payment run that clears it.", seconds: 117, file: "1-3-accounts-payable" },
          { id: "1.4", title: "Accounts receivable", goal: "Record a customer invoice and its payment, read open items, and explain dunning.", seconds: 114, file: "1-4-accounts-receivable" },
        ],
      },
      {
        title: "Controlling and close",
        lessons: [
          { id: "2.1", title: "Asset accounting", goal: "Follow one asset from purchase through depreciation to sale, and check each number.", seconds: 114, file: "2-1-asset-accounting" },
          { id: "2.2", title: "Controlling basics", goal: "Explain cost elements, cost centres, profit centres and internal orders, and read them on a posting.", seconds: 109, file: "2-2-controlling-basics" },
          { id: "2.3", title: "How purchasing and sales post to finance", goal: "Trace a purchase and a sale through the accounting documents that SAP creates automatically.", seconds: 115, file: "2-3-how-purchasing-and-sales-post-to-finance" },
          { id: "2.4", title: "Month-end close and reports", goal: "List the main closing steps, reconcile the ledgers, and read a trial balance and financial statements.", seconds: 110, file: "2-4-month-end-close-and-reports" },
        ],
      },
    ],
  },
  {
    slug: "sap-materials-management-basics",
    title: "SAP Materials Management Basics",
    area: "SAP",
    summary: "Run procure-to-pay in SAP: requisition, purchase order, goods receipt, invoice check and stock.",
    level: "beginner",
    interests: ["sap", "operations"],
    skills: ["SAP MM", "Procure to Pay", "Purchasing", "Inventory Management", "Invoice Verification"],
    status: "live",
    modules: [
      {
        title: "Buying",
        lessons: [
          { id: "1.1", title: "Procure-to-pay and the organisational units", goal: "Describe the five steps of procure-to-pay in SAP S/4HANA, and say what each organisational unit in purchasing is for.", seconds: 126, file: "1-1-procure-to-pay-and-the-organisational-units" },
          { id: "1.2", title: "Master data for buying", goal: "Name the master data a purchase needs: material master views, the supplier as a business partner, the purchasing info record and the source list.", seconds: 118, file: "1-2-master-data-for-buying" },
          { id: "1.3", title: "From purchase requisition to purchase order", goal: "Explain what a purchase requisition is, how it is released, and how it becomes a purchase order.", seconds: 122, file: "1-3-from-purchase-requisition-to-purchase-order" },
          { id: "1.4", title: "The purchase order in detail", goal: "Read a purchase order: header, items, account assignment, delivery date and the output that goes to the supplier.", seconds: 116, file: "1-4-the-purchase-order-in-detail" },
        ],
      },
      {
        title: "Stock and invoices",
        lessons: [
          { id: "2.1", title: "Goods receipt", goal: "Post a goods receipt for a purchase order, recognise the main movement types, and say what the material document posts.", seconds: 119, file: "2-1-goods-receipt" },
          { id: "2.2", title: "Inventory management", goal: "Read the stock overview, tell the three stock types apart, post a transfer, and follow a physical inventory count.", seconds: 123, file: "2-2-inventory-management" },
          { id: "2.3", title: "Invoice verification", goal: "Explain the three-way match, apply a tolerance, and say why an invoice is blocked and how it is released.", seconds: 120, file: "2-3-invoice-verification" },
          { id: "2.4", title: "Reports and common problems", goal: "List open purchase orders, read a purchase order history, and name the usual cause of four typical errors.", seconds: 119, file: "2-4-reports-and-common-problems" },
        ],
      },
    ],
  },
  {
    slug: "sap-sales-and-distribution-basics",
    title: "SAP Sales and Distribution Basics",
    area: "SAP",
    summary: "Run order-to-cash in SAP: sales order, pricing, delivery, billing and payment.",
    level: "beginner",
    interests: ["sap", "sales"],
    skills: ["SAP SD", "Order to Cash", "Sales Orders", "Pricing", "Billing"],
    status: "live",
    modules: [
      {
        title: "Selling",
        lessons: [
          { id: "1.1", title: "Order-to-cash and the organisational units", goal: "Describe the order-to-cash steps in SAP S/4HANA, and name the organisational units that a sales order needs.", seconds: 121, file: "1-1-order-to-cash-and-the-organisational-units" },
          { id: "1.2", title: "Master data for selling", goal: "Explain the customer as a business partner, its partner functions, and the sales data of a material.", seconds: 121, file: "1-2-master-data-for-selling" },
          { id: "1.3", title: "Inquiry, quotation and the sales order", goal: "Follow an inquiry to a quotation and a sales order, and read the header, items and schedule lines of an order.", seconds: 115, file: "1-3-inquiry-quotation-and-the-sales-order" },
          { id: "1.4", title: "Pricing", goal: "Explain condition types and the pricing procedure, and calculate a price with discount, freight and tax.", seconds: 126, file: "1-4-pricing" },
        ],
      },
      {
        title: "Delivery and billing",
        lessons: [
          { id: "2.1", title: "Availability check and delivery scheduling", goal: "Explain how the system confirms a quantity, and how it works out the dates for a delivery.", seconds: 122, file: "2-1-availability-check-and-delivery-scheduling" },
          { id: "2.2", title: "Outbound delivery and goods issue", goal: "Follow a delivery through picking, packing and goods issue, and say what goods issue posts.", seconds: 118, file: "2-2-outbound-delivery-and-goods-issue" },
          { id: "2.3", title: "Billing", goal: "Create an invoice from a delivery, choose between a credit memo and a debit memo, and read the posting to finance.", seconds: 125, file: "2-3-billing" },
          { id: "2.4", title: "Returns, credit, reports and errors", goal: "Process a customer return, explain a credit block, find open documents, and name the cause of four typical errors.", seconds: 126, file: "2-4-returns-credit-reports-and-errors" },
        ],
      },
    ],
  },
  {
    slug: "sap-security-and-authorizations-basics",
    title: "SAP Security and Authorizations Basics",
    area: "SAP",
    summary: "How SAP decides who can do what: users, roles, authorization objects, segregation of duties and audits.",
    level: "intermediate",
    interests: ["sap", "cybersecurity", "identity"],
    skills: ["SAP Security", "SAP Authorizations", "Segregation of Duties", "SAP GRC", "Access Control"],
    status: "live",
    modules: [
      {
        title: "Users and roles",
        lessons: [
          { id: "1.1", title: "How SAP decides who can do what", goal: "Trace an access decision from the user, through the role and the profile, to the field values that are checked.", seconds: 114, file: "1-1-how-sap-decides-who-can-do-what" },
          { id: "1.2", title: "Manage users in SAP", goal: "Read a user master record, choose the right user type, lock and unlock a user, and explain how password rules work.", seconds: 104, file: "1-2-manage-users-in-sap" },
          { id: "1.3", title: "Roles: single, composite and derived", goal: "Explain what a role holds, follow the steps from the role menu to the generated profile, and use derived roles for organisational levels.", seconds: 112, file: "1-3-roles-single-composite-and-derived" },
          { id: "1.4", title: "Find out why access failed", goal: "Use the failed-check display and the authorization trace to find what is missing, and write an access request that can be approved.", seconds: 100, file: "1-4-find-out-why-access-failed" },
        ],
      },
      {
        title: "Control and audit",
        lessons: [
          { id: "2.1", title: "Access in SAP Fiori", goal: "Explain how catalogs, spaces and pages, and backend authorizations come together in one business role.", seconds: 111, file: "2-1-access-in-sap-fiori" },
          { id: "2.2", title: "Segregation of duties in SAP", goal: "Recognise a conflict between two SAP tasks, and decide whether to remove it or to add a mitigating control.", seconds: 110, file: "2-2-segregation-of-duties-in-sap" },
          { id: "2.3", title: "Critical and emergency access", goal: "Identify the powerful standard users and profiles that must be controlled, and describe emergency access that is logged and reviewed.", seconds: 115, file: "2-3-critical-and-emergency-access" },
          { id: "2.4", title: "Joiners, movers, leavers and audits", goal: "Apply the joiner, mover and leaver steps in SAP, run a periodic access review, and prepare the evidence that auditors ask for.", seconds: 102, file: "2-4-joiners-movers-leavers-and-audits" },
        ],
      },
    ],
  },
  {
    slug: "moving-to-sap-s-4hana",
    title: "Moving to SAP S/4HANA",
    area: "SAP",
    summary: "Why companies move from SAP ECC to SAP S/4HANA, the routes they can take, and what the project means for your job.",
    level: "intermediate",
    interests: ["sap", "management"],
    skills: ["SAP S/4HANA", "SAP Migration", "SAP Activate", "Data Migration", "ERP Projects"],
    status: "live",
    modules: [
      {
        title: "Why and how",
        lessons: [
          { id: "1.1", title: "Why companies are moving", goal: "Explain why companies are leaving SAP ECC, which maintenance dates apply, and what ends and what stays.", seconds: 116, file: "1-1-why-companies-are-moving" },
          { id: "1.2", title: "What changes in SAP S/4HANA", goal: "Describe the four main changes in SAP S/4HANA and give three examples of simplification.", seconds: 114, file: "1-2-what-changes-in-sap-s-4hana" },
          { id: "1.3", title: "Deployment choices", goal: "Compare on-premise, private cloud and public cloud in plain words, and explain what clean core means.", seconds: 110, file: "1-3-deployment-choices" },
          { id: "1.4", title: "Three routes to SAP S/4HANA", goal: "Compare new implementation, system conversion and selective data transition, and say when each fits.", seconds: 116, file: "1-4-three-routes-to-sap-s-4hana" },
        ],
      },
      {
        title: "The project",
        lessons: [
          { id: "2.1", title: "Getting ready", goal: "Describe the readiness checks, the custom code review and the data clean-up that come before a move.", seconds: 105, file: "2-1-getting-ready" },
          { id: "2.2", title: "The project method: SAP Activate", goal: "Name the six phases of SAP Activate and take part in a fit-to-standard workshop.", seconds: 103, file: "2-2-the-project-method-sap-activate" },
          { id: "2.3", title: "Data migration, testing and cutover", goal: "Explain what data is moved or archived, name the test cycles, and read a cutover timeline.", seconds: 109, file: "2-3-data-migration-testing-and-cutover" },
          { id: "2.4", title: "People, jobs and skills", goal: "Plan training, key users and go-live support, and explain what the move means for jobs and skills.", seconds: 99, file: "2-4-people-jobs-and-skills" },
        ],
      },
    ],
  },
  {
    slug: "cybersecurity-basics",
    title: "Cybersecurity Basics",
    area: "Security",
    summary: "Start here: who attacks and how, the habits that stop many attacks, the first hour of an incident, and the jobs in the field.",
    level: "beginner",
    interests: ["cybersecurity"],
    skills: ["Cybersecurity", "Cyber Security", "Information Security", "Security Awareness", "Malware", "Ransomware"],
    status: "live",
    modules: [
      {
        title: "Understand the threats",
        lessons: [
          { id: "1.1", title: "What cybersecurity protects", goal: "Explain confidentiality, integrity and availability, and tell a threat from a vulnerability and a risk.", seconds: 106, file: "1-1-what-cybersecurity-protects" },
          { id: "1.2", title: "Who attacks and why", goal: "Describe the main types of attacker, and explain how an attack brings them a benefit.", seconds: 108, file: "1-2-who-attacks-and-why" },
          { id: "1.3", title: "How an attack unfolds", goal: "Describe the four stages of a typical attack, and identify where each one could be stopped.", seconds: 103, file: "1-3-how-an-attack-unfolds" },
          { id: "1.4", title: "Malware in plain words", goal: "Tell the main types of malware apart, and respond correctly to the signs of an infection.", seconds: 105, file: "1-4-malware-in-plain-words" },
        ],
      },
      {
        title: "Protect and respond",
        lessons: [
          { id: "2.1", title: "Layers of defence", goal: "Plan controls that prevent, detect, respond and recover, so that one failure isn't a disaster.", seconds: 105, file: "2-1-layers-of-defence" },
          { id: "2.2", title: "The basics that stop many attacks", goal: "Put five basic protections in place, and check that each one works.", seconds: 106, file: "2-2-the-basics-that-stop-many-attacks" },
          { id: "2.3", title: "The first hour of an incident", goal: "Take the right steps in the first hour, whether you're an employee or run a small firm.", seconds: 107, file: "2-3-the-first-hour-of-an-incident" },
          { id: "2.4", title: "Jobs and skills in cybersecurity", goal: "Compare five areas of work, and make a learning plan with safe practice.", seconds: 107, file: "2-4-jobs-and-skills-in-cybersecurity" },
        ],
      },
    ],
  },
  {
    slug: "ethical-hacking-basics",
    title: "Ethical Hacking Basics",
    area: "Security",
    summary: "Test systems with written permission: scope, a safe lab, scanning, checking weaknesses and a report that gets them fixed.",
    level: "intermediate",
    interests: ["cybersecurity"],
    skills: ["Ethical Hacking", "Penetration Testing", "Pentesting", "Vulnerability Assessment", "VAPT", "Nmap", "Security Testing", "Red Teaming"],
    status: "live",
    modules: [
      {
        title: "Plan and explore",
        lessons: [
          { id: "1.1", title: "Permission, scope and rules", goal: "Agree written permission, a clear scope and stop conditions before you test anything.", seconds: 93, file: "1-1-permission-scope-and-rules" },
          { id: "1.2", title: "A safe practice lab", goal: "Build an isolated lab where you can practise without risk to other systems.", seconds: 98, file: "1-2-a-safe-practice-lab" },
          { id: "1.3", title: "Learn about the target", goal: "Collect public facts about a system in scope, and tell the owner what to remove.", seconds: 106, file: "1-3-learn-about-the-target" },
          { id: "1.4", title: "Find open doors with a scan", goal: "Scan your own machine with Nmap, read the result, and record it properly.", seconds: 105, file: "1-4-find-open-doors-with-a-scan" },
        ],
      },
      {
        title: "Test and report",
        lessons: [
          { id: "2.1", title: "From service to weakness", goal: "Match a service to known weaknesses, judge the real risk, and confirm it without harm.", seconds: 103, file: "2-1-from-service-to-weakness" },
          { id: "2.2", title: "Test a web application", goal: "Test access, input and sessions in order, and give a fix for each weakness.", seconds: 104, file: "2-2-test-a-web-application" },
          { id: "2.3", title: "Test passwords and access safely", goal: "Check password rules and access rights without locking accounts or exposing data.", seconds: 111, file: "2-3-test-passwords-and-access-safely" },
          { id: "2.4", title: "Write a report that gets fixed", goal: "Write findings that a team can repeat, understand, fix and retest.", seconds: 99, file: "2-4-write-a-report-that-gets-fixed" },
        ],
      },
    ],
  },
  {
    slug: "cryptography-basics",
    title: "Cryptography Basics",
    area: "Security",
    summary: "Hashes, encryption, signatures and certificates in plain words, and how to prepare for quantum computers.",
    level: "intermediate",
    interests: ["cybersecurity", "development"],
    skills: ["Cryptography", "Encryption", "PKI", "Public Key Infrastructure", "TLS", "SSL", "OpenSSL", "Key Management", "Post-Quantum Cryptography"],
    status: "live",
    modules: [
      {
        title: "The building blocks",
        lessons: [
          { id: "1.1", title: "What cryptography does", goal: "Name the three goals of cryptography, and tell encoding, hashing and encryption apart.", seconds: 105, file: "1-1-what-cryptography-does" },
          { id: "1.2", title: "Hash functions", goal: "Compare files with SHA-256, and explain what a hash can and can't prove.", seconds: 101, file: "1-2-hash-functions" },
          { id: "1.3", title: "Symmetric encryption", goal: "Explain how a shared key protects data, and choose a safe mode for AES.", seconds: 107, file: "1-3-symmetric-encryption" },
          { id: "1.4", title: "Public keys", goal: "Choose the correct key to encrypt or sign, and explain why systems combine two kinds of encryption.", seconds: 103, file: "1-4-public-keys" },
        ],
      },
      {
        title: "Cryptography at work",
        lessons: [
          { id: "2.1", title: "Digital signatures and message codes", goal: "Sign and verify a file, and choose between a signature and an HMAC.", seconds: 104, file: "2-1-digital-signatures-and-message-codes" },
          { id: "2.2", title: "Certificates and TLS", goal: "Follow a chain of trust and a TLS connection, and read a certificate that you made yourself.", seconds: 106, file: "2-2-certificates-and-tls" },
          { id: "2.3", title: "Store passwords and keys", goal: "Store passwords with a salt and a slow hash, and manage a key from creation to destruction.", seconds: 105, file: "2-3-store-passwords-and-keys" },
          { id: "2.4", title: "Prepare for quantum computers", goal: "Identify which algorithms are at risk, and plan a change to the new standards.", seconds: 111, file: "2-4-prepare-for-quantum-computers" },
        ],
      },
    ],
  },
  {
    slug: "digital-forensics-basics",
    title: "Digital Forensics Basics",
    area: "Security",
    summary: "Preserve evidence, copy it and prove it, build a timeline, and write a report that stands up.",
    level: "intermediate",
    interests: ["cybersecurity"],
    skills: ["Digital Forensics", "Computer Forensics", "DFIR", "Forensic Analysis", "Evidence Handling", "Malware Analysis"],
    status: "live",
    modules: [
      {
        title: "Collect evidence",
        lessons: [
          { id: "1.1", title: "What digital forensics answers", goal: "Explain what a digital investigation can answer, and what must be agreed before it begins.", seconds: 100, file: "1-1-what-digital-forensics-answers" },
          { id: "1.2", title: "Preserve before you touch", goal: "Protect evidence in the right order, and avoid the mistakes that destroy it.", seconds: 107, file: "1-2-preserve-before-you-touch" },
          { id: "1.3", title: "Copy and prove it", goal: "Make an exact copy, check it with a hash, and record who held the evidence.", seconds: 106, file: "1-3-copy-and-prove-it" },
          { id: "1.4", title: "What a disk keeps", goal: "Explain what remains after deletion, and identify a file by its content and metadata.", seconds: 102, file: "1-4-what-a-disk-keeps" },
        ],
      },
      {
        title: "Examine and report",
        lessons: [
          { id: "2.1", title: "Build a timeline", goal: "Correct the times from several sources, and join them in one timeline.", seconds: 110, file: "2-1-build-a-timeline" },
          { id: "2.2", title: "Traces of a person's activity", goal: "Read common traces of use, and separate an account from the person behind it.", seconds: 113, file: "2-2-traces-of-a-persons-activity" },
          { id: "2.3", title: "Look at a suspicious file safely", goal: "Examine an unknown file without running it, and know when to hand it over.", seconds: 108, file: "2-3-look-at-a-suspicious-file-safely" },
          { id: "2.4", title: "Write a report that stands up", goal: "Write findings that separate facts from opinion, and that another person can repeat.", seconds: 110, file: "2-4-write-a-report-that-stands-up" },
        ],
      },
    ],
  },
  {
    slug: "python-for-security-teams",
    title: "Python for Security Teams",
    area: "Security",
    summary: "Write small, safe Python tools: read logs, find patterns, check files, call an API and run a daily check.",
    level: "intermediate",
    interests: ["cybersecurity", "development"],
    skills: ["Python for Security", "Security Automation", "Python Scripting", "Log Analysis", "Scripting"],
    status: "live",
    modules: [
      {
        title: "Read and check",
        lessons: [
          { id: "1.1", title: "Why Python for security work", goal: "Choose a small, safe first check, and recognise the parts of a security script.", seconds: 113, file: "1-1-why-python-for-security-work" },
          { id: "1.2", title: "Read logs and count what matters", goal: "Read a sign-in log line by line, and count the failed sign-ins for each address.", seconds: 108, file: "1-2-read-logs-and-count-what-matters" },
          { id: "1.3", title: "Find patterns with regular expressions", goal: "Write a pattern that extracts the time, user and address, and test it properly.", seconds: 107, file: "1-3-find-patterns-with-regular-expressions" },
          { id: "1.4", title: "Work with JSON and CSV", goal: "Filter an export of alerts, add the owner of each device, and write a report.", seconds: 105, file: "1-4-work-with-json-and-csv" },
        ],
      },
      {
        title: "Automate safely",
        lessons: [
          { id: "2.1", title: "Check files with hashes", goal: "Record a baseline of file hashes, and find files that are new, changed or missing.", seconds: 111, file: "2-1-check-files-with-hashes" },
          { id: "2.2", title: "Call an API safely", goal: "Request data with a time limit, handle errors correctly, and keep the key out of your code.", seconds: 108, file: "2-2-call-an-api-safely" },
          { id: "2.3", title: "Turn a script into a tool", goal: "Add options, a dry run, exit codes and tests, so that colleagues can use your script.", seconds: 97, file: "2-3-turn-a-script-into-a-tool" },
          { id: "2.4", title: "A daily check you can trust", goal: "Combine your checks, schedule them with minimum rights, and review them regularly.", seconds: 106, file: "2-4-a-daily-check-you-can-trust" },
        ],
      },
    ],
  },
  {
    slug: "zero-trust-in-practice",
    title: "Zero Trust in Practice",
    area: "Security",
    summary: "Design and roll out zero trust: what to protect, how access is decided, devices, segments and a one-year plan.",
    level: "advanced",
    interests: ["cybersecurity", "identity", "cloud"],
    skills: ["Zero Trust", "Zero Trust Architecture", "ZTNA", "Microsegmentation", "Security Architecture", "NIST 800-207"],
    status: "live",
    modules: [
      {
        title: "Design it",
        lessons: [
          { id: "1.1", title: "What zero trust means", goal: "Explain the main ideas of zero trust, and recognise claims that misuse the term.", seconds: 105, file: "1-1-what-zero-trust-means" },
          { id: "1.2", title: "Map what you protect", goal: "Record users, devices, applications, data and flows, and choose what to protect first.", seconds: 106, file: "1-2-map-what-you-protect" },
          { id: "1.3", title: "The policy decision", goal: "Write an access policy that uses several facts, and explain where it's decided and enforced.", seconds: 114, file: "1-3-the-policy-decision" },
          { id: "1.4", title: "Trust the device", goal: "Use an inventory and health signals to decide what each device may open.", seconds: 115, file: "1-4-trust-the-device" },
        ],
      },
      {
        title: "Roll it out",
        lessons: [
          { id: "2.1", title: "Replace broad network access", goal: "Move an application from a wide VPN to application-level access through a controlled pilot.", seconds: 118, file: "2-1-replace-broad-network-access" },
          { id: "2.2", title: "Limit movement inside", goal: "Build micro-segments from observed flows, and block other traffic without stopping valid work.", seconds: 121, file: "2-2-limit-movement-inside" },
          { id: "2.3", title: "Protect data and watch everything", goal: "Connect data labels and logs to access decisions, and respect the privacy of staff.", seconds: 127, file: "2-3-protect-data-and-watch-everything" },
          { id: "2.4", title: "Run the programme", goal: "Plan a year of zero-trust work, measure it, and keep a safe route for emergencies.", seconds: 119, file: "2-4-run-the-programme" },
        ],
      },
    ],
  },
  {
    slug: "html-and-css-basics",
    title: "HTML and CSS Basics",
    area: "Software development",
    summary: "Build a web page from an empty file: text, links, images and forms, then style it for phones and computers.",
    level: "beginner",
    interests: ["development"],
    skills: ["HTML", "HTML5", "CSS", "CSS3", "Web Development", "Front-End Development", "Responsive Web Design", "Web Accessibility", "Frontend"],
    status: "live",
    modules: [
      {
        title: "Structure with HTML",
        lessons: [
          { id: "1.1", title: "How a web page works", goal: "Explain what happens when a page opens, and build and open your first complete HTML file.", seconds: 107, file: "1-1-how-a-web-page-works" },
          { id: "1.2", title: "Text, links and images", goal: "Mark up headings, paragraphs and lists, and add links and images that everyone can use.", seconds: 104, file: "1-2-text-links-and-images" },
          { id: "1.3", title: "Give a page a clear structure", goal: "Divide a page into meaningful regions, and choose the right element for each part.", seconds: 96, file: "1-3-give-a-page-a-clear-structure" },
          { id: "1.4", title: "Build a form people can use", goal: "Build a form with labels, suitable input types and clear help, and know what the server must check.", seconds: 99, file: "1-4-build-a-form-people-can-use" },
        ],
      },
      {
        title: "Style with CSS",
        lessons: [
          { id: "2.1", title: "Rules, selectors and the cascade", goal: "Write CSS rules, link a stylesheet, and explain which rule wins when two rules disagree.", seconds: 112, file: "2-1-rules-selectors-and-the-cascade" },
          { id: "2.2", title: "The box model and spacing", goal: "Control the size of a box and the space inside and around it, with suitable units.", seconds: 107, file: "2-2-the-box-model-and-spacing" },
          { id: "2.3", title: "Layout with flexbox and grid", goal: "Arrange items in a row with flexbox, and build a product grid that fits its space.", seconds: 108, file: "2-3-layout-with-flexbox-and-grid" },
          { id: "2.4", title: "A responsive, accessible page", goal: "Make a page work on small and large screens, check that everyone can use it, and publish it.", seconds: 115, file: "2-4-a-responsive-accessible-page" },
        ],
      },
    ],
  },
  {
    slug: "javascript-basics",
    title: "JavaScript Basics",
    area: "Software development",
    summary: "Learn the language of the web: values, functions and arrays, then make a page react to clicks, forms and live data.",
    level: "beginner",
    interests: ["development"],
    skills: ["JavaScript", "JavaScript (Programming Language)", "ES6", "DOM", "Web Development", "Front-End Development", "Frontend", "Full Stack"],
    status: "live",
    modules: [
      {
        title: "The language",
        lessons: [
          { id: "1.1", title: "Values and variables", goal: "Add JavaScript to a page, store values, and show a result in the console.", seconds: 99, file: "1-1-values-and-variables" },
          { id: "1.2", title: "Make decisions", goal: "Compare values, choose what to do, and handle text from a form safely.", seconds: 105, file: "1-2-make-decisions" },
          { id: "1.3", title: "Write functions", goal: "Write small functions that take values, return a result, and are easy to test.", seconds: 105, file: "1-3-write-functions" },
          { id: "1.4", title: "Arrays and objects", goal: "Store a list of products, select from it, and calculate a total.", seconds: 109, file: "1-4-arrays-and-objects" },
        ],
      },
      {
        title: "Bring a page to life",
        lessons: [
          { id: "2.1", title: "Read and change the page", goal: "Find an element, change its text and style, and add new content safely.", seconds: 103, file: "2-1-read-and-change-the-page" },
          { id: "2.2", title: "Respond to clicks and forms", goal: "Run code when someone clicks or sends a form, and give a clear message.", seconds: 106, file: "2-2-respond-to-clicks-and-forms" },
          { id: "2.3", title: "Load data with fetch", goal: "Request data, wait for it correctly, and show loading and error messages.", seconds: 109, file: "2-3-load-data-with-fetch" },
          { id: "2.4", title: "Modules, debugging and a project", goal: "Split code into modules, find a fault step by step, and build a small basket.", seconds: 104, file: "2-4-modules-debugging-and-a-project" },
        ],
      },
    ],
  },
  {
    slug: "react-basics",
    title: "React Basics",
    area: "Software development",
    summary: "Build a web app from components: props, state, lists, forms, loading data, custom hooks and tests.",
    level: "intermediate",
    interests: ["development"],
    skills: ["React", "React.js", "ReactJS", "JSX", "React Hooks", "Front-End Development", "Frontend Development", "Frontend", "Full Stack"],
    status: "live",
    modules: [
      {
        title: "Components and state",
        lessons: [
          { id: "1.1", title: "Components and JSX", goal: "Explain why teams use React, and write a small component with JSX.", seconds: 125, file: "1-1-components-and-jsx" },
          { id: "1.2", title: "Props and composition", goal: "Pass data to components with props, and split a screen into clear parts.", seconds: 114, file: "1-2-props-and-composition" },
          { id: "1.3", title: "State and events", goal: "Store changing data in state, and update it correctly when the user acts.", seconds: 110, file: "1-3-state-and-events" },
          { id: "1.4", title: "Lists, keys and conditions", goal: "Show a list with stable keys, and choose what to display for each case.", seconds: 113, file: "1-4-lists-keys-and-conditions" },
        ],
      },
      {
        title: "Data and larger apps",
        lessons: [
          { id: "2.1", title: "Forms and shared state", goal: "Build a form with controlled inputs, and share state between components.", seconds: 124, file: "2-1-forms-and-shared-state" },
          { id: "2.2", title: "Load data with an effect", goal: "Load data safely with an effect, and show loading, error and empty states.", seconds: 118, file: "2-2-load-data-with-an-effect" },
          { id: "2.3", title: "Reuse logic and organise the app", goal: "Write a custom hook, share data with context, and arrange files by feature.", seconds: 117, file: "2-3-reuse-logic-and-organise-the-app" },
          { id: "2.4", title: "Test, check and ship", goal: "Test what users see and do, check accessibility, and prepare a production build.", seconds: 109, file: "2-4-test-check-and-ship" },
        ],
      },
    ],
  },
  {
    slug: "web-apis-with-node-js",
    title: "Web APIs with Node.js",
    area: "Software development",
    summary: "Build an API that others can rely on: routes, input checks, a database, sign-in, tests and a safe launch.",
    level: "intermediate",
    interests: ["development"],
    skills: ["Node.js", "NodeJS", "Express", "Express.js", "REST API", "REST APIs", "RESTful APIs", "API Development", "Back-End Development", "Backend Development", "Backend", "Full Stack"],
    status: "live",
    modules: [
      {
        title: "Design and build",
        lessons: [
          { id: "1.1", title: "HTTP and REST", goal: "Read an HTTP request and response, and choose the right method, URL and status code.", seconds: 103, file: "1-1-http-and-rest" },
          { id: "1.2", title: "Your first API with Express", goal: "Create a small API with Express, and call it from the command line.", seconds: 117, file: "1-2-your-first-api-with-express" },
          { id: "1.3", title: "Check input and return clear errors", goal: "Validate every request, and return errors that help the caller without exposing internal details.", seconds: 121, file: "1-3-check-input-and-return-clear-errors" },
          { id: "1.4", title: "Store data in a database", goal: "Save orders safely with parameters and a transaction, and separate the layers of your code.", seconds: 123, file: "1-4-store-data-in-a-database" },
        ],
      },
      {
        title: "Make it ready for real use",
        lessons: [
          { id: "2.1", title: "Sign-in and permission", goal: "Identify the caller, and check on the server what that person may see.", seconds: 124, file: "2-1-sign-in-and-permission" },
          { id: "2.2", title: "Test an API", goal: "Write unit and integration tests with Node's built-in test runner, including the error cases.", seconds: 119, file: "2-2-test-an-api" },
          { id: "2.3", title: "Pages, retries and versions", goal: "Return long lists in pages, make a retry safe, and change an API without breaking its clients.", seconds: 124, file: "2-3-pages-retries-and-versions" },
          { id: "2.4", title: "Run it in production", goal: "Configure, observe, protect and stop an API correctly when real people depend on it.", seconds: 112, file: "2-4-run-it-in-production" },
        ],
      },
    ],
  },
  {
    slug: "data-structures-and-algorithms",
    title: "Data Structures and Algorithms",
    area: "Software development",
    summary: "Choose the right way to store and search data, in Python: Big O, hash tables, sorting, trees, graphs and dynamic programming.",
    level: "intermediate",
    interests: ["development"],
    skills: ["Data Structures", "Algorithms", "Data Structures and Algorithms", "DSA", "Big O Notation", "Problem Solving", "Coding Interviews"],
    status: "live",
    modules: [
      {
        title: "Store data well",
        lessons: [
          { id: "1.1", title: "Measure an algorithm: Big O", goal: "Count the steps in a piece of code, and describe how its time and memory grow with the data.", seconds: 100, file: "1-1-measure-an-algorithm-big-o" },
          { id: "1.2", title: "Lists and hash tables", goal: "Choose between a list, a dictionary and a set, and use them to count, look up and find a pair.", seconds: 99, file: "1-2-lists-and-hash-tables" },
          { id: "1.3", title: "Stacks, queues and linked lists", goal: "Choose a stack or a queue for a task, match brackets with a stack, and explain when a linked list helps.", seconds: 96, file: "1-3-stacks-queues-and-linked-lists" },
          { id: "1.4", title: "Two pointers and sliding windows", goal: "Replace a nested loop with two pointers or a sliding window, and explain why the result is linear.", seconds: 99, file: "1-4-two-pointers-and-sliding-windows" },
        ],
      },
      {
        title: "Search, sort and explore",
        lessons: [
          { id: "2.1", title: "Binary search and sorting", goal: "Write a correct binary search, use bisect, and sort records by a key.", seconds: 105, file: "2-1-binary-search-and-sorting" },
          { id: "2.2", title: "Recursion and trees", goal: "Write a recursive function, read a binary search tree in order, and use a heap for the smallest item.", seconds: 104, file: "2-2-recursion-and-trees" },
          { id: "2.3", title: "Graphs", goal: "Store a graph as an adjacency list, and choose breadth-first or depth-first search to explore it.", seconds: 104, file: "2-3-graphs" },
          { id: "2.4", title: "Dynamic programming and a method for problems", goal: "Avoid repeated work with dynamic programming, and use six steps to solve an unfamiliar problem.", seconds: 110, file: "2-4-dynamic-programming-and-a-method-for-problems" },
        ],
      },
    ],
  },
  {
    slug: "system-design-basics",
    title: "System Design Basics",
    area: "Software development",
    summary: "Plan a system that stays fast and stays up: load estimates, scaling, databases, caching, queues and failure.",
    level: "advanced",
    interests: ["development", "cloud"],
    skills: ["System Design", "Software Architecture", "Distributed Systems", "Scalability", "Caching", "Message Queues", "Microservices", "Backend"],
    status: "live",
    modules: [
      {
        title: "Plan and scale",
        lessons: [
          { id: "1.1", title: "From a request to a design", goal: "Turn a vague request into clear requirements, and draw a first simple design.", seconds: 101, file: "1-1-from-a-request-to-a-design" },
          { id: "1.2", title: "Estimate load and storage", goal: "Estimate requests per second, storage and bandwidth from a few stated assumptions.", seconds: 112, file: "1-2-estimate-load-and-storage" },
          { id: "1.3", title: "Scale the application", goal: "Run an application on several servers, so that it can grow and survive the loss of one.", seconds: 110, file: "1-3-scale-the-application" },
          { id: "1.4", title: "Choose and scale a database", goal: "Choose a suitable database, and scale it in a sensible order.", seconds: 124, file: "1-4-choose-and-scale-a-database" },
        ],
      },
      {
        title: "Keep it working",
        lessons: [
          { id: "2.1", title: "Caching", goal: "Use a cache to reduce load, and control how old its data can be.", seconds: 117, file: "2-1-caching" },
          { id: "2.2", title: "Queues and background work", goal: "Move slow work into a queue, and process each message safely.", seconds: 122, file: "2-2-queues-and-background-work" },
          { id: "2.3", title: "Consistency and failure", goal: "Choose the right consistency for each action, and keep a failure small.", seconds: 125, file: "2-3-consistency-and-failure" },
          { id: "2.4", title: "A complete design", goal: "Produce a complete one-page design, from requirements to monitoring.", seconds: 124, file: "2-4-a-complete-design" },
        ],
      },
    ],
  },
  {
    slug: "digital-marketing-basics",
    title: "Digital Marketing Basics",
    area: "Digital marketing",
    summary: "Know your customer, choose channels, build a page that sells, and plan a budget and your first thirty days.",
    level: "beginner",
    interests: ["marketing", "sales"],
    skills: ["Digital Marketing", "Marketing Strategy", "Marketing Funnel", "Landing Pages", "Marketing Plan"],
    status: "live",
    modules: [
      {
        title: "Plan",
        lessons: [
          { id: "1.1", title: "What digital marketing does", goal: "Name the three types of channel, and describe the path from stranger to repeat customer.", seconds: 97, file: "1-1-what-digital-marketing-does" },
          { id: "1.2", title: "Know your customer", goal: "Collect evidence from interviews and reviews, and write a one-page customer profile.", seconds: 101, file: "1-2-know-your-customer" },
          { id: "1.3", title: "Your offer and message", goal: "Write a value proposition, support it with proof, and choose one clear message.", seconds: 102, file: "1-3-your-offer-and-message" },
          { id: "1.4", title: "Goals and a simple funnel", goal: "Set a measurable goal, calculate funnel rates, and find the weakest step.", seconds: 105, file: "1-4-goals-and-a-simple-funnel" },
        ],
      },
      {
        title: "Reach and improve",
        lessons: [
          { id: "2.1", title: "Choose your channels", goal: "Compare channels by fit, cost, speed and skill, and choose two to start with.", seconds: 102, file: "2-1-choose-your-channels" },
          { id: "2.2", title: "A page that turns visitors into customers", goal: "Plan a landing page with one message, one action, clear proof and easy access.", seconds: 103, file: "2-2-a-page-that-turns-visitors-into-customers" },
          { id: "2.3", title: "Budget and calendar", goal: "Split a small monthly budget, estimate the result, and plan four weeks of work.", seconds: 107, file: "2-3-budget-and-calendar" },
          { id: "2.4", title: "Honest marketing and your 30-day plan", goal: "Check claims, consent and reviews, and review your results in a steady rhythm.", seconds: 115, file: "2-4-honest-marketing-and-your-30-day-plan" },
        ],
      },
    ],
  },
  {
    slug: "seo-basics",
    title: "SEO Basics",
    area: "Digital marketing",
    summary: "Help people find your site in search: intent, keywords, useful pages, technical basics, links and measuring results.",
    level: "beginner",
    interests: ["marketing"],
    skills: ["SEO", "Search Engine Optimization", "Keyword Research", "On-Page SEO", "Technical SEO", "Local SEO"],
    status: "live",
    modules: [
      {
        title: "Understand search",
        lessons: [
          { id: "1.1", title: "How search engines work", goal: "Explain how a page is crawled, indexed and ranked, and tell paid results from unpaid ones.", seconds: 122, file: "1-1-how-search-engines-work" },
          { id: "1.2", title: "Search intent", goal: "Identify what a searcher wants to do, and choose the type of page that serves it.", seconds: 108, file: "1-2-search-intent" },
          { id: "1.3", title: "Find keywords", goal: "Build a keyword list from customers' words, and choose the best ones with a simple score.", seconds: 113, file: "1-3-find-keywords" },
          { id: "1.4", title: "Plan pages, not keywords", goal: "Group keywords into topics, give each topic one page, and fix pages that compete.", seconds: 110, file: "1-4-plan-pages-not-keywords" },
        ],
      },
      {
        title: "Improve your site",
        lessons: [
          { id: "2.1", title: "Write a page that answers", goal: "Write a clear title, opening, headings and image descriptions, supported by real experience.", seconds: 112, file: "2-1-write-a-page-that-answers" },
          { id: "2.2", title: "Technical basics", goal: "Choose the right tool for crawling, indexing, moved pages and duplicates, and check speed on a phone.", seconds: 118, file: "2-2-technical-basics" },
          { id: "2.3", title: "Links and local search", goal: "Earn honest links, link your own pages well, and keep a correct local business listing.", seconds: 119, file: "2-3-links-and-local-search" },
          { id: "2.4", title: "Measure and improve", goal: "Read a search report, choose which page to improve, and follow a monthly routine.", seconds: 123, file: "2-4-measure-and-improve" },
        ],
      },
    ],
  },
  {
    slug: "online-advertising-basics",
    title: "Online Advertising Basics",
    area: "Digital marketing",
    summary: "Run search and social adverts: auctions, audiences, tracking, break-even budgets, fair tests and honest reports.",
    level: "intermediate",
    interests: ["marketing"],
    skills: ["Online Advertising", "Advertising", "Paid Search", "PPC", "Paid Social", "Google Ads", "Performance Marketing", "SEM"],
    status: "live",
    modules: [
      {
        title: "Set up",
        lessons: [
          { id: "1.1", title: "How online adverts are sold", goal: "Explain the advert auction, and compare paying per click with paying per thousand impressions.", seconds: 107, file: "1-1-how-online-adverts-are-sold" },
          { id: "1.2", title: "Search adverts", goal: "Choose keywords and match types by intent, and block unsuitable searches with negative keywords.", seconds: 110, file: "1-2-search-adverts" },
          { id: "1.3", title: "Social and display adverts", goal: "Choose an audience, use retargeting with consent, and write creative for one clear customer.", seconds: 116, file: "1-3-social-and-display-adverts" },
          { id: "1.4", title: "Conversion tracking and account structure", goal: "Define and test a conversion, and organise an account into campaigns, ad groups and adverts.", seconds: 112, file: "1-4-conversion-tracking-and-account-structure" },
        ],
      },
      {
        title: "Run and improve",
        lessons: [
          { id: "2.1", title: "Write adverts that match the page", goal: "Write a headline, proof and a call to action, and keep the same promise on the landing page.", seconds: 108, file: "2-1-write-adverts-that-match-the-page" },
          { id: "2.2", title: "Budget and break-even", goal: "Calculate the break-even cost per order and return on ad spend, and use them to set a budget.", seconds: 119, file: "2-2-budget-and-break-even" },
          { id: "2.3", title: "Test and optimise", goal: "Run a fair advert test, review search terms, and notice when an advert is wearing out.", seconds: 118, file: "2-3-test-and-optimise" },
          { id: "2.4", title: "Waste, fraud and reporting", goal: "Find wasted spend, protect your brand, and write an honest weekly report.", seconds: 119, file: "2-4-waste-fraud-and-reporting" },
        ],
      },
    ],
  },
  {
    slug: "social-media-and-content-marketing",
    title: "Social Media and Content Marketing",
    area: "Digital marketing",
    summary: "Plan content people want, write posts, film short videos, handle complaints, work with creators and measure results.",
    level: "beginner",
    interests: ["marketing", "communication"],
    skills: ["Social Media Marketing", "Social Media", "Content Marketing", "Social Media Management", "Content Strategy", "Copywriting", "Influencer Marketing"],
    status: "live",
    modules: [
      {
        title: "Plan and create",
        lessons: [
          { id: "1.1", title: "What social media can do for a business", goal: "Choose a goal that social media can support, and the one or two platforms that fit it.", seconds: 101, file: "1-1-what-social-media-can-do-for-a-business" },
          { id: "1.2", title: "Choose your content pillars", goal: "Turn real customer questions into three or four themes, and plan a balanced mix of posts.", seconds: 104, file: "1-2-choose-your-content-pillars" },
          { id: "1.3", title: "Write posts and captions", goal: "Write a post with a clear first line, one idea and one call to action.", seconds: 100, file: "1-3-write-posts-and-captions" },
          { id: "1.4", title: "Plan short videos and images", goal: "Plan a thirty-second video, film it clearly, and make images that everyone can use.", seconds: 108, file: "1-4-plan-short-videos-and-images" },
        ],
      },
      {
        title: "Publish and grow",
        lessons: [
          { id: "2.1", title: "Build a calendar you can keep", goal: "Set a realistic posting frequency, prepare content in batches, and agree a simple approval step.", seconds: 106, file: "2-1-build-a-calendar-you-can-keep" },
          { id: "2.2", title: "Handle comments and complaints", goal: "Set reply times, answer a complaint calmly in public, and pass serious cases on.", seconds: 109, file: "2-2-handle-comments-and-complaints" },
          { id: "2.3", title: "Work with creators", goal: "Choose a creator by fit, agree the work in writing, and label paid content clearly.", seconds: 111, file: "2-3-work-with-creators" },
          { id: "2.4", title: "Measure what matters", goal: "Calculate engagement rate by reach, compare posts by their purpose, and run a monthly review.", seconds: 116, file: "2-4-measure-what-matters" },
        ],
      },
    ],
  },
  {
    slug: "email-marketing-and-automation",
    title: "Email Marketing and Automation",
    area: "Digital marketing",
    summary: "Build a list with permission, write emails people read, automate journeys, reach the inbox and measure revenue.",
    level: "beginner",
    interests: ["marketing"],
    skills: ["Email Marketing", "Marketing Automation", "CRM Marketing", "Lifecycle Marketing", "SMS Marketing"],
    status: "live",
    modules: [
      {
        title: "Build the list and write",
        lessons: [
          { id: "1.1", title: "Why email and messaging still work", goal: "Explain what an owned channel is, and match four types of message to their purpose.", seconds: 105, file: "1-1-why-email-and-messaging-still-work" },
          { id: "1.2", title: "Build a list with permission", goal: "Design an honest sign-up form, confirm each address, and keep a record of consent.", seconds: 114, file: "1-2-build-a-list-with-permission" },
          { id: "1.3", title: "Write emails people open and read", goal: "Write a clear subject and preview, and build a short email around one action.", seconds: 106, file: "1-3-write-emails-people-open-and-read" },
          { id: "1.4", title: "Segments and personal messages", goal: "Divide a list into a few useful groups, and use personal data with care.", seconds: 111, file: "1-4-segments-and-personal-messages" },
        ],
      },
      {
        title: "Automate and improve",
        lessons: [
          { id: "2.1", title: "Automated journeys", goal: "Plan four automated journeys with a trigger, delays and exit rules.", seconds: 118, file: "2-1-automated-journeys" },
          { id: "2.2", title: "Reach the inbox", goal: "Explain SPF, DKIM and DMARC, handle bounces and complaints, and keep a clean list.", seconds: 130, file: "2-2-reach-the-inbox" },
          { id: "2.3", title: "Messaging apps and SMS", goal: "Choose between a message and an email, and send short messages with permission and care.", seconds: 122, file: "2-3-messaging-apps-and-sms" },
          { id: "2.4", title: "Test and measure", goal: "Calculate the main email results, run a fair test, and follow a monthly routine.", seconds: 126, file: "2-4-test-and-measure" },
        ],
      },
    ],
  },
  {
    slug: "marketing-analytics",
    title: "Marketing Analytics",
    area: "Digital marketing",
    summary: "Track campaigns, read funnels, judge attribution, work out customer cost and lifetime value, and run fair experiments.",
    level: "intermediate",
    interests: ["marketing", "data"],
    skills: ["Marketing Analytics", "Web Analytics", "Google Analytics", "Attribution", "A/B Testing", "Conversion Rate Optimization"],
    status: "live",
    modules: [
      {
        title: "Collect good data",
        lessons: [
          { id: "1.1", title: "Start with the decision", goal: "Choose measures that lead to an action, and write a one-page measurement plan.", seconds: 104, file: "1-1-start-with-the-decision" },
          { id: "1.2", title: "Events, sessions and conversions", goal: "Explain what analytics tools count, and why two tools show different totals.", seconds: 115, file: "1-2-events-sessions-and-conversions" },
          { id: "1.3", title: "Tag campaigns consistently", goal: "Build a tagged link, and use naming rules that keep your reports clean.", seconds: 115, file: "1-3-tag-campaigns-consistently" },
          { id: "1.4", title: "Consent and data quality", goal: "Respect visitors' choices, estimate what's missing, and find faults in your data.", seconds: 126, file: "1-4-consent-and-data-quality" },
        ],
      },
      {
        title: "Decide with it",
        lessons: [
          { id: "2.1", title: "Read a funnel by channel", goal: "Find the weakest step in each channel, and recognise a mix effect.", seconds: 122, file: "2-1-read-a-funnel-by-channel" },
          { id: "2.2", title: "Who gets the credit: attribution", goal: "Compare attribution models, and test what a channel really adds.", seconds: 120, file: "2-2-who-gets-the-credit-attribution" },
          { id: "2.3", title: "Customer cost and lifetime value", goal: "Calculate acquisition cost, lifetime value and payback from your own figures.", seconds: 131, file: "2-3-customer-cost-and-lifetime-value" },
          { id: "2.4", title: "Experiments and a one-page report", goal: "Plan a fair marketing test, and report the result so that it leads to a decision.", seconds: 122, file: "2-4-experiments-and-a-one-page-report" },
        ],
      },
    ],
  },
  {
    slug: "personal-finance-basics",
    title: "Personal Finance Basics",
    area: "Finance",
    summary: "Budget, build an emergency fund, borrow carefully, insure your household and plan for goals. General education, not financial advice.",
    level: "beginner",
    interests: ["finance"],
    skills: ["Personal Finance", "Budgeting", "Financial Literacy", "Financial Planning"],
    status: "live",
    modules: [
      {
        title: "Take control of your money",
        lessons: [
          { id: "1.1", title: "Know what you own, owe and spend", goal: "Work out your net worth and your monthly cash flow from your own records.", seconds: 104, file: "1-1-know-what-you-own-owe-and-spend" },
          { id: "1.2", title: "Build a budget you can keep", goal: "Give every rupee of income a purpose, include yearly costs, and review the plan each month.", seconds: 104, file: "1-2-build-a-budget-you-can-keep" },
          { id: "1.3", title: "Build an emergency fund", goal: "Set a target for emergency savings, decide where to keep the money, and build it in stages.", seconds: 101, file: "1-3-build-an-emergency-fund" },
          { id: "1.4", title: "Borrow carefully and clear debt", goal: "Compare the full cost of a loan, choose a repayment order, and check your credit report.", seconds: 106, file: "1-4-borrow-carefully-and-clear-debt" },
        ],
      },
      {
        title: "Protect and plan",
        lessons: [
          { id: "2.1", title: "Interest, inflation and compounding", goal: "Calculate how interest builds up, and judge what inflation does to buying power.", seconds: 111, file: "2-1-interest-inflation-and-compounding" },
          { id: "2.2", title: "Protect your household with insurance", goal: "Match each type of insurance to a risk, read the exclusions, and declare facts honestly.", seconds: 106, file: "2-2-protect-your-household-with-insurance" },
          { id: "2.3", title: "Plan for goals and retirement", goal: "Turn a goal into an amount by a date, test a retirement plan, and understand tax in outline.", seconds: 99, file: "2-3-plan-for-goals-and-retirement" },
          { id: "2.4", title: "Avoid money fraud and write your plan", goal: "Recognise the signs of fraud, act quickly if it happens, and write a one-page money plan.", seconds: 107, file: "2-4-avoid-money-fraud-and-write-your-plan" },
        ],
      },
    ],
  },
  {
    slug: "investing-basics",
    title: "Investing Basics",
    area: "Finance",
    summary: "Risk and return, the main types of investment, funds, costs and habits. General education, not investment advice.",
    level: "beginner",
    interests: ["finance"],
    skills: ["Investing", "Investments", "Asset Allocation", "Portfolio Management", "Mutual Funds"],
    status: "live",
    modules: [
      {
        title: "Before you invest",
        lessons: [
          { id: "1.1", title: "Decide whether you're ready to invest", goal: "Check your debts, your reserve, your dates and your nerves before you put money at risk.", seconds: 102, file: "1-1-decide-whether-youre-ready-to-invest" },
          { id: "1.2", title: "Understand risk and return", goal: "Work out a simple return, compare two bumpy paths, and name the main types of risk.", seconds: 104, file: "1-2-understand-risk-and-return" },
          { id: "1.3", title: "Compare the main types of investment", goal: "Explain how deposits, bonds, shares, funds, gold and property earn money, and how each can lose it.", seconds: 99, file: "1-3-compare-the-main-types-of-investment" },
          { id: "1.4", title: "Diversify and set a mix", goal: "Spread money so that one failure can't ruin a plan, and explain how a mix changes the size of a loss.", seconds: 102, file: "1-4-diversify-and-set-a-mix" },
        ],
      },
      {
        title: "Invest with a plan",
        lessons: [
          { id: "2.1", title: "Understand how funds work", goal: "Work out a unit value, compare active and index funds, and read a fact sheet.", seconds: 111, file: "2-1-understand-how-funds-work" },
          { id: "2.2", title: "Count costs and taxes", goal: "Find every charge, see what a yearly fee does over twenty years, and work out what's left after tax.", seconds: 102, file: "2-2-count-costs-and-taxes" },
          { id: "2.3", title: "Build steady habits", goal: "Explain what regular investing can and can't do, and set rules that prevent panic and chasing.", seconds: 114, file: "2-3-build-steady-habits" },
          { id: "2.4", title: "Write a plan and check who you deal with", goal: "Put your goal, limits and rules on one page, and verify a firm before you pay it.", seconds: 111, file: "2-4-write-a-plan-and-check-who-you-deal-with" },
        ],
      },
    ],
  },
  {
    slug: "stock-markets-and-trading-basics",
    title: "Stock Markets and Trading Basics",
    area: "Finance",
    summary: "How markets, orders and prices work, what trading really costs, and how to control risk. General education, not investment advice.",
    level: "beginner",
    interests: ["finance"],
    skills: ["Stock Market", "Trading", "Equity Trading", "Technical Analysis", "Derivatives", "Financial Markets"],
    status: "live",
    modules: [
      {
        title: "How the market works",
        lessons: [
          { id: "1.1", title: "How a stock market works", goal: "Explain what a share is, who handles a trade, and when you own what you bought.", seconds: 106, file: "1-1-how-a-stock-market-works" },
          { id: "1.2", title: "Orders and prices", goal: "Read an order book, choose between order types, and explain spread and slippage.", seconds: 98, file: "1-2-orders-and-prices" },
          { id: "1.3", title: "What moves prices", goal: "Explain how results, interest rates and news move prices, and adjust for dividends, splits and bonus shares.", seconds: 106, file: "1-3-what-moves-prices" },
          { id: "1.4", title: "Read a price chart, and know its limits", goal: "Read candles, volume and an average on a chart, and judge how weak the evidence for prediction is.", seconds: 97, file: "1-4-read-a-price-chart-and-know-its-limits" },
        ],
      },
      {
        title: "Cost, risk and control",
        lessons: [
          { id: "2.1", title: "The real cost of trading and borrowing to trade", goal: "Work out the charges on a trade, and show how borrowing multiplies a loss.", seconds: 104, file: "2-1-the-real-cost-of-trading-and-borrowing-to-trade" },
          { id: "2.2", title: "Futures and options: why most individuals lose", goal: "Explain futures and options, and use the regulator's figures to judge the odds.", seconds: 112, file: "2-2-futures-and-options-why-most-individuals-lose" },
          { id: "2.3", title: "Control risk", goal: "Work out a position size from a chosen loss, and explain why large losses are hard to recover.", seconds: 98, file: "2-3-control-risk" },
          { id: "2.4", title: "Test on paper, avoid fraud, and decide", goal: "Test a method without money, keep a journal, recognise fraud, and decide whether to trade.", seconds: 104, file: "2-4-test-on-paper-avoid-fraud-and-decide" },
        ],
      },
    ],
  },
  {
    slug: "accounting-and-financial-statements",
    title: "Accounting and Financial Statements",
    area: "Finance",
    summary: "Read an income statement, balance sheet and cash flow statement, and spot the warning signs.",
    level: "beginner",
    interests: ["finance", "management"],
    skills: ["Accounting", "Financial Accounting", "Financial Statements", "Financial Reporting", "Bookkeeping", "Ratio Analysis"],
    status: "live",
    modules: [
      {
        title: "How accounts are built",
        lessons: [
          { id: "1.1", title: "The accounting equation and double entry", goal: "Show how any business event keeps the accounting equation in balance, and record it as a debit and a credit.", seconds: 113, file: "1-1-the-accounting-equation-and-double-entry" },
          { id: "1.2", title: "Income, expenses and accruals", goal: "Record income and costs in the period they belong to, even when the cash moves in another month.", seconds: 101, file: "1-2-income-expenses-and-accruals" },
          { id: "1.3", title: "Read an income statement", goal: "Follow an income statement from sales to net profit, and explain why a margin changed.", seconds: 111, file: "1-3-read-an-income-statement" },
          { id: "1.4", title: "Read a balance sheet", goal: "Explain what a company has, what it owes and what belongs to its owners on one date.", seconds: 109, file: "1-4-read-a-balance-sheet" },
        ],
      },
      {
        title: "Read and question them",
        lessons: [
          { id: "2.1", title: "The cash flow statement: why profit isn't cash", goal: "Explain, line by line, why a profitable company can end the year with less cash.", seconds: 116, file: "2-1-the-cash-flow-statement-why-profit-isnt-cash" },
          { id: "2.2", title: "Depreciation, stock and unpaid sales", goal: "Calculate three common estimates, and explain how each one changes profit.", seconds: 114, file: "2-2-depreciation-stock-and-unpaid-sales" },
          { id: "2.3", title: "Ratios that answer questions", goal: "Choose a ratio for a question, calculate it correctly, and say what it can't tell you.", seconds: 111, file: "2-3-ratios-that-answer-questions" },
          { id: "2.4", title: "Read an annual report and spot warning signs", goal: "Read the parts of an annual report in a sensible order, and turn warning signs into questions.", seconds: 118, file: "2-4-read-an-annual-report-and-spot-warning-signs" },
        ],
      },
    ],
  },
  {
    slug: "financial-modelling-basics",
    title: "Financial Modelling Basics",
    area: "Finance",
    summary: "Build a linked three-statement forecast in a spreadsheet, check it, test scenarios and support a decision.",
    level: "intermediate",
    interests: ["finance", "data"],
    skills: ["Financial Modelling", "Financial Modeling", "Financial Forecasting", "Forecasting", "Scenario Analysis"],
    status: "live",
    modules: [
      {
        title: "Build the forecast",
        lessons: [
          { id: "1.1", title: "What a model is and how to lay it out", goal: "Explain what a financial model does, and lay one out with separate inputs, calculations and outputs.", seconds: 115, file: "1-1-what-a-model-is-and-how-to-lay-it-out" },
          { id: "1.2", title: "Assumptions and a sales forecast", goal: "Write assumptions with a source, and build a sales forecast from the things that drive it.", seconds: 105, file: "1-2-assumptions-and-a-sales-forecast" },
          { id: "1.3", title: "Costs, people and operating profit", goal: "Forecast variable, fixed and step costs, and calculate operating profit and its margin.", seconds: 110, file: "1-3-costs-people-and-operating-profit" },
          { id: "1.4", title: "Working capital, equipment and loans", goal: "Calculate working capital from days, spread equipment cost over its life, and build a loan schedule.", seconds: 111, file: "1-4-working-capital-equipment-and-loans" },
        ],
      },
      {
        title: "Link, check and use it",
        lessons: [
          { id: "2.1", title: "Link the three statements", goal: "Link profit, cash flow and the balance sheet, so that one change moves through all three.", seconds: 118, file: "2-1-link-the-three-statements" },
          { id: "2.2", title: "Check a model and find errors", goal: "Build automatic checks, trace the cause of an imbalance, and find errors that a balance check misses.", seconds: 112, file: "2-2-check-a-model-and-find-errors" },
          { id: "2.3", title: "Scenarios and sensitivity", goal: "Test how results change under different assumptions, and show which inputs matter most.", seconds: 112, file: "2-3-scenarios-and-sensitivity" },
          { id: "2.4", title: "Present the model and support a decision", goal: "Compare the options fairly, and present the answer, the assumptions and the risks on one page.", seconds: 111, file: "2-4-present-the-model-and-support-a-decision" },
        ],
      },
    ],
  },
  {
    slug: "company-analysis-and-valuation",
    title: "Company Analysis and Valuation",
    area: "Finance",
    summary: "Study a business, its returns and its cash, then estimate a range of values. General education, not investment advice.",
    level: "intermediate",
    interests: ["finance", "data"],
    skills: ["Valuation", "Business Valuation", "Company Valuation", "Discounted Cash Flow", "DCF", "Equity Research", "Financial Analysis"],
    status: "live",
    modules: [
      {
        title: "Understand the company",
        lessons: [
          { id: "1.1", title: "Understand the business first", goal: "Describe how a company earns its money, and what could change that, before you look at any figures.", seconds: 105, file: "1-1-understand-the-business-first" },
          { id: "1.2", title: "Growth, margins and return on capital", goal: "Measure how fast a company grows, how much profit it keeps, and what it earns on the money invested.", seconds: 106, file: "1-2-growth-margins-and-return-on-capital" },
          { id: "1.3", title: "Financial strength and quality of profit", goal: "Check whether a company can carry its debt, and whether its reported profit turns into cash.", seconds: 102, file: "1-3-financial-strength-and-quality-of-profit" },
          { id: "1.4", title: "The value of money over time", goal: "Convert money received in the future into its value today, and compare two choices fairly.", seconds: 99, file: "1-4-the-value-of-money-over-time" },
        ],
      },
      {
        title: "Estimate its value",
        lessons: [
          { id: "2.1", title: "Free cash flow and a discounted cash flow", goal: "Forecast the cash a company can release, and turn it into a value for the business and for its owners.", seconds: 120, file: "2-1-free-cash-flow-and-a-discounted-cash-flow" },
          { id: "2.2", title: "Discount rate and final value", goal: "Estimate the discount rate and the final value, and show how much they change the answer.", seconds: 108, file: "2-2-discount-rate-and-final-value" },
          { id: "2.3", title: "Compare with multiples", goal: "Use the prices of similar companies as a second check, and know what a multiple can't tell you.", seconds: 104, file: "2-3-compare-with-multiples" },
          { id: "2.4", title: "Give a range and write it up", goal: "Present a value as a range with its assumptions, test your own bias, and explain what you don't know.", seconds: 118, file: "2-4-give-a-range-and-write-it-up" },
        ],
      },
    ],
  },
  {
    slug: "ux-design-basics",
    title: "UX Design Basics",
    area: "Design",
    summary: "Learn how UX designers work: understand people, map a journey, design a task flow, apply usability principles and test.",
    level: "beginner",
    interests: ["design"],
    skills: ["UX Design", "User Experience", "User-Centered Design", "Information Architecture", "User Flows", "Usability"],
    status: "live",
    modules: [
      {
        title: "Understand",
        lessons: [
          { id: "1.1", title: "What UX design is", goal: "Explain what UX design is, how it differs from UI design, and judge if a screen is useful and usable.", seconds: 87, file: "1-1-what-ux-design-is" },
          { id: "1.2", title: "The design process", goal: "Name the five steps of the design process, say what each one produces, and know when to go back.", seconds: 102, file: "1-2-the-design-process" },
          { id: "1.3", title: "Learn about your users", goal: "Collect evidence about users, find the need behind a request, and write a persona from it.", seconds: 99, file: "1-3-learn-about-your-users" },
          { id: "1.4", title: "Map the journey and define the problem", goal: "Draw a journey map, find its lowest point, and turn it into a clear design question.", seconds: 100, file: "1-4-map-the-journey-and-define-the-problem" },
        ],
      },
      {
        title: "Design and test",
        lessons: [
          { id: "2.1", title: "Organise content and navigation", goal: "Group content the way users expect, choose clear labels, and design a simple menu.", seconds: 98, file: "2-1-organise-content-and-navigation" },
          { id: "2.2", title: "Design a task flow", goal: "Draw the steps and decisions in a task, remove steps that aren't needed, and plan what happens when things go wrong.", seconds: 98, file: "2-2-design-a-task-flow" },
          { id: "2.3", title: "Usability principles", goal: "Use five usability principles to find problems on a screen and improve it.", seconds: 98, file: "2-3-usability-principles" },
          { id: "2.4", title: "Test and improve", goal: "Run a quick usability test with five people, rate the findings, and choose the next change.", seconds: 96, file: "2-4-test-and-improve" },
        ],
      },
    ],
  },
  {
    slug: "ux-research-and-usability-testing",
    title: "UX Research and Usability Testing",
    area: "Design",
    summary: "Choose a method, plan and run interviews, surveys and usability tests, and report findings that a team acts on.",
    level: "intermediate",
    interests: ["design"],
    skills: ["UX Research", "User Research", "Usability Testing", "User Interviews", "Survey Design"],
    status: "live",
    modules: [
      {
        title: "Plan and learn",
        lessons: [
          { id: "1.1", title: "Choose the right method", goal: "Start with a question, and choose a research method that can answer it.", seconds: 101, file: "1-1-choose-the-right-method" },
          { id: "1.2", title: "Plan a study and recruit", goal: "Write a one-page research plan, and recruit suitable people with a fair screener.", seconds: 100, file: "1-2-plan-a-study-and-recruit" },
          { id: "1.3", title: "Consent and respectful research", goal: "Ask for clear consent, protect people's privacy, and know when to stop.", seconds: 102, file: "1-3-consent-and-respectful-research" },
          { id: "1.4", title: "Run an interview", goal: "Lead an interview with open questions, follow-ups, silence and accurate notes.", seconds: 99, file: "1-4-run-an-interview" },
        ],
      },
      {
        title: "Test and report",
        lessons: [
          { id: "2.1", title: "Surveys that give honest answers", goal: "Write neutral survey questions, use a balanced scale, and check who didn't answer.", seconds: 103, file: "2-1-surveys-that-give-honest-answers" },
          { id: "2.2", title: "Run a usability test", goal: "Write tasks without clues, and moderate a test without helping.", seconds: 94, file: "2-2-run-a-usability-test" },
          { id: "2.3", title: "Analyse what you saw", goal: "Group your observations, count people, and rate severity and confidence.", seconds: 107, file: "2-3-analyse-what-you-saw" },
          { id: "2.4", title: "Report findings people act on", goal: "Write a one-page report that links each finding to evidence, impact and a next step.", seconds: 101, file: "2-4-report-findings-people-act-on" },
        ],
      },
    ],
  },
  {
    slug: "ui-design-basics",
    title: "UI Design Basics",
    area: "Design",
    summary: "Design clear screens: hierarchy, layout, type, colour, buttons, forms and lists, shown on real-looking app screens.",
    level: "beginner",
    interests: ["design"],
    skills: ["UI Design", "User Interface Design", "Visual Design", "Typography", "Responsive Design"],
    status: "live",
    modules: [
      {
        title: "Visual foundations",
        lessons: [
          { id: "1.1", title: "Guide the eye", goal: "Use size, weight, colour and space to show people what matters first on a screen.", seconds: 101, file: "1-1-guide-the-eye" },
          { id: "1.2", title: "Layout, grid and spacing", goal: "Arrange a screen with columns, consistent spacing, clear groups and shared edges.", seconds: 98, file: "1-2-layout-grid-and-spacing" },
          { id: "1.3", title: "Typography", goal: "Set up a small type scale, and make text comfortable to read.", seconds: 97, file: "1-3-typography" },
          { id: "1.4", title: "Colour", goal: "Give each colour a role, check its contrast, and never rely on colour alone.", seconds: 104, file: "1-4-colour" },
        ],
      },
      {
        title: "Build the screen",
        lessons: [
          { id: "2.1", title: "Buttons and actions", goal: "Rank the actions on a screen, write clear labels, and design every button state.", seconds: 98, file: "2-1-buttons-and-actions" },
          { id: "2.2", title: "Forms", goal: "Design a form with clear labels, suitable inputs, sensible groups and helpful errors.", seconds: 98, file: "2-2-forms" },
          { id: "2.3", title: "Lists, cards, icons and images", goal: "Design lists that are easy to scan, clear icons and images, and useful empty, loading and error states.", seconds: 98, file: "2-3-lists-cards-icons-and-images" },
          { id: "2.4", title: "Responsive screens and a design review", goal: "Adapt a screen from phone to desktop, make targets easy to tap, and review it with a checklist.", seconds: 100, file: "2-4-responsive-screens-and-a-design-review" },
        ],
      },
    ],
  },
  {
    slug: "wireframes-and-prototypes",
    title: "Wireframes and Prototypes",
    area: "Design",
    summary: "Sketch ideas, wireframe every state, choose patterns, and build a clickable prototype that you can test.",
    level: "beginner",
    interests: ["design"],
    skills: ["Wireframing", "Prototyping", "Interaction Design", "UX Writing", "UX Design"],
    status: "live",
    modules: [
      {
        title: "Sketch and structure",
        lessons: [
          { id: "1.1", title: "Why wireframe", goal: "Choose the right level of fidelity for a question, and explain why early changes cost less.", seconds: 98, file: "1-1-why-wireframe" },
          { id: "1.2", title: "Sketch many ideas quickly", goal: "Sketch six ideas in ten minutes, score them against criteria, and combine the best parts.", seconds: 96, file: "1-2-sketch-many-ideas-quickly" },
          { id: "1.3", title: "From flow to wireframes", goal: "Turn a task flow into a screen list, rank the content, and draw a wireframe from it.", seconds: 100, file: "1-3-from-flow-to-wireframes" },
          { id: "1.4", title: "Wireframe every state", goal: "Draw the loading, empty, error, success and offline states, and test a layout with long content.", seconds: 99, file: "1-4-wireframe-every-state" },
        ],
      },
      {
        title: "Make it interactive",
        lessons: [
          { id: "2.1", title: "Common patterns", goal: "Choose between tabs, search and filter, list and detail, and steps, and say why the pattern fits.", seconds: 101, file: "2-1-common-patterns" },
          { id: "2.2", title: "Interaction and feedback", goal: "Describe an interaction as trigger, rule and feedback, and choose between undo and confirmation.", seconds: 106, file: "2-2-interaction-and-feedback" },
          { id: "2.3", title: "Build a clickable prototype", goal: "Plan and build a prototype of one task, with realistic content and honest labels.", seconds: 101, file: "2-3-build-a-clickable-prototype" },
          { id: "2.4", title: "Words on the screen, then test", goal: "Write clear buttons, errors and empty states, then walk through the prototype and log each change.", seconds: 100, file: "2-4-words-on-the-screen-then-test" },
        ],
      },
    ],
  },
  {
    slug: "accessible-design",
    title: "Accessible Design",
    area: "Design",
    summary: "Design for people with different abilities: contrast, structure, alt text, keyboard, touch, forms and accessibility checks with WCAG 2.2.",
    level: "intermediate",
    interests: ["design", "development"],
    skills: ["Accessibility", "Web Accessibility", "WCAG", "Inclusive Design", "UX Design"],
    status: "live",
    modules: [
      {
        title: "See, read and understand",
        lessons: [
          { id: "1.1", title: "Who accessibility helps", goal: "Explain who accessible design helps, and describe the principles and levels of WCAG 2.2.", seconds: 118, file: "1-1-who-accessibility-helps" },
          { id: "1.2", title: "Colour and contrast", goal: "Check text and interface parts against the WCAG 2.2 contrast minimums, and stop relying on colour alone.", seconds: 115, file: "1-2-colour-and-contrast" },
          { id: "1.3", title: "Text and structure", goal: "Plan headings, reading order, text that enlarges and clear wording for a screen.", seconds: 114, file: "1-3-text-and-structure" },
          { id: "1.4", title: "Images, video and sound", goal: "Write alternative text by purpose, and plan captions, transcripts and audio description.", seconds: 125, file: "1-4-images-video-and-sound" },
        ],
      },
      {
        title: "Operate and check",
        lessons: [
          { id: "2.1", title: "Keyboard and focus", goal: "Design a logical focus order, a visible focus indicator and dialogs that work from a keyboard.", seconds: 114, file: "2-1-keyboard-and-focus" },
          { id: "2.2", title: "Touch, time and movement", goal: "Size and space targets, replace drag-only actions, and give people control of time and motion.", seconds: 132, file: "2-2-touch-time-and-movement" },
          { id: "2.3", title: "Accessible forms and messages", goal: "Design labels, instructions, errors and status messages that everyone can notice and understand.", seconds: 116, file: "2-3-accessible-forms-and-messages" },
          { id: "2.4", title: "Test accessibility", goal: "Combine automated checks, manual passes and sessions with disabled people, then write a fix list.", seconds: 115, file: "2-4-test-accessibility" },
        ],
      },
    ],
  },
  {
    slug: "product-design-in-practice",
    title: "Product Design in Practice",
    area: "Design",
    summary: "Work as a product designer: frame the bet, decide between options, use a design system, hand over, measure and present your work.",
    level: "intermediate",
    interests: ["design", "management"],
    skills: ["Product Design", "Design Systems", "Design Thinking", "Design Handoff", "UX Design"],
    status: "live",
    modules: [
      {
        title: "Design with a team",
        lessons: [
          { id: "1.1", title: "What product designers do", goal: "Explain how a product designer balances a user need, a business goal and what can be built.", seconds: 101, file: "1-1-what-product-designers-do" },
          { id: "1.2", title: "Frame the bet", goal: "Write a short design brief and a bet, and test the riskiest assumption first.", seconds: 102, file: "1-2-frame-the-bet" },
          { id: "1.3", title: "Explore and decide", goal: "Compare options in a trade-off table, record the decision and run a useful design critique.", seconds: 99, file: "1-3-explore-and-decide" },
          { id: "1.4", title: "Design systems", goal: "Use tokens, components and variants, and decide when to add or change one.", seconds: 103, file: "1-4-design-systems" },
        ],
      },
      {
        title: "Deliver and show your work",
        lessons: [
          { id: "2.1", title: "Hand over to engineers", goal: "Give engineers the specs, states, edge cases, text and checks that they need.", seconds: 101, file: "2-1-hand-over-to-engineers" },
          { id: "2.2", title: "Measure a design", goal: "Measure task success, time and errors, read a funnel, and compare two designs fairly.", seconds: 107, file: "2-2-measure-a-design" },
          { id: "2.3", title: "Improve after launch", goal: "Sort feedback into themes, choose what to fix first, and manage design debt.", seconds: 108, file: "2-3-improve-after-launch" },
          { id: "2.4", title: "Portfolio and interviews", goal: "Write an honest case study, protect confidential work, and discuss a design in an interview.", seconds: 100, file: "2-4-portfolio-and-interviews" },
        ],
      },
    ],
  },
  ...WRITTEN_COURSES.map(listed),
];
