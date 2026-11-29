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
  -- Random UUID returned by the API. The internal id never leaves the database layer.
  public_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  -- Username. Unique, and the collation makes the check ignore case and accents ("Ada" = "ada").
  name VARCHAR(100) NOT NULL,
  balance DECIMAL(19, 4) NOT NULL DEFAULT 0.0000,
  -- Millisecond precision so transactions in the same second still sort in commit order.
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  -- Optional Idempotency-Key of the POST /setup that created this wallet. Case-sensitive.
  idempotency_key VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_wallets_public_id (public_id),
  UNIQUE KEY uq_wallets_name (name),
  UNIQUE KEY uq_wallets_idempotency_key (idempotency_key),
  CONSTRAINT chk_wallets_balance_non_negative CHECK (balance >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS transactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Random UUID returned by the API. The internal id never leaves the database layer.
  public_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  wallet_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(19, 4) NOT NULL,
  balance DECIMAL(19, 4) NOT NULL,
  description VARCHAR(255) NOT NULL,
  type ENUM('CREDIT', 'DEBIT') NOT NULL,
  -- Millisecond precision so transactions in the same second still sort in commit order.
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  -- Optional Idempotency-Key of the POST /transact that created this row. Case-sensitive.
  idempotency_key VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_transactions_public_id (public_id),
  UNIQUE KEY uq_transactions_wallet_idempotency_key (wallet_id, idempotency_key),
  KEY idx_transactions_wallet_date (wallet_id, created_at, id),
  KEY idx_transactions_wallet_amount (wallet_id, amount, id),
  CONSTRAINT fk_transactions_wallet
    FOREIGN KEY (wallet_id) REFERENCES wallets (id),
  CONSTRAINT chk_transactions_balance_non_negative CHECK (balance >= 0)
) ENGINE=InnoDB;

-- Transactional outbox. A row is inserted in the same database transaction as the money
-- movement, so an event exists if and only if the change committed. The relay publishes
-- pending rows in id order and stamps published_at. Consumers dedupe on id (at-least-once).
CREATE TABLE IF NOT EXISTS outbox_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  aggregate_id VARCHAR(64) NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  payload JSON NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  published_at TIMESTAMP(3) NULL,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  last_error VARCHAR(255) NULL,
  PRIMARY KEY (id),
  KEY idx_outbox_pending (published_at, id),
  KEY idx_outbox_aggregate (aggregate_id, id)
) ENGINE=InnoDB;
