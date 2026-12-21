#![no_std]
//! # Proof of Impact — campaign vault
//!
//! One contract, many campaigns. A campaign escrows a token, streams donations
//! over time, and releases milestone tranches only when an auditor quorum
//! attests the NGO's evidence. Everything unreleased is refundable pro-rata
//! once the campaign fails, is cancelled, or hits its deadline.
//!
//! Invariants maintained by every mutating entry point:
//!   `deposited = released + refunded + locked` (locked >= 0)
//!   `sum(milestone.amount) = goal`, `deposited <= goal`
//!   `released` only grows through an auditor-quorum approval.

use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, BytesN, Env, Vec};

mod types;
use types::*;

#[cfg(test)]
mod test;

#[contract]
pub struct CampaignContract;

#[contractimpl]
impl CampaignContract {
    // ---------------------------------------------------------------- create

    /// Open a campaign. `milestones` must sum exactly to `goal` so that every
    /// stroop in escrow is allocated to a verifiable tranche.
    #[allow(clippy::too_many_arguments)]
    pub fn create_campaign(
        env: Env,
        ngo: Address,
        token: Address,
        goal: i128,
        deadline: u64,
        metadata_hash: BytesN<32>,
        milestones: Vec<MilestoneSpec>,
        auditors: Vec<Address>,
        quorum: u32,
        max_attempts: u32,
    ) -> Result<u64, Error> {
        ngo.require_auth();
        let now = env.ledger().timestamp();

        if goal <= 0 {
            return Err(Error::InvalidAmount);
        }
        if deadline <= now {
            return Err(Error::InvalidDeadline);
        }
        let m_count = milestones.len();
        if m_count == 0 || m_count > MAX_MILESTONES {
            return Err(Error::InvalidMilestones);
        }
        let a_count = auditors.len();
        if a_count == 0 || a_count > MAX_AUDITORS {
            return Err(Error::InvalidAuditors);
        }
        if quorum == 0 || quorum > a_count {
            return Err(Error::InvalidQuorum);
        }
        if max_attempts == 0 || max_attempts > MAX_ATTEMPTS {
            return Err(Error::InvalidMaxAttempts);
        }
        for i in 0..a_count {
            let a = auditors.get(i).unwrap();
            for j in (i + 1)..a_count {
                if auditors.get(j).unwrap() == a {
                    return Err(Error::DuplicateAuditor);
                }
            }
        }

        let mut ms: Vec<Milestone> = Vec::new(&env);
        let mut sum: i128 = 0;
        for i in 0..m_count {
            let spec = milestones.get(i).unwrap();
            if spec.amount <= 0 {
                return Err(Error::InvalidAmount);
            }
            sum = sum.checked_add(spec.amount).ok_or(Error::InvalidAmount)?;
            ms.push_back(Milestone {
                amount: spec.amount,
                requirement_hash: spec.requirement_hash,
                status: MilestoneStatus::Locked,
                attempts: 0,
                evidence_hash: None,
                note_hash: None,
                approvals: Vec::new(&env),
                rejections: Vec::new(&env),
                submitted_at: 0,
                released_at: 0,
            });
        }
        if sum != goal {
            return Err(Error::InvalidMilestones);
        }

        let id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::CampaignCount)
            .unwrap_or(0u64)
            .checked_add(1)
            .ok_or(Error::InvalidAmount)?;

        let campaign = Campaign {
            id,
            ngo: ngo.clone(),
            token: token.clone(),
            goal,
            deadline,
            metadata_hash: metadata_hash.clone(),
            status: CampaignStatus::Active,
            deposited: 0,
            released: 0,
            refunded: 0,
            verified_total: 0,
            one_time_total: 0,
            auditors: auditors.clone(),
            quorum,
            max_attempts,
            milestone_count: m_count,
            released_count: 0,
            donor_count: 0,
            created_at: now,
            refund_open_at: 0,
            refund_pool: 0,
            refund_weight: 0,
            refund_claimed: 0,
        };

        env.storage().instance().set(&DataKey::CampaignCount, &id);
        save_campaign(&env, &campaign);
        save_milestones(&env, id, &ms);
        bump_instance(&env);

        let mut st = load_stats(&env);
        st.campaigns = st.campaigns.checked_add(1).ok_or(Error::InvalidAmount)?;
        save_stats(&env, &st);

        env.events().publish(
            (symbol_short!("camp"), symbol_short!("created")),
            (id, ngo, goal, deadline, m_count),
        );
        Ok(id)
    }

    // --------------------------------------------------------------- donate

    /// One-time donation into escrow. Capped at the campaign goal.
    pub fn donate(env: Env, campaign_id: u64, donor: Address, amount: i128) -> Result<i128, Error> {
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        donor.require_auth();
        let now = env.ledger().timestamp();
        let mut c = load_campaign(&env, campaign_id)?;
        if c.status != CampaignStatus::Active {
            return Err(Error::CampaignNotActive);
        }
        if now >= c.deadline {
            return Err(Error::DeadlinePassed);
        }
        let new_deposited = c.deposited.checked_add(amount).ok_or(Error::InvalidAmount)?;
        if new_deposited > c.goal {
            return Err(Error::GoalExceeded);
        }

        let dkey = DataKey::Donor(campaign_id, donor.clone());
        let existing: Option<DonorRecord> = env.storage().persistent().get(&dkey);
        let mut rec = match existing.clone() {
            Some(r) => r,
            None => DonorRecord {
                one_time: 0,
                streams: Vec::new(&env),
                refund_claimed: false,
            },
        };
        if existing.is_none() {
            c.donor_count = c.donor_count.checked_add(1).ok_or(Error::InvalidAmount)?;
        }
        rec.one_time = rec.one_time.checked_add(amount).ok_or(Error::InvalidAmount)?;

        c.deposited = new_deposited;
        c.one_time_total = c.one_time_total.checked_add(amount).ok_or(Error::InvalidAmount)?;

        // effects before interaction
        env.storage().persistent().set(&dkey, &rec);
        bump_key(&env, &dkey);
        save_campaign(&env, &c);

        token::Client::new(&env, &c.token).transfer(
            &donor,
            &env.current_contract_address(),
            &amount,
        );

        let mut st = load_stats(&env);
        st.donated = st.donated.checked_add(amount).ok_or(Error::InvalidAmount)?;
        save_stats(&env, &st);

        env.events().publish(
            (symbol_short!("camp"), symbol_short!("donated")),
            (campaign_id, donor, amount, new_deposited),
        );
        Ok(new_deposited)
    }

    /// Stream donation: the donor deposits the full amount now; it vests
    /// linearly over `duration` seconds. Vested value can only leave escrow
    /// through an approved milestone, so money can never outrun verification.
    pub fn stream_donate(
        env: Env,
        campaign_id: u64,
        donor: Address,
        total: i128,
        duration: u64,
    ) -> Result<u64, Error> {
        if total <= 0 {
            return Err(Error::InvalidAmount);
        }
        if duration == 0 {
            return Err(Error::InvalidDuration);
        }
        donor.require_auth();
        let now = env.ledger().timestamp();
        let mut c = load_campaign(&env, campaign_id)?;
        if c.status != CampaignStatus::Active {
            return Err(Error::CampaignNotActive);
        }
        if now >= c.deadline {
            return Err(Error::DeadlinePassed);
        }
        // a stream that vests after the deadline can never be released
        if now.checked_add(duration).ok_or(Error::InvalidDuration)? > c.deadline {
            return Err(Error::InvalidDuration);
        }
        let new_deposited = c.deposited.checked_add(total).ok_or(Error::InvalidAmount)?;
        if new_deposited > c.goal {
            return Err(Error::GoalExceeded);
        }

        let mut streams: Vec<Stream> = env
            .storage()
            .persistent()
            .get(&DataKey::Streams(campaign_id))
            .unwrap_or(Vec::new(&env));
        if streams.len() >= MAX_STREAMS {
            return Err(Error::TooManyStreams);
        }
        let stream_id = streams.len() as u64;
        streams.push_back(Stream {
            donor: donor.clone(),
            total,
            start: now,
            duration,
        });

        let dkey = DataKey::Donor(campaign_id, donor.clone());
        let existing: Option<DonorRecord> = env.storage().persistent().get(&dkey);
        let mut rec = match existing.clone() {
            Some(r) => r,
            None => DonorRecord {
                one_time: 0,
                streams: Vec::new(&env),
                refund_claimed: false,
            },
        };
        if existing.is_none() {
            c.donor_count = c.donor_count.checked_add(1).ok_or(Error::InvalidAmount)?;
        }
        rec.streams.push_back(stream_id);

        c.deposited = new_deposited;

        env.storage().persistent().set(&dkey, &rec);
        bump_key(&env, &dkey);
        env.storage().persistent().set(&DataKey::Streams(campaign_id), &streams);
        bump_key(&env, &DataKey::Streams(campaign_id));
        save_campaign(&env, &c);

        token::Client::new(&env, &c.token).transfer(
            &donor,
            &env.current_contract_address(),
            &total,
        );

        let mut st = load_stats(&env);
        st.donated = st.donated.checked_add(total).ok_or(Error::InvalidAmount)?;
        save_stats(&env, &st);

        env.events().publish(
            (symbol_short!("camp"), symbol_short!("stream")),
            (campaign_id, donor, stream_id, total, duration),
        );
        Ok(stream_id)
    }

    // ------------------------------------------------------------- evidence

    /// NGO submits (or resubmits) evidence for the next milestone in order.
    pub fn submit_evidence(
        env: Env,
        campaign_id: u64,
        milestone_id: u32,
        ngo: Address,
        evidence_hash: BytesN<32>,
        note_hash: BytesN<32>,
    ) -> Result<(), Error> {
        ngo.require_auth();
        let now = env.ledger().timestamp();
        let mut c = load_campaign(&env, campaign_id)?;
        if c.status != CampaignStatus::Active {
            return Err(Error::CampaignNotActive);
        }
        if now >= c.deadline {
            return Err(Error::DeadlinePassed);
        }
        if c.ngo != ngo {
            return Err(Error::NotNgo);
        }
        if milestone_id >= c.milestone_count {
            return Err(Error::InvalidMilestone);
        }

        let mut ms = load_milestones(&env, campaign_id);
        // strict ordering: everything before this milestone must be paid out
        for i in 0..milestone_id {
            let prev = ms.get(i).unwrap();
            if prev.status != MilestoneStatus::Released {
                return Err(Error::OutOfOrder);
            }
        }
        let mut m = ms.get(milestone_id).unwrap();
        if m.status != MilestoneStatus::Locked && m.status != MilestoneStatus::Rejected {
            return Err(Error::MilestoneNotSubmittable);
        }
        if m.attempts >= c.max_attempts {
            return Err(Error::MilestoneNotSubmittable);
        }

        m.attempts = m.attempts.checked_add(1).ok_or(Error::InvalidAmount)?;
        m.status = MilestoneStatus::Pending;
        m.evidence_hash = Some(evidence_hash.clone());
        m.note_hash = Some(note_hash.clone());
        m.approvals = Vec::new(&env);
        m.rejections = Vec::new(&env);
        m.submitted_at = now;
        ms.set(milestone_id, m.clone());
        save_milestones(&env, campaign_id, &ms);

        let mut st = load_stats(&env);
        st.evidence_submissions = st
            .evidence_submissions
            .checked_add(1)
            .ok_or(Error::InvalidAmount)?;
        save_stats(&env, &st);

        env.events().publish(
            (symbol_short!("camp"), symbol_short!("evidence")),
            (campaign_id, milestone_id, m.attempts, evidence_hash, note_hash),
        );
        Ok(())
    }

    /// Auditor attests a pending milestone. On approval quorum the tranche is
    /// released (or marked `Approved` if funds have not vested yet). On
    /// rejection quorum the milestone returns to the NGO, or fails the campaign
    /// once `max_attempts` is reached.
    pub fn attest(
        env: Env,
        campaign_id: u64,
        milestone_id: u32,
        auditor: Address,
        approve: bool,
        reason_hash: BytesN<32>,
    ) -> Result<MilestoneStatus, Error> {
        auditor.require_auth();
        let now = env.ledger().timestamp();
        let mut c = load_campaign(&env, campaign_id)?;
        if c.status != CampaignStatus::Active {
            return Err(Error::CampaignNotActive);
        }
        if !vec_has_addr(&c.auditors, &auditor) {
            return Err(Error::NotAuditor);
        }
        if milestone_id >= c.milestone_count {
            return Err(Error::InvalidMilestone);
        }
        let mut ms = load_milestones(&env, campaign_id);
        let mut m = ms.get(milestone_id).unwrap();
        if m.status != MilestoneStatus::Pending {
            return Err(Error::MilestoneNotPending);
        }
        if vec_has_addr(&m.approvals, &auditor) || vec_has_addr(&m.rejections, &auditor) {
            return Err(Error::AlreadyAttested);
        }

        if approve {
            m.approvals.push_back(auditor.clone());
        } else {
            m.rejections.push_back(auditor.clone());
        }

        let mut st = load_stats(&env);
        st.attestations = st.attestations.checked_add(1).ok_or(Error::InvalidAmount)?;
        save_stats(&env, &st);

        let mut released_now = false;
        if approve && m.approvals.len() >= c.quorum {
            m.status = MilestoneStatus::Approved;
            c.verified_total = c
                .verified_total
                .checked_add(m.amount)
                .ok_or(Error::InvalidAmount)?;
            env.events().publish(
                (symbol_short!("camp"), symbol_short!("approved")),
                (campaign_id, milestone_id, m.amount, m.approvals.len()),
            );
            // quorum reached: try to pay immediately, keep Approved if funds
            // have not vested yet (anyone can poke `release` later)
            released_now = try_release(&env, &mut c, &mut m, milestone_id, now)?;
        } else if !approve && m.rejections.len() >= c.quorum {
            if m.attempts >= c.max_attempts {
                m.status = MilestoneStatus::Failed;
                open_refunds(&env, &mut c, CampaignStatus::Failed, now)?;
                env.events().publish(
                    (symbol_short!("camp"), symbol_short!("failed")),
                    (campaign_id, milestone_id, m.attempts),
                );
            } else {
                m.status = MilestoneStatus::Rejected;
                env.events().publish(
                    (symbol_short!("camp"), symbol_short!("rejected")),
                    (campaign_id, milestone_id, m.attempts, m.rejections.len()),
                );
            }
        }

        ms.set(milestone_id, m.clone());
        save_milestones(&env, campaign_id, &ms);
        save_campaign(&env, &c);

        env.events().publish(
            (symbol_short!("camp"), symbol_short!("attest")),
            (
                campaign_id,
                milestone_id,
                auditor,
                approve,
                reason_hash,
                released_now,
            ),
        );
        Ok(m.status)
    }

    /// Permissionless: pay an already-approved milestone whose tranche has now
    /// vested. Safe to call by anyone — funds only ever go to the NGO.
    pub fn release(env: Env, campaign_id: u64, milestone_id: u32) -> Result<bool, Error> {
        let now = env.ledger().timestamp();
        let mut c = load_campaign(&env, campaign_id)?;
        if c.status != CampaignStatus::Active {
            return Err(Error::CampaignNotActive);
        }
        if milestone_id >= c.milestone_count {
            return Err(Error::InvalidMilestone);
        }
        let mut ms = load_milestones(&env, campaign_id);
        let mut m = ms.get(milestone_id).unwrap();
        if m.status == MilestoneStatus::Released {
            return Err(Error::AlreadyReleased);
        }
        if m.status != MilestoneStatus::Approved {
            return Err(Error::MilestoneNotApproved);
        }
        let paid = try_release(&env, &mut c, &mut m, milestone_id, now)?;
        if !paid {
            return Err(Error::InsufficientAvailable);
        }
        ms.set(milestone_id, m);
        save_milestones(&env, campaign_id, &ms);
        save_campaign(&env, &c);
        Ok(true)
    }

    // ------------------------------------------------------- refunds / exits

    /// NGO aborts before any money has been released. Donors can then claim.
    pub fn cancel_campaign(env: Env, campaign_id: u64, ngo: Address) -> Result<(), Error> {
        ngo.require_auth();
        let now = env.ledger().timestamp();
        let mut c = load_campaign(&env, campaign_id)?;
        if c.ngo != ngo {
            return Err(Error::NotNgo);
        }
        if c.status != CampaignStatus::Active {
            return Err(Error::CampaignNotActive);
        }
        if c.released > 0 {
            return Err(Error::ReleasedAlreadyStarted);
        }
        open_refunds(&env, &mut c, CampaignStatus::Cancelled, now)?;
        save_campaign(&env, &c);
        env.events().publish(
            (symbol_short!("camp"), symbol_short!("cancel")),
            (campaign_id, c.refund_pool),
        );
        Ok(())
    }

    /// Permissionless once the deadline has passed: unreleased money is no
    /// longer earnable and becomes refundable.
    pub fn mark_expired(env: Env, campaign_id: u64) -> Result<(), Error> {
        let now = env.ledger().timestamp();
        let mut c = load_campaign(&env, campaign_id)?;
        if c.status != CampaignStatus::Active {
            return Err(Error::CampaignNotActive);
        }
        if now < c.deadline {
            return Err(Error::CampaignNotExpired);
        }
        open_refunds(&env, &mut c, CampaignStatus::Expired, now)?;
        save_campaign(&env, &c);
        env.events().publish(
            (symbol_short!("camp"), symbol_short!("expired")),
            (campaign_id, c.refund_pool),
        );
        Ok(())
    }

    /// Pull-based pro-rata refund. Unvested stream remainder returns 1:1;
    /// everything else splits by `one_time + vested` weight.
    pub fn claim_refund(env: Env, campaign_id: u64, donor: Address) -> Result<i128, Error> {
        donor.require_auth();
        let now = env.ledger().timestamp();
        let mut c = load_campaign(&env, campaign_id)?;
        match c.status {
            CampaignStatus::Failed | CampaignStatus::Cancelled | CampaignStatus::Expired => {}
            _ => return Err(Error::RefundsNotOpen),
        }
        let dkey = DataKey::Donor(campaign_id, donor.clone());
        let mut rec: DonorRecord = env
            .storage()
            .persistent()
            .get(&dkey)
            .ok_or(Error::NothingToClaim)?;
        if rec.refund_claimed {
            return Err(Error::AlreadyClaimed);
        }
        let open_at = c.refund_open_at;
        let streams: Vec<Stream> = env
            .storage()
            .persistent()
            .get(&DataKey::Streams(campaign_id))
            .unwrap_or(Vec::new(&env));

        let mut unvested: i128 = 0;
        let mut vested: i128 = 0;
        for i in 0..rec.streams.len() {
            let sid = rec.streams.get(i).unwrap();
            if sid < streams.len() as u64 {
                let s = streams.get(sid as u32).unwrap();
                let v = vested_at(&s, open_at);
                vested = vested.checked_add(v).ok_or(Error::InvalidAmount)?;
                unvested = unvested
                    .checked_add(s.total.checked_sub(v).ok_or(Error::InvalidAmount)?)
                    .ok_or(Error::InvalidAmount)?;
            }
        }
        let weight = rec.one_time.checked_add(vested).ok_or(Error::InvalidAmount)?;

        let mut payout = unvested;
        if c.refund_weight > 0 && weight > 0 {
            let share = c
                .refund_pool
                .checked_mul(weight)
                .ok_or(Error::InvalidAmount)?
                / c.refund_weight;
            payout = payout.checked_add(share).ok_or(Error::InvalidAmount)?;
        }

        // never pay more than what is actually left in escrow for this campaign
        let remaining = c
            .deposited
            .checked_sub(c.released)
            .and_then(|v| v.checked_sub(c.refunded))
            .ok_or(Error::InvalidAmount)?;
        if payout > remaining {
            payout = remaining;
        }
        if payout < 0 {
            return Err(Error::InvalidAmount);
        }

        rec.refund_claimed = true;
        env.storage().persistent().set(&dkey, &rec);
        bump_key(&env, &dkey);

        c.refunded = c.refunded.checked_add(payout).ok_or(Error::InvalidAmount)?;
        c.refund_claimed = c
            .refund_claimed
            .checked_add(payout)
            .ok_or(Error::InvalidAmount)?;
        save_campaign(&env, &c);

        if payout > 0 {
            token::Client::new(&env, &c.token).transfer(
                &env.current_contract_address(),
                &donor,
                &payout,
            );
        }

        let mut st = load_stats(&env);
        st.refunded = st.refunded.checked_add(payout).ok_or(Error::InvalidAmount)?;
        save_stats(&env, &st);

        env.events().publish(
            (symbol_short!("camp"), symbol_short!("refund")),
            (campaign_id, donor, payout, unvested),
        );
        let _ = now;
        Ok(payout)
    }

    // ----------------------------------------------------------------- views

    pub fn get_campaign(env: Env, campaign_id: u64) -> Result<Campaign, Error> {
        load_campaign(&env, campaign_id)
    }

    pub fn get_milestones(env: Env, campaign_id: u64) -> Result<Vec<Milestone>, Error> {
        let _ = load_campaign(&env, campaign_id)?;
        Ok(load_milestones(&env, campaign_id))
    }

    pub fn get_streams(env: Env, campaign_id: u64) -> Vec<Stream> {
        env.storage()
            .persistent()
            .get(&DataKey::Streams(campaign_id))
            .unwrap_or(Vec::new(&env))
    }

    pub fn get_donor(env: Env, campaign_id: u64, donor: Address) -> Option<DonorRecord> {
        env.storage().persistent().get(&DataKey::Donor(campaign_id, donor))
    }

    /// Total value that has vested so far across all streams.
    pub fn vested(env: Env, campaign_id: u64) -> i128 {
        let now = env.ledger().timestamp();
        let streams: Vec<Stream> = env
            .storage()
            .persistent()
            .get(&DataKey::Streams(campaign_id))
            .unwrap_or(Vec::new(&env));
        let mut total: i128 = 0;
        for i in 0..streams.len() {
            total += vested_at(&streams.get(i).unwrap(), now);
        }
        total
    }

    /// Value the NGO could receive right now if a milestone were approved.
    /// = deposits - released - refunded - unvested streams
    pub fn available(env: Env, campaign_id: u64) -> Result<i128, Error> {
        let c = load_campaign(&env, campaign_id)?;
        let now = env.ledger().timestamp();
        Ok(available_of(&env, &c, now))
    }

    pub fn campaign_count(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::CampaignCount)
            .unwrap_or(0u64)
    }

    pub fn list_campaigns(env: Env) -> Vec<u64> {
        let n = Self::campaign_count(env.clone());
        let mut out: Vec<u64> = Vec::new(&env);
        for i in 1..=n {
            out.push_back(i);
        }
        out
    }

    pub fn stats(env: Env) -> GlobalStats {
        load_stats(&env)
    }

    /// Auditors of a campaign, exposed for the auditor console.
    pub fn auditors(env: Env, campaign_id: u64) -> Result<Vec<Address>, Error> {
        Ok(load_campaign(&env, campaign_id)?.auditors)
    }
}

// ---------------------------------------------------------------------------
// internals
// ---------------------------------------------------------------------------

fn vested_at(s: &Stream, now: u64) -> i128 {
    if now <= s.start {
        return 0;
    }
    let elapsed = now - s.start;
    if elapsed >= s.duration {
        return s.total;
    }
    // total <= 1e18, elapsed <= 1e9  => product fits in i128
    (s.total * elapsed as i128) / s.duration as i128
}

fn available_of(env: &Env, c: &Campaign, now: u64) -> i128 {
    let streams: Vec<Stream> = env
        .storage()
        .persistent()
        .get(&DataKey::Streams(c.id))
        .unwrap_or(Vec::new(env));
    let mut unvested: i128 = 0;
    for i in 0..streams.len() {
        let s = streams.get(i).unwrap();
        unvested += s.total - vested_at(&s, now);
    }
    c.deposited - c.released - c.refunded - unvested
}

fn try_release(
    env: &Env,
    c: &mut Campaign,
    m: &mut Milestone,
    milestone_id: u32,
    now: u64,
) -> Result<bool, Error> {
    let available = available_of(env, c, now);
    if available < m.amount {
        return Ok(false);
    }
    // effects first
    m.status = MilestoneStatus::Released;
    m.released_at = now;
    c.released = c.released.checked_add(m.amount).ok_or(Error::InvalidAmount)?;
    c.released_count = c.released_count.checked_add(1).ok_or(Error::InvalidAmount)?;

    let mut st = load_stats(env);
    st.released = st.released.checked_add(m.amount).ok_or(Error::InvalidAmount)?;
    st.releases = st.releases.checked_add(1).ok_or(Error::InvalidAmount)?;
    save_stats(env, &st);

    // interaction last
    token::Client::new(env, &c.token).transfer(
        &env.current_contract_address(),
        &c.ngo,
        &m.amount,
    );

    env.events().publish(
        (symbol_short!("camp"), symbol_short!("release")),
        (c.id, milestone_id, m.amount, c.released),
    );

    if c.released_count == c.milestone_count {
        c.status = CampaignStatus::Completed;
        env.events().publish(
            (symbol_short!("camp"), symbol_short!("complete")),
            (c.id, c.released),
        );
    }
    Ok(true)
}

fn open_refunds(
    env: &Env,
    c: &mut Campaign,
    status: CampaignStatus,
    now: u64,
) -> Result<(), Error> {
    let streams: Vec<Stream> = env
        .storage()
        .persistent()
        .get(&DataKey::Streams(c.id))
        .unwrap_or(Vec::new(env));
    let mut unvested: i128 = 0;
    let mut vested: i128 = 0;
    for i in 0..streams.len() {
        let s = streams.get(i).unwrap();
        let v = vested_at(&s, now);
        vested = vested.checked_add(v).ok_or(Error::InvalidAmount)?;
        unvested = unvested
            .checked_add(s.total.checked_sub(v).ok_or(Error::InvalidAmount)?)
            .ok_or(Error::InvalidAmount)?;
    }
    let balance = c
        .deposited
        .checked_sub(c.released)
        .and_then(|v| v.checked_sub(c.refunded))
        .ok_or(Error::InvalidAmount)?;
    c.refund_open_at = now;
    c.refund_pool = balance.checked_sub(unvested).ok_or(Error::InvalidAmount)?;
    c.refund_weight = c
        .one_time_total
        .checked_add(vested)
        .ok_or(Error::InvalidAmount)?;
    c.status = status;
    Ok(())
}

fn vec_has_addr(v: &Vec<Address>, a: &Address) -> bool {
    for i in 0..v.len() {
        if v.get(i).unwrap() == *a {
            return true;
        }
    }
    false
}

fn load_campaign(env: &Env, id: u64) -> Result<Campaign, Error> {
    let key = DataKey::Campaign(id);
    let c: Campaign = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::CampaignNotFound)?;
    bump_key(env, &key);
    Ok(c)
}

fn save_campaign(env: &Env, c: &Campaign) {
    let key = DataKey::Campaign(c.id);
    env.storage().persistent().set(&key, c);
    bump_key(env, &key);
}

fn load_milestones(env: &Env, id: u64) -> Vec<Milestone> {
    env.storage()
        .persistent()
        .get(&DataKey::Milestones(id))
        .unwrap_or(Vec::new(env))
}

fn save_milestones(env: &Env, id: u64, ms: &Vec<Milestone>) {
    let key = DataKey::Milestones(id);
    env.storage().persistent().set(&key, ms);
    bump_key(env, &key);
}

fn load_stats(env: &Env) -> GlobalStats {
    env.storage()
        .instance()
        .get(&DataKey::Stats)
        .unwrap_or(GlobalStats {
            campaigns: 0,
            donated: 0,
            released: 0,
            refunded: 0,
            evidence_submissions: 0,
            attestations: 0,
            releases: 0,
        })
}

fn save_stats(env: &Env, st: &GlobalStats) {
    env.storage().instance().set(&DataKey::Stats, st);
    bump_instance(env);
}

fn bump_key(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, BUMP_THRESHOLD, BUMP_AMOUNT);
}

fn bump_instance(env: &Env) {
    env.storage().instance().extend_ttl(BUMP_THRESHOLD, BUMP_AMOUNT);
}
