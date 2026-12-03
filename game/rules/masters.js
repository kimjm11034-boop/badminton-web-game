// Developer master accounts (user 12-03): signed in with one of these names, the shop, every reward and every
// ranked tier are open. Only names live here - the passwords exist only as salted hashes in the account database.
// Master names may use a short password (4+ characters); everyone else still needs 8+.
export const MASTER_ACCOUNTS = ['kimjaemin', 'kimjaemin1'];
export const isMaster = name => typeof name === 'string' && MASTER_ACCOUNTS.includes(name.trim().toLowerCase());
export const minPassword = name => isMaster(name) ? 4 : 8;
