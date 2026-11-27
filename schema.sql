-- MySQL 8 schema for the wallet assignment.
-- Database name: wallet
-- Setup with balance 0 still inserts a Setup transaction, so amount is not checked <> 0.
-- Negative balances are rejected by the database as well as by the API.

CREATE DATABASE IF NOT EXISTS wallet
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE wallet;

CREATE TABLE IF NOT EXISTS wallets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  balance DECIMAL(19, 4) NOT NULL DEFAULT 0.0000,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT chk_wallets_balance_non_negative CHECK (balance >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS transactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  wallet_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(19, 4) NOT NULL,
  balance DECIMAL(19, 4) NOT NULL,
  description VARCHAR(255) NOT NULL,
  type ENUM('CREDIT', 'DEBIT') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_transactions_wallet_date (wallet_id, created_at, id),
  KEY idx_transactions_wallet_amount (wallet_id, amount, id),
  CONSTRAINT fk_transactions_wallet
    FOREIGN KEY (wallet_id) REFERENCES wallets (id),
  CONSTRAINT chk_transactions_balance_non_negative CHECK (balance >= 0)
) ENGINE=InnoDB;
