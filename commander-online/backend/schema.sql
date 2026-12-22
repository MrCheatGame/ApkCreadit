PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL, username_key TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL, display_key TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL, pass_salt TEXT NOT NULL,
  coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  games INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0,
  duel_wins INTEGER NOT NULL DEFAULT 0, duel_losses INTEGER NOT NULL DEFAULT 0,
  team_wins INTEGER NOT NULL DEFAULT 0, team_losses INTEGER NOT NULL DEFAULT 0,
  settings TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL DEFAULT 0,
  banned INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id),
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_acc ON sessions(account_id);
CREATE TABLE IF NOT EXISTS rate_limits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, since INTEGER NOT NULL);
-- دفتر کل سکه: هر تغییر موجودی یک ردیف دارد. idem_key از ثبت دوباره جلوگیری می‌کند.
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  kind TEXT NOT NULL, amount INTEGER NOT NULL, balance_after INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '', meta TEXT NOT NULL DEFAULT '{}',
  idem_key TEXT UNIQUE, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tx_acc ON transactions(account_id, id DESC);
CREATE TABLE IF NOT EXISTS owned_items (
  account_id INTEGER NOT NULL REFERENCES accounts(id), item_id TEXT NOT NULL, acquired_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, item_id)
);
CREATE TABLE IF NOT EXISTS iap_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, provider TEXT NOT NULL, sku TEXT NOT NULL,
  token TEXT NOT NULL, coins INTEGER NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, raw TEXT, order_code TEXT,
  UNIQUE (provider, token)
);
CREATE TABLE IF NOT EXISTS friends (
  a_id INTEGER NOT NULL, b_id INTEGER NOT NULL, requester INTEGER NOT NULL,
  status TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (a_id, b_id), CHECK (a_id < b_id)
);
CREATE TABLE IF NOT EXISTS alliances (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
  tag TEXT NOT NULL, tag_key TEXT NOT NULL UNIQUE, description TEXT NOT NULL DEFAULT '',
  join_mode TEXT NOT NULL DEFAULT 'open', leader_id INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS alliance_members (
  account_id INTEGER PRIMARY KEY, alliance_id INTEGER NOT NULL REFERENCES alliances(id),
  role TEXT NOT NULL DEFAULT 'member', joined_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_am_all ON alliance_members(alliance_id);
CREATE TABLE IF NOT EXISTS alliance_requests (
  alliance_id INTEGER NOT NULL, account_id INTEGER NOT NULL, kind TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (alliance_id, account_id)
);
CREATE TABLE IF NOT EXISTS alliance_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, alliance_id INTEGER NOT NULL, account_id INTEGER NOT NULL,
  text TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_amsg ON alliance_messages(alliance_id, id DESC);
CREATE TABLE IF NOT EXISTS lobby_invites (
  lobby_id TEXT NOT NULL, to_id INTEGER NOT NULL, from_id INTEGER NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (lobby_id, to_id)
);
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY, mode TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL,
  finished_at INTEGER, winner_side INTEGER, summary TEXT
);
CREATE TABLE IF NOT EXISTS match_players (
  match_id TEXT NOT NULL, account_id INTEGER NOT NULL, side INTEGER NOT NULL, country TEXT,
  result TEXT, reward INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (match_id, account_id)
);
CREATE INDEX IF NOT EXISTS idx_mp_acc ON match_players(account_id);

-- کدهای هدیه (فقط روی سرور). rewards = JSON جایزه‌های آیتمی؛ max_uses=0 نامحدود؛ expires_at=0 بدون انقضا
CREATE TABLE IF NOT EXISTS gift_codes (
  code TEXT PRIMARY KEY, coins INTEGER NOT NULL DEFAULT 0, max_uses INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1, expires_at INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL,
  rewards TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS gift_redemptions (
  code TEXT NOT NULL, account_id INTEGER NOT NULL, coins INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (code, account_id)
);
-- پنل ادمین
CREATE TABLE IF NOT EXISTS admin_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS server_settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
-- ظاهر اسم و ابزارهای مدیریتی هر کاربر
CREATE TABLE IF NOT EXISTS user_flags (
  account_id INTEGER PRIMARY KEY, color TEXT NOT NULL DEFAULT '', effect TEXT NOT NULL DEFAULT '', verified INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '', badge TEXT NOT NULL DEFAULT '', muted_until INTEGER NOT NULL DEFAULT 0,
  message TEXT NOT NULL DEFAULT '', message_id INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '');

-- کاتالوگ قابل ویرایش بازی از پنل ادمین
CREATE TABLE IF NOT EXISTS game_catalog (kind TEXT NOT NULL, item_id TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(kind,item_id));

-- پشتیبانی
CREATE TABLE IF NOT EXISTS support_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, category TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new',
  priority INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  last_user_at INTEGER NOT NULL DEFAULT 0, last_admin_at INTEGER NOT NULL DEFAULT 0, closed_at INTEGER NOT NULL DEFAULT 0,
  user_read INTEGER NOT NULL DEFAULT 0, admin_read INTEGER NOT NULL DEFAULT 0, rating INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_st_acc ON support_tickets(account_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_st_status ON support_tickets(status, updated_at DESC);
CREATE TABLE IF NOT EXISTS support_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ticket_id INTEGER NOT NULL, sender TEXT NOT NULL, text TEXT NOT NULL DEFAULT '',
  image TEXT, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_sm_t ON support_messages(ticket_id, id);
