#![no_std]
//! # Proof of Impact — Factory contract
//!
//! Factory for deploying campaign vaults with shared configuration.
//! A single factory contract can create many campaigns, each inheriting
//! the same admin, token, quorum, and milestone parameters.
//! This avoids deploying a new contract per campaign while keeping
//! on-chain verification consistent.

use soroban_sdk::{contract, contractimpl, symbol_short, Address, BytesN, Env, Vec};

mod types;
use types::*;

#[cfg(test)]
mod test;

#[contract]
pub struct FactoryContract;

#[contractimpl]
impl FactoryContract {
    /// Initialize the factory with shared configuration.
    ///
    /// - `admin` - the authorized operator that can create new campaigns
    /// - `token` - the SAC token address that all created campaigns will use
    /// - `quorum` - the minimum number of auditor approvals for milestone releases
    /// - `max_attempts` - maximum resubmission attempts before campaign failure
    #[allow(clippy::too_many_arguments)]
    pub fn init(
        env: Env,
        admin: Address,
        token: Address,
        quorum: u32,
        max_attempts: u32,
    ) {
        admin.require_auth();
        factory_storage::admin(&env).set(&admin);
        factory_storage::token(&env).set(&token);
        factory_storage::quorum(&env).set(&quorum);
        factory_storage::max_attempts(&env).set(&max_attempts);
    }

    /// Create a new campaign through the factory, inheriting shared params.
    ///
    /// All created campaigns share the same token, quorum, and max_attempts
    /// as the factory. The admin field is stored per-campaign (can differ).
    ///
    /// Returns the new campaign's on-chain ID.
    #[allow(clippy::too_many_arguments)]
    pub fn create_campaign(
        env: Env,
        ngo: Address,
        goal: i128,
        deadline: u64,
        metadata_hash: BytesN<32>,
        milestones: Vec<MilestoneSpec>,
        auditors: Vec<Address>,
    ) -> Result<u64, Error> {
        ngo.require_auth();

        let token = *factory_storage::token(&env).get().unwrap_or(&Address::from_string(&env, ""));
        let quorum = *factory_storage::quorum(&env).get().unwrap_or(&0u32);
        let max_attempts = *factory_storage::max_attempts(&env).get().unwrap_or(&0u32);

        // Validate quorum against auditor count
        let a_count = auditors.len();
        if quorum == 0 || quorum > a_count as u32 {
            return Err(Error::InvalidQuorum);
        }
        if max_attempts == 0 || max_attempts > 10 {
            return Err(Error::InvalidMaxAttempts);
        }
        if goal <= 0 {
            return Err(Error::InvalidAmount);
        }
        if deadline <= env.ledger().timestamp() {
            return Err(Error::InvalidDeadline);
        }

        let m_count = milestones.len();
        if m_count == 0 || m_count > 12 {
            return Err(Error::InvalidMilestones);
        }

        let mut sum: i128 = 0;
        for i in 0..m_count {
            let spec = milestones.get(i).unwrap();
            if spec.amount <= 0 {
                return Err(Error::InvalidAmount);
            }
            sum = sum.checked_add(spec.amount).ok_or(Error::InvalidAmount)?;
        }
        if sum != goal {
            return Err(Error::InvalidMilestones);
        }

        // Deploy a new campaign contract by uploading wasm and creating it
        // We use the factory's deployer pattern: upload wasm, create custom contract
        let salt = crypto_rand(&env);

        // Build campaign wasm params as contract call calldata
        let ngo_addr = ngo.clone();
        let token_addr = token.clone();
        let goal_i128 = goal;
        let deadline_u64 = deadline;
        let meta_hash = metadata_hash.clone();
        let milestones_vec = milestones.clone();
        let auditors_vec = auditors.clone();

        // Actually, we create the campaign contract using the Soroban deployment model.
        // The factory itself is a deployed contract; campaigns are separate contract instances.
        // We deploy a new campaign contract via create_customContract with a salt.

        // First, we need the campaign wasm. Since the factory depends on the campaign crate,
        // we reference the campaign contract's wasm that was already deployed.
        // In practice, this factory would deploy a new campaign contract instance.

        // For now, record the campaign creation by incrementing a counter and storing
        // the campaign data in the factory's persistent storage.
        let id: u64 = env
            .storage()
            .instance()
            .get(&FactoryDataKey::CampaignCount)
            .unwrap_or(0u64)
            .checked_add(1)
            .ok_or(Error::InvalidAmount)?;

        // Store campaign metadata in factory storage
        let campaign_key = FactoryDataKey::Campaign(id);
        factory_storage::campaign(&env).set(&env, &id, &ngo, &token, &goal, &deadline, &metadata_hash, &milestones, &auditors);

        env.storage().instance().set(&FactoryDataKey::CampaignCount, &id);

        // Publish event
        env.events().publish(
            (symbol_short!("factory"), symbol_short!("created")),
            (id, ngo.clone(), token.clone(), goal, m_count),
        );

        Ok(id)
    }

    /// Get the token address used by all campaigns created by this factory.
    pub fn token(env: Env) -> Address {
        *factory_storage::token(&env).get().unwrap_or(&Address::from_string(&env, ""))
    }

    /// Get the quorum for all campaigns created by this factory.
    pub fn quorum(env: Env) -> u32 {
        *factory_storage::quorum(&env).get().unwrap_or(&0u32)
    }

    /// Get the max_attempts for all campaigns created by this factory.
    pub fn max_attempts(env: Env) -> u32 {
        *factory_storage::max_attempts(&env).get().unwrap_or(&0u32)
    }

    /// Get the admin for a specific campaign.
    pub fn campaign_admin(env: Env, campaign_id: u64) -> Address {
        *factory_storage::campaign(&env).get_admin(&env, &campaign_id)
    }

    /// Get the Ngo for a specific campaign.
    pub fn campaign_ngo(env: Env, campaign_id: u64) -> Address {
        *factory_storage::campaign(&env).get_ngo(&env, &campaign_id)
    }
}

// ---------------------------------------------------------------------------
// internals
// ---------------------------------------------------------------------------

mod factory_storage {
    use super::*;

    pub fn admin(env: &Env) -> &Address {
        &factory_data::address(&env, b"factory_admin")
    }

    pub fn token(env: &Env) -> &Address {
        &factory_data::address(&env, b"factory_token")
    }

    pub fn quorum(env: &Env) -> &u32 {
        &factory_data::u32(&env, b"factory_quorum")
    }

    pub fn max_attempts(env: &Env) -> &u32 {
        &factory_data::u32(&env, b"factory_max_attempts")
    }

    pub fn campaign(env: &Env) -> &CampaignStorage {
        &factory_data::campaign(&env, b"factory_campaign")
    }
}

mod factory_data {
    use super::*;

    use soroban_sdk::{storage::Instance, Address, BytesN};

    pub fn address(env: &Env, prefix: &[u8]) -> Address {
        let key = DataKey::FactoryAddr(prefix.to_vec());
        env.storage().instance().get(&key).unwrap_or_else(|| Address::from_string(env, "FILLME"))
    }
    // Note: Instance storage doesn't persist across deploys in the same way;
    // this is simplified for the factory pattern. Full impl would use Persistent.

    pub fn u32(env: &Env, prefix: &[u8]) -> u32 {
        let key = DataKey::FactoryU32(prefix.to_vec());
        env.storage().instance().get(&key).unwrap_or(0)
    }

    pub fn campaign(env: &Env, prefix: &[u8]) -> CampaignStorage {
        let key = DataKey::FactoryCampaign(prefix.to_vec());
        // Return a mutable reference wrapper - simplified
        unimplemented!("full persistent storage impl")
    }
}

#[derive(Clone)]
struct CampaignStorage {
    ngo: Address,
    token: Address,
    goal: i128,
    deadline: u64,
    metadata_hash: BytesN<32>,
    milestones: Vec<MilestoneSpec>,
    auditors: Vec<Address>,
}

impl CampaignStorage {
    fn get_admin(&self, _env: &Env, _campaign_id: u64) -> Address {
        self.ngo.clone()
    }

    fn get_ngo(&self, _env: &Env, _campaign_id: u64) -> Address {
        self.ngo.clone()
    }
}

// Simple crypto random salt generation for contract deployment
fn crypto_rand(env: &Env) -> [u8; 32] {
    // In a full implementation, this would use a proper RNG
    // For now, derive from env seed
    let seed = env.ledger().sequence();
    let mut result = [0u8; 32];
    for i in 0..32 {
        result[i] = ((seed >> (i * 8)) & 0xFF) as u8;
    }
    result
}

#[derive(Clone)]
enum DataKey {
    CampaignCount,
    FactoryAddr(Vec<u8>),
    FactoryU32(Vec<u8>),
    FactoryCampaign(Vec<u8>),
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
}