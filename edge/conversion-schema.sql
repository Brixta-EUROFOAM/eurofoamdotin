CREATE TABLE IF NOT EXISTS conversion_newsletter(email TEXT PRIMARY KEY,token_hash TEXT NOT NULL UNIQUE,requested_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN ('pending','confirmed')),source TEXT NOT NULL,confirmed_at INTEGER);
CREATE TABLE IF NOT EXISTS conversion_metrics(day TEXT NOT NULL,event TEXT NOT NULL,source TEXT NOT NULL,n INTEGER NOT NULL CHECK(n>=0),PRIMARY KEY(day,event,source));
CREATE TABLE IF NOT EXISTS conversion_mail_budget(day TEXT PRIMARY KEY,n INTEGER NOT NULL CHECK(n>=0));

CREATE TABLE IF NOT EXISTS conversion_newsletter_optouts (
 email TEXT PRIMARY KEY, unsubscribed_at INTEGER NOT NULL
);
CREATE VIEW IF NOT EXISTS conversion_newsletter_active AS
 SELECT n.email,n.requested_at,n.confirmed_at,n.source,n.token_hash AS unsubscribe_token
 FROM conversion_newsletter n
 WHERE n.state='confirmed' AND NOT EXISTS
 (SELECT 1 FROM conversion_newsletter_optouts o WHERE o.email=n.email);
