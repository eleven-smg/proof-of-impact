#![cfg(test)]

use crate::types::*;
use crate::{CampaignContract, CampaignContractClient};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token, Address, BytesN, Env, Vec,
};

const U: i128 = 10_000_000; // 1 "USDC" with 7 decimals

fn amt(n: i128) -> i128 {
    n * U
}

fn h(seed: u8) -> BytesN<32> {
    BytesN::from_array(&Env::default(), &[seed; 32])
}

fn h32(env: &Env, seed: u8) -> BytesN<32> {
    BytesN::from_array(env, &[seed; 32])
}

struct World {
    env: Env,
    client: CampaignContractClient<'static>,
    /// The registered campaign contract's own address. The test harness runs
    /// in host context, so `env.current_contract_address()` is NOT available
    /// here — store the address from `env.register` instead.
    campaign: Address,
    token: token::Client<'static>,
    token_admin: token::StellarAssetClient<'static>,
    token_id: Address,
    ngo: Address,
    donor: Address,
    donor2: Address,
    a1: Address,
    a2: Address,
    a3: Address,
    t0: u64,
}

fn setup() -> World {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(CampaignContract, ());
    let client = CampaignContractClient::new(&env, &contract_id);

    let token_admin_addr = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(token_admin_addr);
    let token_id = sac.address();
    let token = token::Client::new(&env, &token_id);
    let token_admin = token::StellarAssetClient::new(&env, &token_id);

    env.ledger().with_mut(|l| l.timestamp = 1_000_000);
    let t0 = env.ledger().timestamp();

    let ngo = Address::generate(&env);
    let donor = Address::generate(&env);
    let donor2 = Address::generate(&env);
    let a1 = Address::generate(&env);
    let a2 = Address::generate(&env);
    let a3 = Address::generate(&env);

    World {
        env,
        client,
        campaign: contract_id,
        token,
        token_admin,
        token_id,
        ngo,
        donor,
        donor2,
        a1,
        a2,
        a3,
        t0,
    }
}

fn set_time(w: &World, t: u64) {
    w.env.ledger().with_mut(|l| l.timestamp = t);
}

impl World {
    fn auditors(&self) -> Vec<Address> {
        let mut v = Vec::new(&self.env);
        v.push_back(self.a1.clone());
        v.push_back(self.a2.clone());
        v.push_back(self.a3.clone());
        v
    }

    fn milestone_specs(&self, amounts: &[i128]) -> Vec<MilestoneSpec> {
        let mut v = Vec::new(&self.env);
        for (i, a) in amounts.iter().enumerate() {
            v.push_back(MilestoneSpec {
                amount: *a,
                requirement_hash: h32(&self.env, (i + 1) as u8),
            });
        }
        v
    }

    fn create(&self, amounts: &[i128], quorum: u32, max_attempts: u32) -> u64 {
        let goal: i128 = amounts.iter().sum();
        self.client.create_campaign(
            &self.ngo,
            &self.token_id,
            &goal,
            &(self.t0 + 30 * 86_400),
            &h32(&self.env, 99),
            &self.milestone_specs(amounts),
            &self.auditors(),
            &quorum,
            &max_attempts,
        )
    }

    fn fund(&self, who: &Address, amount: i128) {
        self.token_admin.mint(who, &amount);
    }

    fn bal(&self, who: &Address) -> i128 {
        self.token.balance(who)
    }

    fn escrow(&self) -> i128 {
        self.token.balance(&self.campaign)
    }

    fn ms(&self, id: &u64, idx: u32) -> Milestone {
        self.client.get_milestones(id).get(idx).unwrap()
    }

    fn submit(&self, id: &u64, idx: u32) {
        self.client
            .submit_evidence(id, &idx, &self.ngo, &h32(&self.env, 10), &h32(&self.env, 11));
    }

    fn approve_both(&self, id: &u64, idx: u32) {
        self.client.attest(id, &idx, &self.a1, &true, &h32(&self.env, 20));
        self.client.attest(id, &idx, &self.a2, &true, &h32(&self.env, 21));
    }
}

// ---------------------------------------------------------------- creation

#[test]
fn create_campaign_records_state() {
    let w = setup();
    let id = w.create(&[amt(40), amt(40), amt(20)], 2, 3);
    assert_eq!(id, 1);
    let c = w.client.get_campaign(&id);
    assert_eq!(c.status, CampaignStatus::Active);
    assert_eq!(c.goal, amt(100));
    assert_eq!(c.milestone_count, 3);
    assert_eq!(c.quorum, 2);
    assert_eq!(c.deposited, 0);
    assert_eq!(c.ngo, w.ngo);
    let ms = w.client.get_milestones(&id);
    assert_eq!(ms.len(), 3);
    assert_eq!(ms.get(0).unwrap().status, MilestoneStatus::Locked);
    assert_eq!(w.client.campaign_count(), 1);
    assert_eq!(w.client.stats().campaigns, 1);
}

#[test]
fn create_rejects_zero_goal() {
    let w = setup();
    let res = w.client.try_create_campaign(
        &w.ngo,
        &w.token_id,
        &0,
        &(w.t0 + 1000),
        &h32(&w.env, 1),
        &w.milestone_specs(&[0]),
        &w.auditors(),
        &2,
        &3,
    );
    assert_eq!(res, Err(Ok(Error::InvalidAmount)));
}

#[test]
fn create_rejects_past_deadline() {
    let w = setup();
    let res = w.client.try_create_campaign(
        &w.ngo,
        &w.token_id,
        &amt(10),
        &(w.t0 - 1),
        &h32(&w.env, 1),
        &w.milestone_specs(&[amt(10)]),
        &w.auditors(),
        &2,
        &3,
    );
    assert_eq!(res, Err(Ok(Error::InvalidDeadline)));
}

#[test]
fn create_rejects_milestone_sum_mismatch() {
    let w = setup();
    let res = w.client.try_create_campaign(
        &w.ngo,
        &w.token_id,
        &amt(100),
        &(w.t0 + 1000),
        &h32(&w.env, 1),
        &w.milestone_specs(&[amt(40), amt(40)]),
        &w.auditors(),
        &2,
        &3,
    );
    assert_eq!(res, Err(Ok(Error::InvalidMilestones)));
}

#[test]
fn create_rejects_bad_quorum() {
    let w = setup();
    for q in [0u32, 4u32] {
        let res = w.client.try_create_campaign(
            &w.ngo,
            &w.token_id,
            &amt(10),
            &(w.t0 + 1000),
            &h32(&w.env, 1),
            &w.milestone_specs(&[amt(10)]),
            &w.auditors(),
            &q,
            &3,
        );
        assert_eq!(res, Err(Ok(Error::InvalidQuorum)));
    }
}

#[test]
fn create_rejects_duplicate_auditors() {
    let w = setup();
    let mut v = Vec::new(&w.env);
    v.push_back(w.a1.clone());
    v.push_back(w.a1.clone());
    let res = w.client.try_create_campaign(
        &w.ngo,
        &w.token_id,
        &amt(10),
        &(w.t0 + 1000),
        &h32(&w.env, 1),
        &w.milestone_specs(&[amt(10)]),
        &v,
        &2,
        &3,
    );
    assert_eq!(res, Err(Ok(Error::DuplicateAuditor)));
}

#[test]
fn create_requires_ngo_auth() {
    let w = setup();
    w.env.set_auths(&[]);
    let res = w.client.try_create_campaign(
        &w.ngo,
        &w.token_id,
        &amt(10),
        &(w.t0 + 1000),
        &h32(&w.env, 1),
        &w.milestone_specs(&[amt(10)]),
        &w.auditors(),
        &2,
        &3,
    );
    assert!(res.is_err());
}

// ---------------------------------------------------------------- donations

#[test]
fn donate_moves_funds_into_escrow() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(50));
    let deposited = w.client.donate(&id, &w.donor, &amt(50));
    assert_eq!(deposited, amt(50));
    assert_eq!(w.bal(&w.donor), 0);
    assert_eq!(w.escrow(), amt(50));
    let c = w.client.get_campaign(&id);
    assert_eq!(c.deposited, amt(50));
    assert_eq!(c.one_time_total, amt(50));
    assert_eq!(c.donor_count, 1);
    let rec = w.client.get_donor(&id, &w.donor).unwrap();
    assert_eq!(rec.one_time, amt(50));
    assert_eq!(w.client.stats().donated, amt(50));
}

#[test]
fn donate_twice_accumulates_and_counts_one_donor() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(50));
    w.client.donate(&id, &w.donor, &amt(20));
    w.client.donate(&id, &w.donor, &amt(30));
    let c = w.client.get_campaign(&id);
    assert_eq!(c.deposited, amt(50));
    assert_eq!(c.donor_count, 1);
}

#[test]
fn donate_cannot_exceed_goal() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(120));
    let res = w.client.try_donate(&id, &w.donor, &amt(101));
    assert_eq!(res, Err(Ok(Error::GoalExceeded)));
}

#[test]
fn donate_after_deadline_fails() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(10));
    set_time(&w, w.t0 + 30 * 86_400 + 1);
    let res = w.client.try_donate(&id, &w.donor, &amt(10));
    assert_eq!(res, Err(Ok(Error::DeadlinePassed)));
}

#[test]
fn donate_requires_donor_auth() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(10));
    w.env.set_auths(&[]);
    assert!(w.client.try_donate(&id, &w.donor, &amt(10)).is_err());
}

#[test]
fn donate_zero_rejected() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    assert_eq!(
        w.client.try_donate(&id, &w.donor, &0),
        Err(Ok(Error::InvalidAmount))
    );
}

// ------------------------------------------------------------- milestones

#[test]
fn submit_requires_ngo() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    let impostor = Address::generate(&w.env);
    let res = w
        .client
        .try_submit_evidence(&id, &0, &impostor, &h32(&w.env, 1), &h32(&w.env, 2));
    assert_eq!(res, Err(Ok(Error::NotNgo)));
}

#[test]
fn submit_out_of_order_fails() {
    let w = setup();
    let id = w.create(&[amt(50), amt(50)], 2, 3);
    let res = w
        .client
        .try_submit_evidence(&id, &1, &w.ngo, &h32(&w.env, 1), &h32(&w.env, 2));
    assert_eq!(res, Err(Ok(Error::OutOfOrder)));
}

#[test]
fn submit_marks_pending_and_records_hash() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.submit(&id, 0);
    let m = w.ms(&id, 0);
    assert_eq!(m.status, MilestoneStatus::Pending);
    assert_eq!(m.attempts, 1);
    assert_eq!(m.evidence_hash, Some(h32(&w.env, 10)));
    assert_eq!(w.client.stats().evidence_submissions, 1);
}

#[test]
fn submit_twice_while_pending_fails() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.submit(&id, 0);
    let res = w
        .client
        .try_submit_evidence(&id, &0, &w.ngo, &h32(&w.env, 1), &h32(&w.env, 2));
    assert_eq!(res, Err(Ok(Error::MilestoneNotSubmittable)));
}

#[test]
fn quorum_release_pays_ngo() {
    let w = setup();
    let id = w.create(&[amt(60), amt(40)], 2, 3);
    w.fund(&w.donor, amt(100));
    w.client.donate(&id, &w.donor, &amt(100));
    w.submit(&id, 0);

    // one approval is not enough
    w.client.attest(&id, &0, &w.a1, &true, &h32(&w.env, 5));
    assert_eq!(w.ms(&id, 0).status, MilestoneStatus::Pending);
    assert_eq!(w.bal(&w.ngo), 0);

    // second approval reaches quorum -> release
    w.client.attest(&id, &0, &w.a2, &true, &h32(&w.env, 5));
    let m = w.ms(&id, 0);
    assert_eq!(m.status, MilestoneStatus::Released);
    assert_eq!(w.bal(&w.ngo), amt(60));
    assert_eq!(w.escrow(), amt(40));
    let c = w.client.get_campaign(&id);
    assert_eq!(c.released, amt(60));
    assert_eq!(c.verified_total, amt(60));
    assert_eq!(c.released_count, 1);
    assert_eq!(w.client.stats().released, amt(60));
}

#[test]
fn double_attest_rejected() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.submit(&id, 0);
    w.client.attest(&id, &0, &w.a1, &true, &h32(&w.env, 5));
    let res = w.client.try_attest(&id, &0, &w.a1, &true, &h32(&w.env, 5));
    assert_eq!(res, Err(Ok(Error::AlreadyAttested)));
}

#[test]
fn non_auditor_cannot_attest() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.submit(&id, 0);
    let stranger = Address::generate(&w.env);
    let res = w
        .client
        .try_attest(&id, &0, &stranger, &true, &h32(&w.env, 5));
    assert_eq!(res, Err(Ok(Error::NotAuditor)));
}

#[test]
fn rejection_at_quorum_returns_milestone_to_ngo() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(100));
    w.client.donate(&id, &w.donor, &amt(100));
    w.submit(&id, 0);
    w.client.attest(&id, &0, &w.a1, &false, &h32(&w.env, 6));
    w.client.attest(&id, &0, &w.a2, &false, &h32(&w.env, 6));
    let m = w.ms(&id, 0);
    assert_eq!(m.status, MilestoneStatus::Rejected);
    assert_eq!(w.bal(&w.ngo), 0);
    let c = w.client.get_campaign(&id);
    assert_eq!(c.status, CampaignStatus::Active);
    assert_eq!(c.released, 0);
}

#[test]
fn rejected_milestone_can_be_resubmitted() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.submit(&id, 0);
    w.client.attest(&id, &0, &w.a1, &false, &h32(&w.env, 6));
    w.client.attest(&id, &0, &w.a2, &false, &h32(&w.env, 6));
    w.submit(&id, 0);
    let m = w.ms(&id, 0);
    assert_eq!(m.status, MilestoneStatus::Pending);
    assert_eq!(m.attempts, 2);
    assert_eq!(m.rejections.len(), 0);
    assert_eq!(m.approvals.len(), 0);
}

#[test]
fn max_attempts_fails_campaign_and_opens_refunds() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 2);
    w.fund(&w.donor, amt(100));
    w.client.donate(&id, &w.donor, &amt(100));

    for _ in 0..2 {
        w.submit(&id, 0);
        w.client.attest(&id, &0, &w.a1, &false, &h32(&w.env, 6));
        w.client.attest(&id, &0, &w.a2, &false, &h32(&w.env, 6));
    }
    let c = w.client.get_campaign(&id);
    assert_eq!(c.status, CampaignStatus::Failed);
    assert_eq!(w.ms(&id, 0).status, MilestoneStatus::Failed);
    assert_eq!(c.refund_pool, amt(100));

    let paid = w.client.claim_refund(&id, &w.donor);
    assert_eq!(paid, amt(100));
    assert_eq!(w.bal(&w.donor), amt(100));
    assert_eq!(w.escrow(), 0);
}

#[test]
fn release_twice_fails() {
    let w = setup();
    // two milestones: releasing #0 leaves the campaign Active, so the second
    // release attempt hits the milestone-level AlreadyReleased guard
    let id = w.create(&[amt(50), amt(50)], 2, 3);
    w.fund(&w.donor, amt(100));
    w.client.donate(&id, &w.donor, &amt(100));
    w.submit(&id, 0);
    w.approve_both(&id, 0);
    // quorum reached -> milestone 0 auto-released on attest
    assert_eq!(w.ms(&id, 0).status, MilestoneStatus::Released);
    let res = w.client.try_release(&id, &0);
    assert_eq!(res, Err(Ok(Error::AlreadyReleased)));
}

#[test]
fn cannot_release_unapproved_milestone() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(100));
    w.client.donate(&id, &w.donor, &amt(100));
    let res = w.client.try_release(&id, &0);
    assert_eq!(res, Err(Ok(Error::MilestoneNotApproved)));
}

#[test]
fn completing_all_milestones_completes_campaign() {
    let w = setup();
    let id = w.create(&[amt(50), amt(50)], 2, 3);
    w.fund(&w.donor, amt(100));
    w.client.donate(&id, &w.donor, &amt(100));
    for i in 0..2u32 {
        w.submit(&id, i);
        w.approve_both(&id, i);
    }
    let c = w.client.get_campaign(&id);
    assert_eq!(c.status, CampaignStatus::Completed);
    assert_eq!(c.released, amt(100));
    assert_eq!(w.bal(&w.ngo), amt(100));
    assert_eq!(w.escrow(), 0);
}

#[test]
fn stats_track_attestations_and_releases() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(100));
    w.client.donate(&id, &w.donor, &amt(100));
    w.submit(&id, 0);
    w.approve_both(&id, 0);
    let st = w.client.stats();
    assert_eq!(st.attestations, 2);
    assert_eq!(st.releases, 1);
    assert_eq!(st.donated, amt(100));
    assert_eq!(st.released, amt(100));
}

// ----------------------------------------------------------------- streams

#[test]
fn stream_vests_linearly() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(100));
    let sid = w.client.stream_donate(&id, &w.donor, &amt(100), &1000);
    assert_eq!(sid, 0);
    assert_eq!(w.client.vested(&id), 0);
    set_time(&w, w.t0 + 250);
    assert_eq!(w.client.vested(&id), amt(25));
    set_time(&w, w.t0 + 500);
    assert_eq!(w.client.vested(&id), amt(50));
    set_time(&w, w.t0 + 1000);
    assert_eq!(w.client.vested(&id), amt(100));
    set_time(&w, w.t0 + 5000);
    assert_eq!(w.client.vested(&id), amt(100));
    // still all in escrow: vesting is not withdrawal
    assert_eq!(w.escrow(), amt(100));
    assert_eq!(w.bal(&w.ngo), 0);
}

#[test]
fn stream_must_end_before_deadline() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(100));
    let res = w
        .client
        .try_stream_donate(&id, &w.donor, &amt(100), &(31 * 86_400));
    assert_eq!(res, Err(Ok(Error::InvalidDuration)));
}

#[test]
fn release_waits_for_vesting_then_succeeds() {
    let w = setup();
    let id = w.create(&[amt(60), amt(40)], 2, 3);
    w.fund(&w.donor, amt(100));
    w.client.stream_donate(&id, &w.donor, &amt(100), &1000);
    w.submit(&id, 0);
    w.approve_both(&id, 0);
    // quorum met, but only ~10% vested -> Approved, no money moved
    assert_eq!(w.ms(&id, 0).status, MilestoneStatus::Approved);
    assert_eq!(w.bal(&w.ngo), 0);
    let res = w.client.try_release(&id, &0);
    assert_eq!(res, Err(Ok(Error::InsufficientAvailable)));

    set_time(&w, w.t0 + 600);
    assert_eq!(w.client.available(&id), amt(60));
    assert_eq!(w.client.release(&id, &0), true);
    assert_eq!(w.ms(&id, 0).status, MilestoneStatus::Released);
    assert_eq!(w.bal(&w.ngo), amt(60));
    // right after the release nothing else is available: the remaining 40 of
    // the stream is still unvested (available = deposited - released - unvested)
    assert_eq!(w.client.available(&id), amt(0));
    // once the stream fully vests the second tranche's funds show up, but the
    // milestone stays locked behind verification until submitted + attested
    set_time(&w, w.t0 + 1000);
    assert_eq!(w.client.available(&id), amt(40));
    let res = w.client.try_release(&id, &1);
    assert_eq!(res, Err(Ok(Error::MilestoneNotApproved)));
}

#[test]
fn available_accounts_for_one_time_and_vested() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(50));
    w.client.donate(&id, &w.donor, &amt(50));
    w.fund(&w.donor2, amt(50));
    w.client.stream_donate(&id, &w.donor2, &amt(50), &1000);
    assert_eq!(w.client.available(&id), amt(50));
    set_time(&w, w.t0 + 500);
    assert_eq!(w.client.available(&id), amt(75));
}

// ---------------------------------------------------------------- refunds

#[test]
fn cancel_before_release_opens_refunds() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(100));
    w.client.donate(&id, &w.donor, &amt(100));
    w.client.cancel_campaign(&id, &w.ngo);
    let c = w.client.get_campaign(&id);
    assert_eq!(c.status, CampaignStatus::Cancelled);
    assert_eq!(c.refund_pool, amt(100));
    assert_eq!(w.client.claim_refund(&id, &w.donor), amt(100));
}

#[test]
fn cancel_after_release_fails() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(100));
    w.client.donate(&id, &w.donor, &amt(100));
    w.submit(&id, 0);
    w.approve_both(&id, 0);
    let res = w.client.try_cancel_campaign(&id, &w.ngo);
    assert_eq!(res, Err(Ok(Error::CampaignNotActive)));
}

#[test]
fn mark_expired_requires_deadline() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    let res = w.client.try_mark_expired(&id);
    assert_eq!(res, Err(Ok(Error::CampaignNotExpired)));
    set_time(&w, w.t0 + 30 * 86_400 + 1);
    w.client.mark_expired(&id);
    assert_eq!(
        w.client.get_campaign(&id).status,
        CampaignStatus::Expired
    );
}

#[test]
fn pro_rata_refund_three_donors() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    let d3 = Address::generate(&w.env);
    w.fund(&w.donor, amt(40));
    w.fund(&w.donor2, amt(30));
    w.fund(&d3, amt(30));
    w.client.donate(&id, &w.donor, &amt(40));
    w.client.donate(&id, &w.donor2, &amt(30));
    w.client.donate(&id, &d3, &amt(30));
    w.client.cancel_campaign(&id, &w.ngo);

    assert_eq!(w.client.claim_refund(&id, &w.donor), amt(40));
    assert_eq!(w.client.claim_refund(&id, &w.donor2), amt(30));
    assert_eq!(w.client.claim_refund(&id, &d3), amt(30));
    assert_eq!(w.escrow(), 0);
    assert_eq!(w.client.stats().refunded, amt(100));
}

#[test]
fn refund_returns_unvested_stream_principal() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    let s = Address::generate(&w.env);
    w.fund(&w.donor, amt(40));
    w.fund(&w.donor2, amt(30));
    w.fund(&s, amt(30));
    w.client.donate(&id, &w.donor, &amt(40));
    w.client.donate(&id, &w.donor2, &amt(30));
    w.client.stream_donate(&id, &s, &amt(30), &1000);

    // cancel at 40% vested
    set_time(&w, w.t0 + 400);
    w.client.cancel_campaign(&id, &w.ngo);
    let c = w.client.get_campaign(&id);
    // pool excludes the 18 unvested; weight = 40 + 30 + 12
    assert_eq!(c.refund_pool, amt(82));
    assert_eq!(c.refund_weight, amt(82));

    assert_eq!(w.client.claim_refund(&id, &w.donor), amt(40));
    assert_eq!(w.client.claim_refund(&id, &w.donor2), amt(30));
    // stream donor: 12 vested pro-rata + 18 unvested principal
    assert_eq!(w.client.claim_refund(&id, &s), amt(30));
    assert_eq!(w.escrow(), 0);
}

#[test]
fn refund_twice_fails() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(100));
    w.client.donate(&id, &w.donor, &amt(100));
    w.client.cancel_campaign(&id, &w.ngo);
    w.client.claim_refund(&id, &w.donor);
    let res = w.client.try_claim_refund(&id, &w.donor);
    assert_eq!(res, Err(Ok(Error::AlreadyClaimed)));
}

#[test]
fn refund_closed_while_campaign_active() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(100));
    w.client.donate(&id, &w.donor, &amt(100));
    let res = w.client.try_claim_refund(&id, &w.donor);
    assert_eq!(res, Err(Ok(Error::RefundsNotOpen)));
}

#[test]
fn refund_without_donation_fails() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.client.cancel_campaign(&id, &w.ngo);
    let res = w.client.try_claim_refund(&id, &w.donor);
    assert_eq!(res, Err(Ok(Error::NothingToClaim)));
}

#[test]
fn donated_after_completion_fails() {
    let w = setup();
    let id = w.create(&[amt(100)], 2, 3);
    w.fund(&w.donor, amt(100));
    w.client.donate(&id, &w.donor, &amt(100));
    w.submit(&id, 0);
    w.approve_both(&id, 0);
    let res = w.client.try_donate(&id, &w.donor, &amt(1));
    assert_eq!(res, Err(Ok(Error::CampaignNotActive)));
}

#[test]
fn unknown_campaign_errors() {
    let w = setup();
    let res = w.client.try_get_campaign(&42);
    assert_eq!(res, Err(Ok(Error::CampaignNotFound)));
}

#[test]
fn multiple_campaigns_are_isolated() {
    let w = setup();
    let a = w.create(&[amt(100)], 2, 3);
    let b = w.create(&[amt(50), amt(50)], 2, 3);
    assert_ne!(a, b);
    w.fund(&w.donor, amt(100));
    w.client.donate(&a, &w.donor, &amt(100));
    assert_eq!(w.client.get_campaign(&b).deposited, 0);
    assert_eq!(w.client.list_campaigns().len(), 2);
    w.submit(&a, 0);
    w.approve_both(&a, 0);
    assert_eq!(w.client.get_campaign(&b).released, 0);
    assert_eq!(w.client.stats().campaigns, 2);
}

#[test]
fn hash_helper_is_stable() {
    // guards the test helper itself (and documents hash width)
    assert_eq!(h(7).len(), 32);
}
