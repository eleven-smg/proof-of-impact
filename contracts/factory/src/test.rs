#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    Address, BytesN, Env, Vec,
};

/// The real campaign contract, imported from the exact deployed wasm
/// (`campaign.optimized.wasm`, sha256 pinned). Factory tests run against the
/// actual campaign bytecode in the Soroban host VM, so the cross-contract ABI
/// compatibility is exercised end to end without linking the campaign cdylib.
mod campaign_wasm {
    soroban_sdk::contractimport!(
        file = "tests/campaign.wasm",
        sha256 = "f629d9f564810f57c3b1f23335fcac5226a429b5b9cbac5b5edc1d37a1036489"
    );
}

const U: i128 = 10_000_000; // 1 TUSD with 7 decimals

fn h32(env: &Env, seed: u8) -> BytesN<32> {
    BytesN::from_array(env, &[seed; 32])
}

struct World {
    env: Env,
    factory: FactoryContractClient<'static>,
    campaign: campaign_wasm::Client<'static>,
    campaign_id: Address,
    admin: Address,
    ngo: Address,
    token: Address,
    a1: Address,
    a2: Address,
    a3: Address,
    t0: u64,
}

fn setup() -> World {
    let env = Env::default();
    env.mock_all_auths();

    let campaign_id = env.register(campaign_wasm::WASM, ());
    let campaign = campaign_wasm::Client::new(&env, &campaign_id);
    let factory_id = env.register(FactoryContract, ());
    let factory = FactoryContractClient::new(&env, &factory_id);

    env.ledger().with_mut(|l| l.timestamp = 1_000_000);
    let t0 = env.ledger().timestamp();

    let admin = Address::generate(&env);
    let ngo = Address::generate(&env);
    let token = Address::generate(&env);
    let a1 = Address::generate(&env);
    let a2 = Address::generate(&env);
    let a3 = Address::generate(&env);

    factory.init(&admin, &token, &campaign_id, &2u32, &3u32);

    World {
        env,
        factory,
        campaign,
        campaign_id,
        admin,
        ngo,
        token,
        a1,
        a2,
        a3,
        t0,
    }
}

impl World {
    fn auditors(&self) -> Vec<Address> {
        let mut v = Vec::new(&self.env);
        v.push_back(self.a1.clone());
        v.push_back(self.a2.clone());
        v.push_back(self.a3.clone());
        v
    }

    fn milestones(&self, amounts: &[i128]) -> Vec<MilestoneSpec> {
        let mut v = Vec::new(&self.env);
        for (i, a) in amounts.iter().enumerate() {
            v.push_back(MilestoneSpec {
                amount: *a,
                requirement_hash: h32(&self.env, (i + 1) as u8),
            });
        }
        v
    }

    fn deadline(&self) -> u64 {
        self.t0 + 30 * 86_400
    }
}

fn uninit_world() -> (
    Env,
    FactoryContractClient<'static>,
    Address,
    Address,
    Address,
    Address,
    Address,
    Address,
    Address,
) {
    let env = Env::default();
    env.mock_all_auths();
    let campaign_id = env.register(campaign_wasm::WASM, ());
    let factory_id = env.register(FactoryContract, ());
    let factory = FactoryContractClient::new(&env, &factory_id);
    env.ledger().with_mut(|l| l.timestamp = 1_000_000);
    let admin = Address::generate(&env);
    let ngo = Address::generate(&env);
    let token = Address::generate(&env);
    let a1 = Address::generate(&env);
    let a2 = Address::generate(&env);
    let a3 = Address::generate(&env);
    (
        env, factory, campaign_id, admin, ngo, token, a1, a2, a3,
    )
}

#[test]
fn init_stores_config_and_views_match() {
    let w = setup();
    assert!(w.factory.initialized());
    assert_eq!(w.factory.admin(), w.admin);
    assert_eq!(w.factory.token(), w.token);
    assert_eq!(w.factory.campaign_contract(), w.campaign_id);
    assert_eq!(w.factory.quorum(), 2u32);
    assert_eq!(w.factory.max_attempts(), 3u32);
}

#[test]
fn init_rejects_double_init() {
    let w = setup();
    let res = w
        .factory
        .try_init(&w.admin, &w.token, &w.campaign_id, &1u32, &5u32);
    assert_eq!(res, Err(Ok(FactoryError::AlreadyInitialized)));
    // original config is untouched
    assert_eq!(w.factory.quorum(), 2u32);
    assert_eq!(w.factory.max_attempts(), 3u32);
}

#[test]
fn init_rejects_invalid_args() {
    let (env, factory, campaign_id, admin, _ngo, token, _a1, _a2, _a3) = uninit_world();

    let res = factory.try_init(&admin, &token, &campaign_id, &0u32, &3u32);
    assert_eq!(res, Err(Ok(FactoryError::InvalidArgs)));

    let res = factory.try_init(&admin, &token, &campaign_id, &2u32, &0u32);
    assert_eq!(res, Err(Ok(FactoryError::InvalidArgs)));

    let res = factory.try_init(&admin, &token, &campaign_id, &2u32, &11u32);
    assert_eq!(res, Err(Ok(FactoryError::InvalidArgs)));

    assert!(!factory.initialized());
    assert_eq!(factory.try_admin(), Err(Ok(FactoryError::NotInitialized)));
    let _ = env;
}

#[test]
fn create_without_init_is_rejected() {
    let (env, factory, _campaign_id, _admin, ngo, _token, a1, a2, a3) = uninit_world();
    let mut auditors = Vec::new(&env);
    auditors.push_back(a1);
    auditors.push_back(a2);
    auditors.push_back(a3);
    let mut milestones = Vec::new(&env);
    milestones.push_back(MilestoneSpec {
        amount: 10 * U,
        requirement_hash: h32(&env, 1),
    });
    let res = factory.try_create_campaign(
        &ngo,
        &(10 * U),
        &(1_000_000u64 + 86_400u64),
        &h32(&env, 99),
        &milestones,
        &auditors,
    );
    assert_eq!(res, Err(Ok(FactoryError::NotInitialized)));
    assert_eq!(factory.try_token(), Err(Ok(FactoryError::NotInitialized)));
    assert_eq!(factory.try_quorum(), Err(Ok(FactoryError::NotInitialized)));
}

#[test]
fn create_through_factory_returns_id_1_and_inherits_params() {
    let w = setup();
    let goal = 1000 * U;
    let specs = w.milestones(&[600 * U, 400 * U]);
    let auds = w.auditors();
    let meta = h32(&w.env, 99);

    let id = w
        .factory
        .create_campaign(&w.ngo, &goal, &w.deadline(), &meta, &specs, &auds);
    assert_eq!(id, 1u64);
    assert_eq!(w.campaign.campaign_count(), 1);

    let c = w.campaign.get_campaign(&id);
    assert_eq!(c.id, 1);
    assert_eq!(c.ngo, w.ngo);
    assert_eq!(c.token, w.token);
    assert_eq!(c.goal, goal);
    assert_eq!(c.deadline, w.deadline());
    assert_eq!(c.metadata_hash, meta);
    assert_eq!(c.auditors, auds);
    assert_eq!(c.quorum, 2);
    assert_eq!(c.max_attempts, 3);
    assert_eq!(c.milestone_count, 2);
    assert_eq!(c.status, campaign_wasm::CampaignStatus::Active);
    assert_eq!(c.deposited, 0);
    assert_eq!(c.released, 0);

    let ms = w.campaign.get_milestones(&id);
    assert_eq!(ms.len(), 2);
    let m0 = ms.get(0).unwrap();
    let m1 = ms.get(1).unwrap();
    assert_eq!(m0.amount, 600 * U);
    assert_eq!(m0.requirement_hash, h32(&w.env, 1));
    assert_eq!(m1.amount, 400 * U);
    assert_eq!(m1.requirement_hash, h32(&w.env, 2));
}

#[test]
fn second_create_returns_id_2_and_count_is_2() {
    let w = setup();
    let auds = w.auditors();

    let id1 = w.factory.create_campaign(
        &w.ngo,
        &(300 * U),
        &w.deadline(),
        &h32(&w.env, 10),
        &w.milestones(&[100 * U, 200 * U]),
        &auds,
    );
    let id2 = w.factory.create_campaign(
        &w.ngo,
        &(50 * U),
        &(w.deadline() + 86_400),
        &h32(&w.env, 11),
        &w.milestones(&[50 * U]),
        &auds,
    );
    assert_eq!(id1, 1u64);
    assert_eq!(id2, 2u64);
    assert_eq!(w.campaign.campaign_count(), 2);

    let c2 = w.campaign.get_campaign(&id2);
    assert_eq!(c2.goal, 50 * U);
    assert_eq!(c2.deadline, w.deadline() + 86_400);
    assert_eq!(c2.metadata_hash, h32(&w.env, 11));
    assert_eq!(c2.token, w.token);
    assert_eq!(c2.quorum, 2);
    assert_eq!(c2.max_attempts, 3);
    assert_eq!(c2.milestone_count, 1);
}

#[test]
fn create_rejects_invalid_args() {
    let w = setup();
    let auds = w.auditors();
    let goal = 100 * U;

    // goal <= 0
    let res = w.factory.try_create_campaign(
        &w.ngo,
        &0i128,
        &w.deadline(),
        &h32(&w.env, 1),
        &w.milestones(&[0]),
        &auds,
    );
    assert_eq!(res, Err(Ok(FactoryError::InvalidArgs)));

    // deadline <= now
    let res = w.factory.try_create_campaign(
        &w.ngo,
        &goal,
        &w.t0,
        &h32(&w.env, 1),
        &w.milestones(&[goal]),
        &auds,
    );
    assert_eq!(res, Err(Ok(FactoryError::InvalidArgs)));

    // milestones do not sum to goal
    let res = w.factory.try_create_campaign(
        &w.ngo,
        &goal,
        &w.deadline(),
        &h32(&w.env, 1),
        &w.milestones(&[60 * U, 30 * U]),
        &auds,
    );
    assert_eq!(res, Err(Ok(FactoryError::InvalidArgs)));

    // milestone amount <= 0
    let res = w.factory.try_create_campaign(
        &w.ngo,
        &goal,
        &w.deadline(),
        &h32(&w.env, 1),
        &w.milestones(&[100 * U, 0]),
        &auds,
    );
    assert_eq!(res, Err(Ok(FactoryError::InvalidArgs)));

    // no milestones
    let empty_ms: Vec<MilestoneSpec> = Vec::new(&w.env);
    let res = w.factory.try_create_campaign(
        &w.ngo,
        &goal,
        &w.deadline(),
        &h32(&w.env, 1),
        &empty_ms,
        &auds,
    );
    assert_eq!(res, Err(Ok(FactoryError::InvalidArgs)));

    // auditors = [a1, a1, a2] duplicates
    let mut dup_auds = Vec::new(&w.env);
    dup_auds.push_back(w.a1.clone());
    dup_auds.push_back(w.a1.clone());
    dup_auds.push_back(w.a2.clone());
    let res = w.factory.try_create_campaign(
        &w.ngo,
        &goal,
        &w.deadline(),
        &h32(&w.env, 1),
        &w.milestones(&[goal]),
        &dup_auds,
    );
    assert_eq!(res, Err(Ok(FactoryError::InvalidArgs)));

    // empty auditors
    let empty_auds: Vec<Address> = Vec::new(&w.env);
    let res = w.factory.try_create_campaign(
        &w.ngo,
        &goal,
        &w.deadline(),
        &h32(&w.env, 1),
        &w.milestones(&[goal]),
        &empty_auds,
    );
    assert_eq!(res, Err(Ok(FactoryError::InvalidArgs)));

    // fewer auditors than the configured quorum (2)
    let mut one_aud = Vec::new(&w.env);
    one_aud.push_back(w.a1.clone());
    let res = w.factory.try_create_campaign(
        &w.ngo,
        &goal,
        &w.deadline(),
        &h32(&w.env, 1),
        &w.milestones(&[goal]),
        &one_aud,
    );
    assert_eq!(res, Err(Ok(FactoryError::InvalidArgs)));

    // nothing was created by any rejected call
    assert_eq!(w.campaign.campaign_count(), 0);
}

#[test]
fn unauthorized_init_and_create_are_rejected() {
    // Unauthorized init on a fresh contract.
    let env = Env::default();
    env.set_auths(&[]);
    let campaign_id = env.register(campaign_wasm::WASM, ());
    let factory_id = env.register(FactoryContract, ());
    let factory = FactoryContractClient::new(&env, &factory_id);
    let admin = Address::generate(&env);
    let token = Address::generate(&env);
    let res = factory.try_init(&admin, &token, &campaign_id, &2u32, &3u32);
    assert!(res.is_err());
    assert!(!factory.initialized());

    // Unauthorized create on an initialized factory.
    let w = setup();
    w.env.set_auths(&[]);
    let res = w.factory.try_create_campaign(
        &w.ngo,
        &(10 * U),
        &w.deadline(),
        &h32(&w.env, 7),
        &w.milestones(&[10 * U]),
        &w.auditors(),
    );
    assert!(res.is_err());
    assert_eq!(w.campaign.campaign_count(), 0);
}
