const { setting } = require('../database/db');

function idsFrom(value) {
  return String(value || '').split(',').map(x => x.trim()).filter(Boolean);
}
function configuredIds(key, envKey) {
  const fromDb = setting(key);
  return idsFrom(fromDb !== null ? fromDb : process.env[envKey]);
}
function hasAnyRole(member, ids) {
  return Boolean(member?.roles?.cache?.some(role => ids.includes(role.id)));
}
function isOwner(member) {
  return Boolean(member?.guild?.ownerId && member.guild.ownerId === member.id);
}
function isDev(member) {
  return isOwner(member) || hasAnyRole(member, configuredIds('dev_role_ids', 'DEV_ROLE_IDS'));
}
function canApprove(member) {
  return isDev(member) ||
    hasAnyRole(member, configuredIds('leader_role_ids', 'LEADER_ROLE_IDS')) ||
    hasAnyRole(member, configuredIds('reviewer_role_ids', 'REVIEWER_ROLE_IDS')) ||
    hasAnyRole(member, configuredIds('approver_role_ids', 'APPROVER_ROLE_IDS'));
}
function isJuarez(member) {
  const id = setting('juarez_role_id', process.env.JUAREZ_ROLE_ID || '');
  return Boolean(id && member?.roles?.cache?.has(id));
}
function hasApprove(member) {
  const id = setting('approve_role_id', process.env.APPROVE_ROLE_ID || '');
  return Boolean(id && member?.roles?.cache?.has(id));
}
function managedRoleIds() {
  return configuredIds('managed_role_ids', 'MANAGED_ROLE_IDS');
}
module.exports = { configuredIds, hasAnyRole, isOwner, isDev, canApprove, isJuarez, hasApprove, managedRoleIds };
