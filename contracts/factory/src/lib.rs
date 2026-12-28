#![no_std]
//! # Proof of Impact — campaign factory
//!
//! The factory is the front door for opening campaigns against the single
//! deployed `campaign` contract. It stores the shared policy (donation token,
//! auditor quorum, max evidence attempts) and forwards every `create_campaign`
//! call to the campaign contract after validating the inputs.
//!
//! The factory does NOT create a new contract per campaign and it does NOT keep
//! its own campaign counter: the campaign contract assigns the canonical id
//! and stores the campaign. This keeps one audited vault contract as the source
//! of truth while the factory acts as the platform-configured launcher.

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, Address, BytesN, Env,
    IntoVal, Symbol, Val, Vec,
};

/// ~1 day of ledgers (5s close time)
const BUMP_THRESHOLD: u32 = 17_280;
/// ~30 days of ledgers
const BUMP_AMOUNT: u32 = 518_400;

const MAX_MILESTONES: u32 = 12;
const MAX_AUDITORS: u32 = 7;
const MAX_ATTEMPTS_LIMIT: u32 = 10;

/// ABI-compatible mirror of the campaign contract's `MilestoneSpec`.
/// Soroban encodes `#[contracttype]` structs as symbol-keyed maps, so matching
/// field names and types are all that is needed for the cross-contract call.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MilestoneSpec {
    pub amount: i128,
    pub requirement_hash: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Admin,
    Token,
    Campaign,
    Quorum,
    MaxAttempts,
    Initialized,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum FactoryError {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    InvalidArgs = 3,
}

#[contract]
pub struct FactoryContract;

#[contractimpl]
impl FactoryContract {
    // ---------------------------------------------------------------- config

    /// One-time configuration. `admin` must authorize. The factory stores the
    /// shared token, the campaign contract address, and the quorum / attempt
    /// policy inherited by every campaign opened through it.
    pub fn init(
        env: Env,
        admin: Address,
        token: Address,
        campaign_contract: Address,
        quorum: u32,
        max_attempts: u32,
    ) -> Result<(), FactoryError> {
        admin.require_auth();
        if env.storage().instance().has(&DataKey::Initialized) {
            return Err(FactoryError::AlreadyInitialized);
        }
        if quorum == 0 || max_attempts == 0 || max_attempts > MAX_ATTEMPTS_LIMIT {
            return Err(FactoryError::InvalidArgs);
        }

        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage()
            .instance()
            .set(&DataKey::Campaign, &campaign_contract);
        env.storage().instance().set(&DataKey::Quorum, &quorum);
        env.storage()
            .instance()
            .set(&DataKey::MaxAttempts, &max_attempts);
        env.storage().instance().set(&DataKey::Initialized, &true);
        bump_instance(&env);

        env.events().publish(
            (symbol_short!("factory"), symbol_short!("init")),
            (
                admin,
                token,
                campaign_contract,
                quorum,
                max_attempts,
            ),
        );
        Ok(())
    }

    pub fn admin(env: Env) -> Result<Address, FactoryError> {
        env.storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(FactoryError::NotInitialized)
    }

    pub fn token(env: Env) -> Result<Address, FactoryError> {
        env.storage()
            .instance()
            .get(&DataKey::Token)
            .ok_or(FactoryError::NotInitialized)
    }

    pub fn campaign_contract(env: Env) -> Result<Address, FactoryError> {
        env.storage()
            .instance()
            .get(&DataKey::Campaign)
            .ok_or(FactoryError::NotInitialized)
    }

    pub fn quorum(env: Env) -> Result<u32, FactoryError> {
        env.storage()
            .instance()
            .get(&DataKey::Quorum)
            .ok_or(FactoryError::NotInitialized)
    }

    pub fn max_attempts(env: Env) -> Result<u32, FactoryError> {
        env.storage()
            .instance()
            .get(&DataKey::MaxAttempts)
            .ok_or(FactoryError::NotInitialized)
    }

    pub fn initialized(env: Env) -> bool {
        env.storage().instance().has(&DataKey::Initialized)
    }

    // ---------------------------------------------------------------- create

    /// Validate campaign inputs and forward the call to the configured campaign
    /// contract. `ngo` authorizes both this call and the nested campaign call.
    /// Returns the canonical campaign id assigned by the campaign contract.
    #[allow(clippy::too_many_arguments)]
    pub fn create_campaign(
        env: Env,
        ngo: Address,
        goal: i128,
        deadline: u64,
        metadata_hash: BytesN<32>,
        milestones: Vec<MilestoneSpec>,
        auditors: Vec<Address>,
    ) -> Result<u64, FactoryError> {
        if !env.storage().instance().has(&DataKey::Initialized) {
            return Err(FactoryError::NotInitialized);
        }
        ngo.require_auth();

        let now = env.ledger().timestamp();
        if goal <= 0 || deadline <= now {
            return Err(FactoryError::InvalidArgs);
        }

        let m_count = milestones.len();
        if m_count == 0 || m_count > MAX_MILESTONES {
            return Err(FactoryError::InvalidArgs);
        }
        let a_count = auditors.len();
        if a_count == 0 || a_count > MAX_AUDITORS {
            return Err(FactoryError::InvalidArgs);
        }

        let quorum: u32 = env
            .storage()
            .instance()
            .get(&DataKey::Quorum)
            .ok_or(FactoryError::NotInitialized)?;
        if quorum == 0 || quorum > a_count {
            return Err(FactoryError::InvalidArgs);
        }

        for i in 0..a_count {
            let a = auditors.get(i).unwrap();
            for j in (i + 1)..a_count {
                if auditors.get(j).unwrap() == a {
                    return Err(FactoryError::InvalidArgs);
                }
            }
        }

        let mut sum: i128 = 0;
        for i in 0..m_count {
            let m = milestones.get(i).unwrap();
            if m.amount <= 0 {
                return Err(FactoryError::InvalidArgs);
            }
            sum = sum.checked_add(m.amount).ok_or(FactoryError::InvalidArgs)?;
        }
        if sum != goal {
            return Err(FactoryError::InvalidArgs);
        }

        let token: Address = env
            .storage()
            .instance()
            .get(&DataKey::Token)
            .ok_or(FactoryError::NotInitialized)?;
        let campaign: Address = env
            .storage()
            .instance()
            .get(&DataKey::Campaign)
            .ok_or(FactoryError::NotInitialized)?;
        let max_attempts: u32 = env
            .storage()
            .instance()
            .get(&DataKey::MaxAttempts)
            .ok_or(FactoryError::NotInitialized)?;

        let mut args: Vec<Val> = Vec::new(&env);
        args.push_back(ngo.into_val(&env));
        args.push_back(token.into_val(&env));
        args.push_back(goal.into_val(&env));
        args.push_back(deadline.into_val(&env));
        args.push_back(metadata_hash.into_val(&env));
        args.push_back(milestones.into_val(&env));
        args.push_back(auditors.into_val(&env));
        args.push_back(quorum.into_val(&env));
        args.push_back(max_attempts.into_val(&env));

        let func = Symbol::new(&env, "create_campaign");
        let id: u64 = env.invoke_contract(&campaign, &func, args);

        bump_instance(&env);
        env.events().publish(
            (symbol_short!("factory"), symbol_short!("created")),
            (id, ngo, goal, deadline, a_count),
        );
        Ok(id)
    }
}

fn bump_instance(env: &Env) {
    env.storage().instance().extend_ttl(BUMP_THRESHOLD, BUMP_AMOUNT);
}

#[cfg(test)]
mod test;
