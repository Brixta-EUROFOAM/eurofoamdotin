CREATE TABLE IF NOT EXISTS conversion_newsletter(email TEXT PRIMARY KEY,token_hash TEXT NOT NULL UNIQUE,requested_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN ('pending','confirmed')),source TEXT NOT NULL,confirmed_at INTEGER);
CREATE TABLE IF NOT EXISTS conversion_metrics(day TEXT NOT NULL,event TEXT NOT NULL,source TEXT NOT NULL,n INTEGER NOT NULL CHECK(n>=0),PRIMARY KEY(day,event,source));
CREATE TABLE IF NOT EXISTS conversion_mail_budget(day TEXT PRIMARY KEY,n INTEGER NOT NULL CHECK(n>=0));
