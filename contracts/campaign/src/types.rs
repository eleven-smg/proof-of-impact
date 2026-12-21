use soroban_sdk::{contracterror, contracttype, Address, BytesN, Vec};

/// ~1 day of ledgers (5s close time)
pub const BUMP_THRESHOLD: u32 = 17_280;
/// ~30 days of ledgers
pub const BUMP_AMOUNT: u32 = 518_400;

pub const MAX_MILESTONES: u32 = 12;
pub const MAX_AUDITORS: u32 = 7;
pub const MAX_ATTEMPTS: u32 = 10;
pub const MAX_STREAMS: u32 = 200;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum CampaignStatus {
    Active,
    Completed,
    Failed,
    Cancelled,
    Expired,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum MilestoneStatus {
    /// Not yet submitted; funds locked.
    Locked,
    /// Evidence submitted, waiting for auditor quorum.
    Pending,
    /// Quorum rejected; NGO may resubmit.
    Rejected,
    /// Quorum approved but funds not yet vested/available.
    Approved,
    /// Quorum approved and tranche paid to the NGO.
    Released,
    /// Too many failed attempts; campaign failed, donors can claim refunds.
    Failed,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MilestoneSpec {
    pub amount: i128,
    pub requirement_hash: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Milestone {
    pub amount: i128,
    pub requirement_hash: BytesN<32>,
    pub status: MilestoneStatus,
    pub attempts: u32,
    pub evidence_hash: Option<BytesN<32>>,
    pub note_hash: Option<BytesN<32>>,
    pub approvals: Vec<Address>,
    pub rejections: Vec<Address>,
    pub submitted_at: u64,
    pub released_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Stream {
    pub donor: Address,
    pub total: i128,
    pub start: u64,
    pub duration: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DonorRecord {
    pub one_time: i128,
    pub streams: Vec<u64>,
    pub refund_claimed: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Campaign {
    pub id: u64,
    pub ngo: Address,
    pub token: Address,
    pub goal: i128,
    pub deadline: u64,
    pub metadata_hash: BytesN<32>,
    pub status: CampaignStatus,
    /// Tokens ever moved into escrow for this campaign.
    pub deposited: i128,
    /// Tokens paid to the NGO against verified milestones.
    pub released: i128,
    /// Tokens returned to donors.
    pub refunded: i128,
    /// Sum of approved milestone amounts.
    pub verified_total: i128,
    /// Sum of one-time donations (streams tracked separately).
    pub one_time_total: i128,
    pub auditors: Vec<Address>,
    pub quorum: u32,
    pub max_attempts: u32,
    pub milestone_count: u32,
    pub released_count: u32,
    pub donor_count: u32,
    pub created_at: u64,
    // ---- refund snapshot (filled when refunds open) ----
    pub refund_open_at: u64,
    pub refund_pool: i128,
    pub refund_weight: i128,
    pub refund_claimed: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GlobalStats {
    pub campaigns: u64,
    pub donated: i128,
    pub released: i128,
    pub refunded: i128,
    pub evidence_submissions: u64,
    pub attestations: u64,
    pub releases: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    CampaignCount,
    Stats,
    Campaign(u64),
    Milestones(u64),
    Streams(u64),
    Donor(u64, Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    InvalidAmount = 1,
    InvalidDeadline = 2,
    InvalidQuorum = 3,
    InvalidMilestones = 4,
    InvalidAuditors = 5,
    InvalidMaxAttempts = 6,
    CampaignNotFound = 7,
    CampaignNotActive = 8,
    NotNgo = 9,
    NotAuditor = 10,
    InvalidMilestone = 11,
    MilestoneNotSubmittable = 12,
    MilestoneNotPending = 13,
    AlreadyAttested = 14,
    OutOfOrder = 15,
    InsufficientAvailable = 16,
    DeadlinePassed = 17,
    RefundsNotOpen = 18,
    AlreadyClaimed = 19,
    GoalExceeded = 20,
    MilestoneNotApproved = 21,
    AlreadyReleased = 22,
    TooManyStreams = 23,
    InvalidDuration = 24,
    ReleasedAlreadyStarted = 25,
    NotCompleted = 26,
    CampaignNotExpired = 27,
    DuplicateAuditor = 28,
    NothingToClaim = 29,
}
