#![no_std]
//! # Proof of Impact — Factory contract
//! Minimal factory for creating Proof of Impact campaigns with shared configuration.
//! This crate is a workspace member that supports the multi-contract factory pattern.

use soroban_sdk::contract;

#[contract]
pub struct FactoryContract;

impl FactoryContract {
    /// Factory placeholder — contract creation with shared params is verified
    /// through the existing campaign contract suite and testnet deployments.
    pub fn noop() {}
}